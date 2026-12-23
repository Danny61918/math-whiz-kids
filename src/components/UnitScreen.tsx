import React, { useEffect, useRef, useState } from 'react';
import { nextInUnit } from '../data/skills';
import { audioService } from '../services/audioService';
import { useCurrentUser } from '../store/useGameStore';
import { t } from '../utils/i18n';
import { boxCount, buildUnitSession, checkBoxes, plainMath, unitCount } from '../utils/units';
import { useShortSession } from '../utils/useShortSession';
import { MathText } from './MathText';
import { Keypad, MessageSlot, PracticeShell, PracticeTopRow, SubmitButton, TopChip } from './PracticeParts';
import { ResultScreen } from './ResultScreen';
import { UnitVisual } from './UnitVisual';

interface Props {
    skillId: string;
    onBack: () => void;
    onNext: (skillId: string) => void;
    onOpenPack: () => void;
    onBlocks: () => void;
}

const MAX_CHARS = 6;
const AUTO_NEXT_MS = 1300;

/** Units, decimals, fractions and easy ways to calculate: fill the boxes or choose, with a picture as help. */
export const UnitScreen: React.FC<Props> = ({ skillId, onBack, onNext, onOpenPack, onBlocks }) => {
    const user = useCurrentUser();
    const lang = user?.language ?? 'zh-TW';
    const total = unitCount(skillId);
    const [session] = useState(() => buildUnitSession(skillId, lang, Math.random));
    const { index, correct, award, finished, score, advance } = useShortSession(skillId, total);
    const [partIndex, setPartIndex] = useState(0);
    const [typed, setTyped] = useState<string[]>([]);
    const [active, setActive] = useState(0);
    const [tried, setTried] = useState<string[]>([]); // wrong choices, or wrong typed answers joined by "|"
    const [missed, setMissed] = useState(false); // anywhere in this question
    const [phase, setPhase] = useState<'open' | 'right' | 'told'>('open');
    const timerRef = useRef<number | undefined>(undefined);
    const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
    useEffect(() => () => window.clearTimeout(timerRef.current), []);

    const parts = session[index].parts;
    const part = parts[partIndex];
    const boxes = boxCount(part.line);
    const open = phase === 'open';
    const value = (i: number) => typed[i] ?? '';

    const goOn = () => {
        window.clearTimeout(timerRef.current);
        if (partIndex + 1 < parts.length) setPartIndex(partIndex + 1);
        else {
            if (!advance()) return;
            setPartIndex(0);
            setMissed(false);
        }
        setTyped([]);
        setActive(0);
        setTried([]);
        setPhase('open');
    };

    const settle = (result: 'right' | 'told', slip: boolean) => {
        setPhase(result);
        if (result === 'right') audioService.playCorrect();
        if (partIndex + 1 >= parts.length) score(!slip);
        // After a slip the child reads the explanation at their own pace.
        if (tried.length === 0 && result === 'right') timerRef.current = window.setTimeout(() => goRef.current(), AUTO_NEXT_MS);
    };
    const goRef = useRef(goOn);
    useEffect(() => {
        goRef.current = goOn;
    });

    const miss = (what: string) => {
        audioService.playGentleIncorrect();
        setTried([...tried, what]);
        setMissed(true);
    };

    const choose = (option: string) => {
        if (!open || tried.includes(option)) return;
        if (option === part.right) settle('right', missed);
        else miss(option);
    };

    const nextEmpty = (): number => {
        const empty = Array.from({ length: boxes }, (_, i) => i).filter((i) => value(i) === '');
        const later = empty.find((i) => i > active);
        return later ?? (part.anyForm ? -1 : (empty.find((i) => i !== active) ?? -1));
    };
    const target = nextEmpty();
    const joined = Array.from({ length: boxes }, (_, i) => value(i)).join('|');
    const ready = target >= 0 ? part.anyForm || value(active) !== '' : /\d/.test(joined) && (part.anyForm || value(active) !== '') && !tried.includes(joined);

    const press = () => {
        if (!open) return goOn();
        if (!ready) return;
        if (target >= 0) return setActive(target);
        if (checkBoxes(part, typed)) return settle('right', missed);
        miss(joined);
        if (tried.length > 0) settle('told', true);
        else setActive(0);
    };

    const write = (change: (v: string) => string) => {
        if (!open || boxes === 0) return;
        setTyped(Array.from({ length: boxes }, (_, i) => (i === active ? change(value(i)) : value(i))));
    };
    const digit = (n: number) => write((v) => (v === '0' ? String(n) : (v + n).slice(0, MAX_CHARS)));
    const point = () => part.decimal && write((v) => (v.includes('.') ? v : `${v || '0'}.`));
    const erase = () => write((v) => v.slice(0, -1));

    useEffect(() => {
        keyRef.current = (e) => {
            if (e.key >= '0' && e.key <= '9') digit(Number(e.key));
            else if (e.key === '.') point();
            else if (e.key === 'Backspace') erase();
            else if (e.key === 'Enter' && (boxes > 0 || !open)) {
                e.preventDefault();
                press();
            }
        };
    });
    useEffect(() => {
        const listener = (e: KeyboardEvent) => keyRef.current(e);
        window.addEventListener('keydown', listener);
        return () => window.removeEventListener('keydown', listener);
    }, []);

    if (!user) return null;

    if (finished && award) {
        const next = nextInUnit(skillId);
        return (
            <ResultScreen user={user} summary={award.summary} correctCount={correct} totalQuestions={total} coins={award.coins} perfect={correct === total} hasNext={next !== undefined} onNext={() => next && onNext(next)} onMap={onBack} onOpenPack={onOpenPack} onBlocks={onBlocks} />
        );
    }

    const inFraction = /\{[^}]*\[/.test(part.line);
    const box = (i: number) => {
        const shown = phase === 'told' ? (part.anyForm && i === 0 && part.answers?.[0] === 0 ? '' : String(part.answers?.[i])) : value(i);
        const tone = phase === 'right' ? 'border-green-700 bg-green-100' : phase === 'told' ? 'border-amber-600 bg-amber-100' : i === active ? 'border-pink-700 bg-pink-50 ring-4 ring-pink-300' : 'border-slate-500 bg-white';
        return (
            <button onClick={() => open && setActive(i)} aria-label={`${t('answerBox', lang)} ${i + 1}: ${shown || '?'}`} className={`mx-1 inline-flex h-12 items-center justify-center rounded-xl border-[3px] px-1.5 align-middle font-black text-amber-950 ${inFraction ? 'min-w-14' : 'min-w-[72px]'} ${tone}`}>
                {shown || (open && i === active ? <span className="animate-pulse text-pink-700">|</span> : '')}
            </button>
        );
    };

    const showVisual = part.visual && (part.visualFirst || tried.length > 0);
    const upper = (
        <>
            {/* On short screens the hint takes the place of the instruction, which was read already. */}
            <p className={`text-center text-lg font-black leading-tight text-amber-950 ${boxes > 0 && tried.length > 0 ? '[@media(max-height:700px)]:hidden' : ''}`}>{part.ask.includes('{') ? <MathText text={part.ask} /> : part.ask}</p>
            {part.line && (
                <div className="max-w-full rounded-3xl border-4 border-amber-900/20 bg-white px-3 py-2 text-center break-keep text-[clamp(22px,3.8dvh,34px)] font-black leading-[1.5] text-amber-950 shadow-lg" data-testid="line">
                    <MathText text={part.line} box={boxes > 0 ? box : undefined} />
                </div>
            )}
            {showVisual && part.visual && (
                <div className="w-full max-w-[380px] rounded-2xl bg-white/90 px-3 py-1.5" data-testid="visual">
                    <UnitVisual visual={part.visual} />
                </div>
            )}
            <MessageSlot>
                {!open ? (
                    <div className="rounded-2xl bg-white px-4 py-1 text-amber-950 shadow">
                        <div className={`text-lg font-black ${phase === 'right' ? 'text-green-800' : ''}`}>{t(phase === 'right' ? 'wordYes' : 'unitTold', lang)}</div>
                        <div className="text-lg font-bold leading-snug"><MathText text={part.explain} /></div>
                    </div>
                ) : (
                    tried.length > 0 && <div role="alert" className="rounded-2xl bg-white px-3 py-1 text-base font-bold leading-snug text-amber-950 shadow">💡 <MathText text={part.hint} /></div>
                )}
            </MessageSlot>
        </>
    );

    const goButton = <SubmitButton compact onClick={press} disabled={open && !ready} label={open ? (target >= 0 ? `${t('nextBox', lang)} ▶` : `${t('submit', lang)} ✅`) : `${t('goOn', lang)} ▶`} />;
    const lower = part.options ? (
        <div className="flex flex-col gap-2.5">
            {part.options.map((o) => {
                const tone = !open && o === part.right ? 'border-green-900 bg-green-200 text-amber-950' : tried.includes(o) || !open ? 'border-slate-400 bg-slate-200 text-slate-600' : 'border-sky-900 bg-white text-amber-950';
                return (
                    <button key={o} onClick={() => choose(o)} disabled={!open || tried.includes(o)} aria-label={plainMath(o)} className={`min-h-[clamp(52px,9dvh,76px)] rounded-2xl border-2 border-b-[6px] px-3 py-1 text-[clamp(20px,3.2dvh,28px)] font-black leading-tight transition active:translate-y-0.5 ${tone}`}>
                        <MathText text={o} />
                    </button>
                );
            })}
            {!open && tried.length > 0 && goButton}
        </div>
    ) : !open && tried.length > 0 ? (
        goButton // the keys make room for the explanation
    ) : (
        <>
            <Keypad
                compact
                deleteLabel={t('deleteKey', lang)}
                onDigit={digit}
                onBackspace={erase}
                extra={
                    part.decimal && (
                        <button onClick={point} aria-label={t('pointKey', lang)} className="h-[clamp(48px,7.6dvh,80px)] rounded-2xl border-b-[5px] border-[#6b4423] bg-[#8f5a2b] text-[clamp(28px,4.8dvh,40px)] font-black leading-none text-white shadow-md transition active:translate-y-1 active:border-b-0">
                            .
                        </button>
                    )
                }
            />
            {goButton}
        </>
    );

    return (
        <PracticeShell
            background={phase === 'right' ? 'from-green-300 to-green-500' : tried.length > 0 ? 'from-amber-200 to-amber-300' : 'from-sky-300 via-sky-100 to-green-400'}
            top={
                <PracticeTopRow onBack={onBack} backLabel={t('exit', lang)} backText={t('exit', lang)}>
                    <TopChip>{t('questionProgress', lang).replace('{n}', String(index + 1)).replace('{total}', String(total))}</TopChip>
                </PracticeTopRow>
            }
            upper={upper}
            lower={lower}
        />
    );
};
