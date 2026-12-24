import React, { useEffect, useRef, useState } from 'react';
import { LINES, type Line, type VoiceLang } from '../data/kinderPlay';
import { nextInUnit } from '../data/skills';
import { audioService } from '../services/audioService';
import { savedVoice, saveVoice, voice } from '../services/voice';
import { useCurrentUser } from '../store/useGameStore';
import { t } from '../utils/i18n';
import { MAX_TRIES, buildPlaySession, moreHelp, type Puzzle, type Stage } from '../utils/kinderPlay';
import { useShortSession } from '../utils/useShortSession';
import { Keypad, PracticeShell, PracticeTopRow, SubmitButton } from './PracticeParts';
import { StoryPicture, TenPicture } from './PlayPictures';
import { ResultScreen } from './ResultScreen';

interface Props {
    skillId: string;
    onBack: () => void;
    onNext: (skillId: string) => void;
    onOpenPack: () => void;
    onBlocks: () => void;
}

const opening = (p: Puzzle): Line[] => {
    if (p.type === 'story') return p.chooses ? [p.ask, LINES.choose] : [p.ask];
    if (p.stage !== 'move') return [p.ask];
    return [p.ask, p.type === 'friend' ? LINES.seats : LINES.move];
};
const HINT = { join: LINES.hintJoin, take: LINES.hintTake, compare: LINES.hintCompare };

/** Spoken practice without reading. A mistake brings the picture back; asking for the picture costs nothing. */
export const KinderPlayScreen: React.FC<Props> = ({ skillId, onBack, onNext, onOpenPack, onBlocks }) => {
    const user = useCurrentUser();
    const [session] = useState(() => buildPlaySession(skillId, Math.random));
    const { index, correct, award, finished, score, advance } = useShortSession(skillId, session.length);
    const puzzle = session[index];
    const [speech, setSpeech] = useState<VoiceLang>(savedVoice);
    const [stage, setStage] = useState<Stage>(puzzle.stage);
    const [moved, setMoved] = useState(0);
    const [chosen, setChosen] = useState(puzzle.type === 'story' && !puzzle.chooses);
    const [wrongOp, setWrongOp] = useState(false);
    const [typed, setTyped] = useState('');
    const [tries, setTries] = useState(0);
    const [phase, setPhase] = useState<'open' | 'right' | 'told'>('open');
    const [replay, setReplay] = useState(0);
    const speechRef = useRef(speech);
    const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});

    useEffect(() => {
        voice.say(opening(session[index]), speechRef.current);
        if (index + 1 < session.length) voice.preload([...opening(session[index + 1]), session[index].result], speechRef.current);
    }, [index, session]);
    useEffect(() => () => voice.stop(), []);

    const open = phase === 'open';
    const toFill = puzzle.type === 'story' ? 0 : 10 - puzzle.a;
    const full = moved >= toFill;
    const deciding = puzzle.type === 'story' && !chosen;
    const canType = open && !deciding && (stage !== 'move' || full);
    const say = (...lines: Line[]) => voice.say(lines, speech);

    const settle = (result: 'right' | 'told', firstTry: boolean) => {
        setPhase(result);
        setTyped(String(puzzle.answer));
        if (puzzle.type !== 'story') setMoved(toFill);
        if (result === 'right') audioService.playCorrect();
        say(...(result === 'right' ? [LINES.good] : []), puzzle.result);
        score(firstTry);
    };

    const goOn = () => {
        if (!advance()) return voice.stop();
        const p = session[index + 1];
        setStage(p.stage);
        setMoved(0);
        setChosen(p.type === 'story' && !p.chooses);
        setWrongOp(false);
        setTyped('');
        setTries(0);
        setPhase('open');
    };

    const move = () => {
        if (!open || full) return;
        audioService.playBlock();
        setMoved(moved + 1);
        if (moved + 1 < toFill) return;
        if (puzzle.type === 'plus') say(LINES.ten(puzzle.b - toFill));
        else say(puzzle.ask);
    };

    const decide = (op: '+' | '-') => {
        if (puzzle.type !== 'story' || !deciding) return;
        if (op === puzzle.op) {
            audioService.playStar(2);
            setChosen(true);
            if (wrongOp) say(puzzle.ask);
            else voice.stop();
            return;
        }
        audioService.playGentleIncorrect();
        setWrongOp(true);
        setStage('look');
        say(HINT[puzzle.story.kind]);
    };

    const submit = () => {
        if (!canType || typed === '') return;
        if (Number(typed) === puzzle.answer) return settle('right', tries === 0 && !wrongOp);
        if (tries + 1 >= MAX_TRIES) {
            audioService.playGentleIncorrect();
            return settle('told', false);
        }
        audioService.playGentleIncorrect();
        const next = moreHelp(puzzle, stage);
        setTries(tries + 1);
        setTyped('');
        setStage(next);
        if (next === 'move' && !full) say(LINES.again, puzzle.type === 'friend' ? LINES.seats : LINES.move);
        else if (puzzle.type === 'plus' && full) say(LINES.again, LINES.ten(puzzle.b - toFill));
        else say(LINES.again, puzzle.ask);
    };

    const listen = () => {
        setReplay(replay + 1); // the picture tells the story again too
        if (!open) say(puzzle.result);
        else if (puzzle.type === 'story' && !deciding) say(puzzle.ask);
        else if (puzzle.type === 'plus' && stage === 'move' && full) say(LINES.ten(puzzle.b - toFill));
        else if (stage === 'move' && puzzle.type !== 'story' && !full) say(puzzle.ask, puzzle.type === 'friend' ? LINES.seats : LINES.move);
        else say(...opening({ ...puzzle, stage: 'look' } as Puzzle));
    };

    const switchVoice = () => {
        const next: VoiceLang = speech === 'zh' ? 'en' : 'zh';
        setSpeech(next);
        saveVoice(next);
        speechRef.current = next;
        voice.say(open ? opening(puzzle) : [puzzle.result], next);
    };

    const digit = (n: number) => canType && setTyped((v) => (v === '0' ? String(n) : (v + n).slice(0, 2)));
    const erase = () => canType && setTyped((v) => v.slice(0, -1));

    useEffect(() => {
        keyRef.current = (e) => {
            if (e.key >= '0' && e.key <= '9') digit(Number(e.key));
            else if (e.key === 'Backspace') erase();
            else if ((e.key === '+' || e.key === '-') && deciding) decide(e.key);
            else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) (open ? submit : goOn)();
        };
    });
    useEffect(() => {
        const listener = (e: KeyboardEvent) => keyRef.current(e);
        window.addEventListener('keydown', listener);
        return () => window.removeEventListener('keydown', listener);
    }, []);

    if (!user) return null;
    const lang = user.language;

    if (finished && award) {
        const nextId = nextInUnit(skillId);
        return (
            <ResultScreen
                user={user}
                summary={award.summary}
                correctCount={correct}
                totalQuestions={session.length}
                coins={award.coins}
                perfect={correct === session.length}
                hasNext={nextId !== undefined}
                onNext={() => (nextId ? onNext(nextId) : onBack())}
                onMap={onBack}
                onOpenPack={onOpenPack}
                onBlocks={onBlocks}
            />
        );
    }

    const box = (
        <span data-testid="answer" className={`inline-flex h-[clamp(46px,7.4dvh,76px)] min-w-[1.9em] items-center justify-center rounded-2xl border-4 px-2 ${phase === 'right' ? 'border-green-700 bg-green-100 text-green-900' : phase === 'told' ? 'border-amber-600 bg-amber-100' : 'border-sky-600 bg-white'}`}>
            {typed || '?'}
        </span>
    );
    const sign = puzzle.type === 'story' && puzzle.op === '-' ? '−' : '+';
    const covered = stage === 'think' && open;
    const roundBtn = 'flex size-[clamp(48px,8dvh,64px)] shrink-0 items-center justify-center rounded-full border-b-[5px] text-[clamp(24px,4dvh,32px)] transition active:translate-y-1 active:border-b-0';
    const opBtn = 'flex h-[clamp(88px,17dvh,140px)] flex-1 items-center justify-center rounded-3xl border-b-[7px] text-[clamp(56px,11dvh,96px)] font-black leading-none text-white transition active:translate-y-1 active:border-b-0 disabled:border-slate-400 disabled:bg-slate-300 disabled:text-slate-600';

    const upper = (
        <>
            <div className="flex w-full items-center gap-3 rounded-3xl border-4 border-amber-900/20 bg-white p-2">
                <button onClick={listen} aria-label={t('playListen', lang)} className={`${roundBtn} border-sky-900 bg-sky-700`}>🔊</button>
                <p lang="en" data-testid="sentence" className="flex-1 text-[clamp(18px,2.9dvh,26px)] font-black leading-tight text-amber-950">{phase === 'open' ? puzzle.ask.en : puzzle.result.en}</p>
            </div>
            <div className="flex min-h-[clamp(84px,15dvh,190px)] items-center justify-center">
                {covered ? (
                    <button onClick={() => setStage('look')} aria-label={t('playPeek', lang)} className="flex h-[clamp(76px,13dvh,120px)] w-[clamp(170px,46vw,240px)] items-center justify-center rounded-3xl border-4 border-dashed border-purple-500 bg-purple-100 text-[clamp(40px,8dvh,64px)] leading-none">👀</button>
                ) : puzzle.type === 'story' ? (
                    <StoryPicture key={`${index}-${replay}`} puzzle={puzzle} showRest={wrongOp || tries > 0 || !open} />
                ) : (
                    <TenPicture puzzle={puzzle} moved={moved} onMove={open && !full ? move : undefined} lang={lang} />
                )}
            </div>
            {deciding ? null : (
                <div data-testid="equation" className="flex items-center justify-center gap-2 text-[clamp(34px,6.4dvh,60px)] font-black leading-none text-amber-950">
                    <span>{puzzle.a}</span><span>{sign}</span>
                    {puzzle.type === 'friend' ? <>{box}<span>=</span><span>10</span></> : <><span>{puzzle.b}</span><span>=</span>{box}</>}
                </div>
            )}
        </>
    );

    const lower = !open ? (
        <button onClick={goOn} aria-label={t('playNext', lang)} className="h-[clamp(88px,17dvh,140px)] w-full rounded-3xl border-b-[7px] border-green-900 bg-green-700 text-[clamp(48px,9dvh,80px)] leading-none text-white transition active:translate-y-1 active:border-b-0">▶</button>
    ) : deciding ? (
        <div className="flex gap-3">
            <button onClick={() => decide('+')} disabled={wrongOp && puzzle.type === 'story' && puzzle.op !== '+'} aria-label={t('playPlus', lang)} className={`${opBtn} border-green-900 bg-green-700`}>+</button>
            <button onClick={() => decide('-')} disabled={wrongOp && puzzle.type === 'story' && puzzle.op !== '-'} aria-label={t('playMinus', lang)} className={`${opBtn} border-orange-900 bg-orange-700`}>−</button>
        </div>
    ) : (
        <div className={`grid gap-[clamp(4px,1dvh,8px)] ${canType ? '' : 'opacity-40'}`} inert={!canType}>
            <Keypad compact deleteLabel={t('deleteKey', lang)} onDigit={digit} onBackspace={erase} />
            <SubmitButton compact onClick={submit} disabled={!canType || typed === ''} label="✔" />
        </div>
    );

    return (
        <PracticeShell
            background={phase === 'right' ? 'from-green-300 to-green-500' : tries > 0 || wrongOp ? 'from-amber-200 to-amber-300' : 'from-sky-300 via-sky-100 to-green-400'}
            top={
                <PracticeTopRow onBack={onBack} backLabel={t('exit', lang)}>
                    <div role="img" aria-label={`${index + 1} / ${session.length}`} className="flex items-center gap-1.5 rounded-2xl bg-white px-3 py-3">
                        {session.map((_, i) => <span key={i} className={`size-3.5 rounded-full ${i < index || (i === index && !open) ? 'bg-green-600' : i === index ? 'bg-sky-600' : 'bg-slate-300'}`} />)}
                    </div>
                    <button onClick={switchVoice} aria-label={`${t('playVoice', lang)}: ${speech === 'zh' ? '中文' : 'English'}`} className="min-h-12 min-w-16 rounded-2xl border-2 border-amber-900/20 bg-white px-3 text-lg font-black text-amber-950">
                        👂 {speech === 'zh' ? '中' : 'EN'}
                    </button>
                </PracticeTopRow>
            }
            upper={upper}
            lower={lower}
        />
    );
};
