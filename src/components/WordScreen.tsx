import React, { useEffect, useRef, useState } from 'react';
import type { Picture } from '../data/wordTemplates';
import { getSkill, wordSkills } from '../data/skills';
import { useCurrentUser, useGameStore, type SessionSummary } from '../store/useGameStore';
import { audioService } from '../services/audioService';
import { t, tp } from '../utils/i18n';
import type { Question } from '../utils/mathEngine';
import { classifyMistake } from '../utils/mistakes';
import { questionCoins, sessionBonus } from '../utils/rewards';
import { WORD_COUNT, WORD_SKILL_LEVEL, buildWordSession, stepsFor, type WordStep } from '../utils/wordProblem';
import { BarPicture } from './BarPicture';
import { Keypad, MessageSlot, PracticeShell, PracticeTopRow, SubmitButton, TopChip } from './PracticeParts';
import { ResultScreen } from './ResultScreen';

interface Props {
    skillId: string;
    onBack: () => void;
    onNext: (skillId: string) => void;
    onOpenPack: () => void;
    onBlocks: () => void;
}

/** Steps that decide the stars. The thinking steps are recorded, but a slip there costs nothing. */
const SCORED: WordStep[] = ['expression', 'compute', 'unit'];
const MAX_DIGITS = 6;

const msSince = (start: number): number => Date.now() - start;

/** One word problem = several small steps; the story stays on screen the whole time. */
export const WordScreen: React.FC<Props> = ({ skillId, onBack, onNext, onOpenPack, onBlocks }) => {
    const user = useCurrentUser();
    const lang = user?.language ?? 'zh-TW';
    const addCoins = useGameStore((s) => s.addCoins);
    const recordAnswer = useGameStore((s) => s.recordAnswer);
    const recordWordStep = useGameStore((s) => s.recordWordStep);
    const recordMistake = useGameStore((s) => s.recordMistake);
    const settleMistake = useGameStore((s) => s.settleMistake);
    const completeSession = useGameStore((s) => s.completeSession);

    const level = WORD_SKILL_LEVEL[skillId];
    // Problems and their steps are fixed when the session starts.
    const [session] = useState(() =>
        buildWordSession(skillId, lang, Math.random).map((problem, i) => ({ problem, steps: stepsFor(problem, level, i, user?.wordSteps[skillId] ?? {}) })),
    );
    const [index, setIndex] = useState(0);
    const [stepIndex, setStepIndex] = useState(0);
    const [tried, setTried] = useState<string[]>([]); // wrong choices of this step
    const [picked, setPicked] = useState<number[]>([]); // numbers tapped in the "know" step
    const [answer, setAnswer] = useState('');
    const [missed, setMissed] = useState<WordStep[]>([]); // steps of this problem that needed a second try
    const [allMissed, setAllMissed] = useState<WordStep[]>([]);
    const [phase, setPhase] = useState<'open' | 'right' | 'told'>('open'); // told = the answer had to be shown
    const [mistakeId, setMistakeId] = useState<number | null>(null);
    const [correct, setCorrect] = useState(0);
    const [earned, setEarned] = useState(0);
    const [finished, setFinished] = useState<{ coins: number; summary: SessionSummary | null } | null>(null);
    const startRef = useRef(0);
    const timerRef = useRef<number | undefined>(undefined);
    const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});

    useEffect(() => {
        startRef.current = Date.now();
    }, [index]);
    useEffect(() => () => window.clearTimeout(timerRef.current), []);

    const skill = getSkill(skillId);
    const { problem, steps } = session[index];
    const step = steps[stepIndex];
    const isLastStep = stepIndex + 1 >= steps.length;

    const later = (ms: number, fn: () => void) => {
        timerRef.current = window.setTimeout(fn, ms);
    };

    const finishProblem = (misses: WordStep[]) => {
        const good = !misses.some((s) => SCORED.includes(s));
        const nextCorrect = correct + (good ? 1 : 0);
        const nextEarned = earned + (skill ? questionCoins(skill, !good) : 0);
        recordAnswer(skillId, good, msSince(startRef.current));
        setCorrect(nextCorrect);
        setEarned(nextEarned);
        // Awarded at once on the last one, so leaving during the last message loses nothing.
        const isLast = index + 1 >= session.length;
        const coins = sessionBonus(nextEarned, nextCorrect, WORD_COUNT);
        let summary: SessionSummary | null = null;
        if (isLast) {
            addCoins(coins);
            summary = completeSession({ skillId, correct: nextCorrect, total: WORD_COUNT });
        }
        later(2600, () => {
            if (isLast) {
                audioService.playWin();
                setFinished({ coins, summary });
                return;
            }
            setIndex(index + 1);
            setStepIndex(0);
            setTried([]);
            setPicked([]);
            setAnswer('');
            setMissed([]);
            setMistakeId(null);
            setPhase('open');
        });
    };

    /** The step is over; `told` when the child did not find it alone. */
    const finishStep = (told: boolean) => {
        const first = !missed.includes(step);
        if (first) recordWordStep(skillId, step, true);
        setPhase(told ? 'told' : 'right');
        if (!told) audioService.playCorrect();
        if (isLastStep) {
            finishProblem(missed);
            return;
        }
        later(told ? 2600 : 650, () => {
            setStepIndex(stepIndex + 1);
            setTried([]);
            setPhase('open');
        });
    };

    const miss = () => {
        audioService.playGentleIncorrect();
        if (missed.includes(step)) return;
        recordWordStep(skillId, step, false);
        setMissed([...missed, step]);
        setAllMissed((list) => [...list, step]);
    };

    const choose = (option: string, right: string) => {
        if (phase !== 'open' || tried.includes(option)) return;
        if (option === right) {
            setTried([...tried, option]);
            finishStep(false);
            return;
        }
        setTried([...tried, option]);
        miss();
    };

    const checkNumbers = () => {
        if (phase !== 'open' || picked.length === 0) return;
        const ok = picked.length === problem.useful.length && picked.every((i) => problem.useful.includes(i));
        if (ok) finishStep(false);
        else miss();
    };

    const unchanged = tried.includes(answer);
    const submitAnswer = () => {
        if (phase !== 'open' || answer === '' || unchanged) return;
        if (Number(answer) === problem.answer) {
            if (mistakeId !== null) settleMistake(mistakeId, 'fixed');
            finishStep(false);
            return;
        }
        // One-step stories are ordinary calculations, so the mistake can be explained and logged like any other.
        const m = /^(\d+) ([+−×÷]) (\d+)$/.exec(problem.expression.right.replaceAll(',', ''));
        if (m && tried.length === 0) {
            const operator = (m[2] === '−' ? '-' : m[2]) as Question['operator'];
            const q: Question = { key: problem.template, skillId, left: Number(m[1]), right: Number(m[3]), result: null, operator, answer: problem.answer };
            const given = Number(answer);
            setMistakeId(recordMistake({ skillId, operator, left: q.left, right: q.right, result: null, answer: q.answer, given, ms: msSince(startRef.current), kind: classifyMistake(q, given), outcome: 'missed' }));
        }
        setTried([...tried, answer]);
        miss();
        if (tried.length > 0) finishStep(true);
    };

    const digit = (n: number) => phase === 'open' && step === 'compute' && setAnswer((v) => (v === '0' ? String(n) : (v + n).slice(0, MAX_DIGITS)));
    const erase = () => phase === 'open' && step === 'compute' && setAnswer((v) => v.slice(0, -1));

    useEffect(() => {
        keyRef.current = (e) => {
            if (step !== 'compute') return;
            if (e.key >= '0' && e.key <= '9') digit(Number(e.key));
            else if (e.key === 'Backspace') erase();
            else if (e.key === 'Enter') {
                e.preventDefault();
                submitAnswer();
            }
        };
    });
    useEffect(() => {
        const listener = (e: KeyboardEvent) => keyRef.current(e);
        window.addEventListener('keydown', listener);
        return () => window.removeEventListener('keydown', listener);
    }, []);

    if (!user) return null;

    if (finished) {
        const position = wordSkills.findIndex((s) => s.id === skillId);
        const next = wordSkills[position + 1];
        const counts = [...new Set(allMissed)].map((s) => ({ s, n: allMissed.filter((x) => x === s).length })).sort((x, y) => y.n - x.n);
        return (
            <ResultScreen
                user={user}
                summary={finished.summary}
                correctCount={correct}
                totalQuestions={WORD_COUNT}
                coins={finished.coins}
                perfect={correct === WORD_COUNT}
                notes={counts.length > 0 ? [tp('wordWeak', lang, { step: t(`wsn_${counts[0].s}`, lang) })] : []}
                hasNext={next !== undefined}
                onNext={() => next && onNext(next.id)}
                onMap={onBack}
                onOpenPack={onOpenPack}
                onBlocks={onBlocks}
            />
        );
    }

    const solved = isLastStep && phase === 'right';
    const [a, b] = problem.useful.map((i) => problem.numbers[i]);
    const done = (s: WordStep) => steps.indexOf(s) < stepIndex; // also true for a step that was dropped
    const picture = (kind: Picture) => <BarPicture kind={kind} a={a} b={b} labels={problem.labels} lang={lang} />;

    const upper = (
        <>
            <div className="w-full rounded-3xl border-4 border-amber-900/20 bg-white px-4 py-2 text-[clamp(18px,2.7dvh,24px)] font-bold leading-[1.5] text-amber-950 shadow-lg" data-testid="story">
                {problem.parts.map((part, i) => {
                    if ('text' in part) return <span key={i}>{part.text}</span>;
                    const on = picked.includes(part.index);
                    const text = part.number.toLocaleString('en-US');
                    if (step !== 'know') return <span key={i} className="font-black text-sky-800">{text}</span>;
                    return (
                        <button
                            key={i}
                            onClick={() => phase === 'open' && setPicked(on ? picked.filter((x) => x !== part.index) : [...picked, part.index])}
                            aria-pressed={on}
                            className={`mx-1 inline-flex h-12 min-w-12 items-center justify-center rounded-xl border-[3px] px-2 align-middle font-black ${on ? 'border-green-800 bg-green-200' : 'border-sky-600 bg-sky-50'}`}
                        >
                            {text}
                        </button>
                    );
                })}
            </div>
            {step === 'expression' && problem.picture && done('picture') && <div className="hidden h-[84px] w-full max-w-[320px] rounded-2xl bg-white/90 p-1 [@media(min-height:700px)]:block">{picture(problem.picture.right)}</div>}
            {(step === 'compute' || step === 'unit') && (
                <div className={`max-w-full rounded-2xl border-4 bg-[#2c3e50] px-4 py-1 text-center text-[clamp(22px,3.8dvh,34px)] font-black text-white ${phase === 'told' ? 'border-amber-400' : 'border-[#e6ccb2]'}`} data-testid="work">
                    {problem.expression.right} = <span className="text-amber-200">{phase === 'told' || step === 'unit' ? problem.answer.toLocaleString('en-US') : answer || '?'}</span>
                    {solved && <span> {problem.unit.right}</span>}
                </div>
            )}
            <MessageSlot>
                {solved ? (
                    <div className="rounded-2xl bg-white px-4 py-1 text-amber-950 shadow">
                        <div className="text-xl font-black text-green-800">{t('wordSolved', lang)}</div>
                        <div className="text-lg font-bold">{problem.say}</div>
                    </div>
                ) : phase === 'told' ? (
                    <div className="rounded-2xl bg-white px-4 py-1 text-lg font-black text-amber-950 shadow">{tp('wordAnswerWas', lang, { n: problem.answer.toLocaleString('en-US') })}</div>
                ) : phase === 'right' ? (
                    <div className="rounded-2xl bg-white px-4 py-1 text-xl font-black text-green-800 shadow">{t('wordYes', lang)}</div>
                ) : (
                    <div className="text-xl font-black leading-tight text-amber-950">
                        {t(`ws_${step}`, lang)}
                        {missed.includes(step) && <div className="mt-0.5 rounded-xl bg-white px-3 py-0.5 text-base font-bold" role="alert">💡 {t(`wh_${step}`, lang)}</div>}
                    </div>
                )}
            </MessageSlot>
        </>
    );

    const optionTone = (option: string, right: string) =>
        phase !== 'open' && option === right
            ? 'border-green-900 bg-green-200 text-amber-950'
            : tried.includes(option) || phase !== 'open'
              ? 'border-slate-400 bg-slate-200 text-slate-600'
              : 'border-sky-900 bg-white text-amber-950';
    const options = (c: { options: string[]; right: string }) => (
        <div className="flex flex-col gap-2.5">
            {c.options.map((o) => (
                <button key={o} onClick={() => choose(o, c.right)} disabled={phase !== 'open' || tried.includes(o)} className={`min-h-[clamp(52px,8dvh,72px)] rounded-2xl border-2 border-b-[6px] px-3 py-1 text-[clamp(18px,2.8dvh,24px)] font-black leading-tight transition active:translate-y-0.5 ${optionTone(o, c.right)}`}>
                    {o}
                </button>
            ))}
        </div>
    );

    const lower =
        step === 'know' ? (
            <SubmitButton onClick={checkNumbers} disabled={phase !== 'open' || picked.length === 0} label={`${t('submit', lang)} ✅`} />
        ) : step === 'picture' && problem.picture ? (
            <div className="flex flex-col gap-2">
                {problem.picture.options.map((kind, i) => (
                    <button key={kind} aria-label={`${t('ws_picture', lang)} ${i + 1}`} onClick={() => problem.picture && choose(kind, problem.picture.right)} disabled={phase !== 'open' || tried.includes(kind)} className={`h-[clamp(84px,14dvh,112px)] rounded-2xl border-2 border-b-[6px] px-2 py-1 transition active:translate-y-0.5 disabled:opacity-70 ${optionTone(kind, problem.picture?.right ?? '')}`}>
                        {picture(kind)}
                    </button>
                ))}
            </div>
        ) : step === 'compute' ? (
            <>
                <Keypad compact deleteLabel={t('deleteKey', lang)} onDigit={digit} onBackspace={erase} />
                <SubmitButton compact onClick={submitAnswer} disabled={phase !== 'open' || answer === '' || unchanged} label={`${t('submit', lang)} ✅`} />
            </>
        ) : (
            options(step === 'ask' ? problem.ask : step === 'first' && problem.first ? problem.first : step === 'unit' ? problem.unit : problem.expression)
        );

    return (
        <PracticeShell
            background={solved ? 'from-green-300 to-green-500' : missed.includes(step) ? 'from-amber-200 to-amber-300' : 'from-sky-300 via-sky-100 to-green-400'}
            top={
                <PracticeTopRow onBack={onBack} backLabel={t('exit', lang)} backText={t('exit', lang)}>
                    <TopChip>{t('questionProgress', lang).replace('{n}', String(index + 1)).replace('{total}', String(WORD_COUNT))}</TopChip>
                    <TopChip>{tp('wordStep', lang, { n: stepIndex + 1, total: steps.length })}</TopChip>
                </PracticeTopRow>
            }
            upper={upper}
            lower={lower}
        />
    );
};
