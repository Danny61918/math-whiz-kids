import React, { useEffect, useRef, useState } from 'react';
import { SPOT_SKILL } from '../data/skills';
import { useCurrentUser, useGameStore, type SessionSummary } from '../store/useGameStore';
import { audioService } from '../services/audioService';
import { t, tp } from '../utils/i18n';
import { questionCoins, sessionBonus } from '../utils/rewards';
import { QUESTION_COUNT } from '../utils/session';
import { buildSpotSession } from '../utils/spot';
import { MessageSlot, PracticeShell, PracticeTopRow, TopChip } from './PracticeParts';
import { ResultScreen } from './ResultScreen';

interface Props {
    onBack: () => void;
    onOpenPack: () => void;
    onBlocks: () => void;
}

const TOTAL = QUESTION_COUNT.grade4;
const CELL = 'flex h-[clamp(48px,8dvh,68px)] w-[clamp(48px,13vw,64px)] items-center justify-center text-[clamp(32px,6dvh,48px)] font-black leading-none';

/** A finished written calculation: tap the wrong digit, or say that everything is right. Two looks per calculation. */
export const SpotScreen: React.FC<Props> = ({ onBack, onOpenPack, onBlocks }) => {
    const user = useCurrentUser();
    const addCoins = useGameStore((s) => s.addCoins);
    const recordAnswer = useGameStore((s) => s.recordAnswer);
    const completeSession = useGameStore((s) => s.completeSession);
    const [puzzles] = useState(() => buildSpotSession(TOTAL, Math.random));
    const [index, setIndex] = useState(0);
    const [missed, setMissed] = useState<number | 'all' | null>(null); // the first, wrong choice
    const [solved, setSolved] = useState<'yes' | 'no' | null>(null);
    const [correct, setCorrect] = useState(0);
    const [earned, setEarned] = useState(0);
    const [finished, setFinished] = useState<{ coins: number; summary: SessionSummary | null } | null>(null);
    const startRef = useRef(0);
    const timerRef = useRef<number | undefined>(undefined);

    useEffect(() => {
        startRef.current = Date.now();
    }, [index]);
    useEffect(() => () => window.clearTimeout(timerRef.current), []);

    if (!user) return null;
    const lang = user.language;

    if (finished) {
        return (
            <ResultScreen
                user={user}
                summary={finished.summary}
                correctCount={correct}
                totalQuestions={TOTAL}
                coins={finished.coins}
                perfect={correct === TOTAL}
                hasNext={false}
                onNext={onBack}
                onMap={onBack}
                onOpenPack={onOpenPack}
                onBlocks={onBlocks}
            />
        );
    }

    const puzzle = puzzles[index];
    const target = puzzle.wrongColumn ?? 'all';

    const choose = (choice: number | 'all') => {
        if (solved || choice === missed) return;
        const ok = choice === target;
        const first = missed === null;
        if (first) recordAnswer(SPOT_SKILL.id, ok, Date.now() - startRef.current);
        if (!ok && first) {
            setMissed(choice);
            audioService.playGentleIncorrect();
            return;
        }
        const nextCorrect = correct + (ok && first ? 1 : 0);
        const nextEarned = earned + (ok ? questionCoins(SPOT_SKILL, !first) : 0);
        setCorrect(nextCorrect);
        setEarned(nextEarned);
        setSolved(ok ? 'yes' : 'no');
        if (ok) audioService.playCorrect();
        else audioService.playGentleIncorrect();

        // Awarded at once on the last one, so leaving during the explanation loses nothing.
        const isLast = index + 1 >= puzzles.length;
        const coins = sessionBonus(nextEarned, nextCorrect, TOTAL);
        let summary: SessionSummary | null = null;
        if (isLast) {
            addCoins(coins);
            summary = completeSession({ skillId: SPOT_SKILL.id, correct: nextCorrect, total: TOTAL });
        }
        timerRef.current = window.setTimeout(() => {
            if (isLast) {
                audioService.playWin();
                setFinished({ coins, summary });
                return;
            }
            setIndex(index + 1);
            setMissed(null);
            setSolved(null);
        }, puzzle.kind || !ok ? 3000 : 1500);
    };

    const columns = Math.max(String(puzzle.a).length, String(puzzle.b).length, String(puzzle.shown).length);
    const row = (n: number, sign: string) => {
        const text = String(n).padStart(columns, ' ');
        return (
            <>
                <span className={CELL}>{sign}</span>
                {[...text].map((ch, i) => <span key={i} className={CELL}>{ch}</span>)}
            </>
        );
    };

    const upper = (
        <>
            <p className="text-center text-lg font-black text-amber-950">🔍 {t('spotIntro', lang)}</p>
            <div className="grid rounded-3xl border-4 border-amber-900/20 bg-white px-2 py-2 text-amber-950 shadow-lg" style={{ gridTemplateColumns: `repeat(${columns + 1}, auto)` }}>
                {row(puzzle.a, '')}
                {row(puzzle.b, puzzle.operator === '-' ? '−' : puzzle.operator)}
                <span className="col-span-full my-1 h-1 rounded bg-amber-950" />
                <span className={CELL} />
                {[...String(puzzle.shown).padStart(columns, ' ')].map((ch, i) => {
                    if (ch === ' ') return <span key={i} className={CELL} />;
                    const column = columns - 1 - i;
                    const reveal = solved !== null && column === puzzle.wrongColumn;
                    const tone = reveal ? 'border-green-700 bg-green-200' : missed === column ? 'border-slate-300 bg-slate-200 text-slate-600' : 'border-sky-600 bg-sky-50';
                    return (
                        <button key={i} onClick={() => choose(column)} data-column={column} className={`${CELL} rounded-xl border-[3px] active:scale-95 ${tone}`}>
                            {ch}
                        </button>
                    );
                })}
            </div>
            <MessageSlot>
                {solved === null && missed !== null && <div className="rounded-2xl bg-white px-4 py-1 text-lg font-black text-amber-950 shadow">{t('spotLook', lang)}</div>}
                {solved && (
                    <div className="rounded-2xl bg-white px-4 py-1 text-amber-950 shadow">
                        <div className={`text-xl font-black ${solved === 'yes' ? 'text-green-800' : ''}`}>
                            {puzzle.kind ? (solved === 'yes' ? t('spotYes', lang) : t('incorrect', lang)) : t(solved === 'yes' ? 'spotRightOne' : 'spotWasRight', lang)}
                        </div>
                        {puzzle.kind && (
                            <div className="text-base font-bold">
                                {t(`spotWhy_${puzzle.kind}`, lang)} · {tp('spotAnswerIs', lang, { n: puzzle.answer.toLocaleString('en-US') })}
                            </div>
                        )}
                    </div>
                )}
            </MessageSlot>
        </>
    );

    return (
        <PracticeShell
            background={solved === 'yes' ? 'from-green-300 to-green-500' : missed !== null ? 'from-amber-200 to-amber-300' : 'from-sky-300 via-sky-100 to-green-400'}
            top={
                <PracticeTopRow onBack={onBack} backLabel={t('exit', lang)} backText={t('exit', lang)}>
                    <TopChip>{t('questionProgress', lang).replace('{n}', String(index + 1)).replace('{total}', String(TOTAL))}</TopChip>
                </PracticeTopRow>
            }
            upper={upper}
            lower={
                <button
                    onClick={() => choose('all')}
                    disabled={solved !== null || missed === 'all'}
                    className="h-[clamp(56px,9dvh,76px)] w-full rounded-2xl border-b-[6px] border-green-900 bg-green-700 text-[clamp(24px,4dvh,32px)] font-black text-white transition active:translate-y-1 active:border-b-0 disabled:border-slate-400 disabled:bg-slate-300 disabled:text-slate-700"
                >
                    ✅ {t('spotAllRight', lang)}
                </button>
            }
        />
    );
};
