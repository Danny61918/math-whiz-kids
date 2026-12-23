import React, { useEffect, useRef, useState } from 'react';
import { nextInUnit } from '../data/skills';
import { audioService } from '../services/audioService';
import { useCurrentUser, useGameStore } from '../store/useGameStore';
import { t, tp } from '../utils/i18n';
import type { Question } from '../utils/mathEngine';
import { classifyMistake } from '../utils/mistakes';
import { ORDER_COUNT, apply, buildOrderSession, collapse, readyOps, whyNot, type Op, type OrderReason, type Token } from '../utils/orderOps';
import { useShortSession } from '../utils/useShortSession';
import { Keypad, MessageSlot, PracticeShell, PracticeTopRow, SubmitButton, TopChip } from './PracticeParts';
import { ResultScreen } from './ResultScreen';

interface Props {
    skillId: string;
    onBack: () => void;
    onNext: (skillId: string) => void;
    onOpenPack: () => void;
    onBlocks: () => void;
}

const MAX_DIGITS = 5;
const AUTO_NEXT_MS = 1800;

const lineText = (tokens: Token[]) => tokens.join(' ').replaceAll('( ', '(').replaceAll(' )', ')');

/** Tap the operator that comes first, work it out, and the next line of the written working appears. */
export const OrderScreen: React.FC<Props> = ({ skillId, onBack, onNext, onOpenPack, onBlocks }) => {
    const user = useCurrentUser();
    const lang = user?.language ?? 'zh-TW';
    const recordMistake = useGameStore((s) => s.recordMistake);
    const settleMistake = useGameStore((s) => s.settleMistake);
    const [session] = useState(() => buildOrderSession(skillId, Math.random));
    const { index, correct, award, finished, score, advance, elapsed } = useShortSession(skillId, ORDER_COUNT);
    const [lines, setLines] = useState<Token[][]>([]); // working below the question
    const [at, setAt] = useState<number | null>(null); // chosen operator of the current line
    const [answer, setAnswer] = useState('');
    const [wrong, setWrong] = useState<string[]>([]); // wrong results of this step
    const [reason, setReason] = useState<OrderReason | null>(null);
    const [mistakeId, setMistakeId] = useState<number | null>(null);
    const [missed, setMissed] = useState(false);
    const [told, setTold] = useState<string | null>(null);
    const timerRef = useRef<number | undefined>(undefined);
    const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
    useEffect(() => () => window.clearTimeout(timerRef.current), []);

    const all = [session[index], ...lines];
    const tokens = all[all.length - 1];
    const done = tokens.length === 1;

    const goOn = () => {
        window.clearTimeout(timerRef.current);
        if (!advance()) return;
        setLines([]);
        setMissed(false);
        setTold(null);
    };
    const goRef = useRef(goOn);
    useEffect(() => {
        goRef.current = goOn;
    });

    const tapOp = (i: number) => {
        if (done || at === i) return;
        setTold(null);
        if (!readyOps(tokens).includes(i)) {
            if (at !== null) return;
            audioService.playGentleIncorrect();
            setReason(whyNot(tokens, i));
            setMissed(true);
            return;
        }
        setReason(null);
        setAt(i);
        setAnswer('');
        setWrong([]);
        setMistakeId(null);
    };

    const step = at === null ? null : { a: tokens[at - 1] as number, op: tokens[at] as Op, b: tokens[at + 1] as number };

    const write = (slip: boolean) => {
        if (at === null) return;
        const next = collapse(tokens, at);
        setLines([...lines, next]);
        setAt(null);
        setAnswer('');
        setWrong([]);
        if (next.length > 1) return;
        score(!slip);
        if (!slip) timerRef.current = window.setTimeout(() => goRef.current(), AUTO_NEXT_MS);
    };

    const press = () => {
        if (done) return goOn();
        if (!step || answer === '' || wrong.includes(answer)) return;
        const right = apply(step.op, step.a, step.b);
        const given = Number(answer);
        if (given === right) {
            if (mistakeId !== null) settleMistake(mistakeId, 'fixed');
            audioService.playCorrect();
            write(missed);
            return;
        }
        audioService.playGentleIncorrect();
        setMissed(true);
        if (wrong.length === 0) {
            const operator = (step.op === '−' ? '-' : step.op) as Question['operator'];
            const q: Question = { key: 'order', skillId, left: step.a, right: step.b, result: null, operator, answer: right };
            setMistakeId(recordMistake({ skillId, operator, left: step.a, right: step.b, result: null, answer: right, given, ms: elapsed(), kind: classifyMistake(q, given), outcome: 'missed' }));
            setWrong([answer]);
            return;
        }
        setTold(`${step.a} ${step.op} ${step.b} = ${right}`);
        write(true);
    };

    const digit = (n: number) => step && setAnswer((v) => (v === '0' ? String(n) : (v + n).slice(0, MAX_DIGITS)));
    const erase = () => step && setAnswer((v) => v.slice(0, -1));

    useEffect(() => {
        keyRef.current = (e) => {
            if (e.key >= '0' && e.key <= '9') digit(Number(e.key));
            else if (e.key === 'Backspace') erase();
            else if (e.key === 'Enter' && (step || done)) {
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
            <ResultScreen user={user} summary={award.summary} correctCount={correct} totalQuestions={ORDER_COUNT} coins={award.coins} perfect={correct === ORDER_COUNT} hasNext={next !== undefined} onNext={() => next && onNext(next)} onMap={onBack} onOpenPack={onOpenPack} onBlocks={onBlocks} />
        );
    }

    const upper = (
        <>
            <div className="w-full rounded-3xl border-4 border-amber-900/20 bg-white px-3 py-2 font-black text-amber-950 shadow-lg" data-testid="working">
                {all.slice(0, -1).map((line, i) => (
                    <div key={i} className="text-[clamp(18px,2.8dvh,24px)] leading-snug text-stone-600">
                        <span className="inline-block w-6">{i > 0 ? '=' : ''}</span>
                        {lineText(line)}
                    </div>
                ))}
                <div className="flex flex-wrap items-center text-[clamp(22px,min(6.4vw,4.4dvh),38px)] leading-none">
                    {lines.length > 0 && <span className="inline-block w-6 text-[24px]">=</span>}
                    {tokens.map((tok, i) =>
                        typeof tok === 'number' ? (
                            <span key={i} className={`rounded-lg px-1 py-1 ${at !== null && Math.abs(i - at) === 1 ? 'bg-yellow-300' : done ? 'text-green-800' : ''}`}>{tok}</span>
                        ) : tok === '(' || tok === ')' ? (
                            <span key={i} className="text-pink-700">{tok}</span>
                        ) : (
                            <button key={i} onClick={() => tapOp(i)} disabled={at !== null && at !== i} aria-label={`${tokens[i - 1]} ${tok} ${tokens[i + 1]}`} aria-pressed={at === i} className={`mx-0.5 flex h-12 w-12 items-center justify-center rounded-full border-[3px] ${at === i ? 'border-pink-800 bg-pink-600 text-white' : 'border-sky-700 bg-sky-100 text-sky-950 disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-600'}`}>
                                {tok}
                            </button>
                        ),
                    )}
                </div>
            </div>
            {step && (
                <div className="rounded-2xl border-4 border-[#e6ccb2] bg-[#2c3e50] px-4 py-1 text-[clamp(24px,4dvh,34px)] font-black text-white" data-testid="step">
                    {step.a} {step.op} {step.b} = <span className="text-amber-200">{answer || '?'}</span>
                </div>
            )}
            <MessageSlot>
                {done ? (
                    <div className="rounded-2xl bg-white px-4 py-1 text-xl font-black text-green-800 shadow">{t('wordSolved', lang)}</div>
                ) : wrong.length > 0 ? (
                    <div role="alert" className="rounded-2xl bg-white px-3 py-1 text-base font-bold text-amber-950 shadow">💡 {t('orderAgain', lang)}</div>
                ) : reason ? (
                    <div role="alert" className="rounded-2xl bg-white px-3 py-1 text-base font-bold leading-snug text-amber-950 shadow">💡 {t(`order_${reason}`, lang)}</div>
                ) : (
                    <div className="text-xl font-black leading-tight text-amber-950">
                        {told && <div className="mb-1 rounded-2xl bg-white px-3 py-0.5 text-lg">{tp('orderTold', lang, { step: told })}</div>}
                        {t(step ? 'orderCompute' : lines.length > 0 ? 'orderNext' : 'orderFirst', lang)}
                    </div>
                )}
            </MessageSlot>
        </>
    );

    return (
        <PracticeShell
            background={done ? 'from-green-300 to-green-500' : wrong.length > 0 || reason ? 'from-amber-200 to-amber-300' : 'from-sky-300 via-sky-100 to-green-400'}
            top={
                <PracticeTopRow onBack={onBack} backLabel={t('exit', lang)} backText={t('exit', lang)}>
                    <TopChip>{t('questionProgress', lang).replace('{n}', String(index + 1)).replace('{total}', String(ORDER_COUNT))}</TopChip>
                </PracticeTopRow>
            }
            upper={upper}
            lower={
                <>
                    <div className={step ? '' : 'pointer-events-none opacity-40'} aria-hidden={!step} inert={!step}>
                        <Keypad compact deleteLabel={t('deleteKey', lang)} onDigit={digit} onBackspace={erase} />
                    </div>
                    <SubmitButton compact onClick={press} disabled={!done && (!step || answer === '' || wrong.includes(answer))} label={done ? `${t('goOn', lang)} ▶` : `${t('submit', lang)} ✅`} />
                </>
            }
        />
    );
};
