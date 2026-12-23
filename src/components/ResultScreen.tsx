import React, { useEffect, useState } from 'react';
import type { SessionSummary, UserProfile } from '../store/useGameStore';
import { BLOCK_PRICE } from '../data/blocks';
import { audioService } from '../services/audioService';
import { t, tp } from '../utils/i18n';
import { Confetti } from './Confetti';

interface Props {
    user: UserProfile;
    summary: SessionSummary | null;
    correctCount: number;
    totalQuestions: number;
    coins: number;
    perfect: boolean;
    /** Extra lines, e.g. mistakes the child caught. */
    notes?: string[];
    hasNext: boolean;
    onNext: () => void;
    onMap: () => void;
    onOpenPack: () => void;
    onBlocks: () => void;
}

const STAR_DELAY_MS = 600;

export const ResultScreen: React.FC<Props> = ({
    user, summary, correctCount, totalQuestions, coins, perfect, notes = [], hasNext, onNext, onMap, onOpenPack, onBlocks,
}) => {
    const lang = user.language;
    const stars = summary?.stars ?? 1;
    const [shownStars, setShownStars] = useState(0);
    const [shownCoins, setShownCoins] = useState(0);

    useEffect(() => {
        const timers = Array.from({ length: stars }, (_, i) =>
            window.setTimeout(() => {
                setShownStars(i + 1);
                audioService.playStar(i);
            }, STAR_DELAY_MS * (i + 1)),
        );
        return () => timers.forEach((id) => window.clearTimeout(id));
    }, [stars]);

    useEffect(() => {
        if (coins <= 0) return;
        const step = Math.max(1, Math.ceil(coins / 30));
        const id = window.setInterval(() => {
            setShownCoins((c) => {
                if (c + step >= coins) {
                    window.clearInterval(id);
                    return coins;
                }
                return c + step;
            });
        }, 40);
        return () => window.clearInterval(id);
    }, [coins]);

    // Packs are offered here only when a ticket pays for them, so block money is never spent by accident.
    const canGetBlock = user.coins >= BLOCK_PRICE[user.mode];
    const big = user.mode === 'kinder' ? 'min-h-[72px] text-2xl' : 'min-h-[60px] text-xl';

    return (
        <div className="min-h-dvh bg-gradient-to-b from-sky-300 via-sky-100 to-green-400 flex flex-col items-center justify-center px-4 py-6 font-sans">
            {stars === 3 && <Confetti />}
            <div className="relative z-50 bg-white p-5 sm:p-6 rounded-3xl shadow-2xl text-center max-w-[520px] w-full border-[6px] border-[#d4a373]">
                <h2 className="text-3xl font-black text-green-900 mb-3">{t('practiceComplete', lang)}</h2>

                <div className="flex justify-center gap-2 mb-3 text-[clamp(64px,18vw,88px)] leading-none" aria-label={`${stars} / 3`}>
                    {[1, 2, 3].map((n) => (
                        <span key={n} className={n <= shownStars ? 'animate-star-pop' : 'opacity-20 grayscale'}>
                            ⭐
                        </span>
                    ))}
                </div>
                {summary?.isNewBest && shownStars >= stars && (
                    <p className="text-xl font-black text-purple-800 mb-1">{t('newBest', lang)}</p>
                )}

                {user.mode !== 'kinder' && (
                    <p className="text-xl text-amber-950 mb-1 font-bold">
                        {t('correctCount', lang)}: {correctCount} / {totalQuestions}
                    </p>
                )}
                <p className="text-3xl font-black text-amber-800 mb-1">+ {shownCoins} 🪙</p>
                {perfect && <p className="text-lg font-bold text-green-800">{t('perfectBonus', lang)}</p>}

                <div className="my-3 flex flex-col gap-1 text-lg font-bold text-amber-950">
                    {notes.map((note) => (
                        <div key={note} className="bg-green-100 rounded-xl px-3 py-2">{note}</div>
                    ))}
                    {summary?.streakIncreased && (
                        <div className="bg-orange-100 rounded-xl px-3 py-2">
                            {tp('streakToast', lang, { n: summary.streak.count })}
                        </div>
                    )}
                    {summary?.dailyTicket && (
                        <div className="bg-sky-100 rounded-xl px-3 py-2">{t('dailyTicketEarned', lang)}</div>
                    )}
                    {summary?.milestoneTicket && (
                        <div className="bg-sky-100 rounded-xl px-3 py-2">{t('milestoneTicketEarned', lang)}</div>
                    )}
                    {summary !== null && summary.newMasteredFacts > 0 && (
                        <div className="bg-blue-100 rounded-xl px-3 py-2" data-testid="new-squares">
                            {tp('newSquares', lang, { n: summary.newMasteredFacts })}
                        </div>
                    )}
                    {summary !== null && summary.chartTickets > 0 && (
                        <div className="bg-sky-100 rounded-xl px-3 py-2" data-testid="chart-tickets">
                            {tp('chartTicketsEarned', lang, { n: summary.chartTickets })}
                        </div>
                    )}
                </div>

                <div className="flex flex-col gap-3">
                    {canGetBlock && (
                        <button
                            onClick={onBlocks}
                            className={`${big} w-full bg-pink-700 hover:bg-pink-600 text-white font-black rounded-2xl border-b-8 border-pink-900 transition active:translate-y-1 active:border-b-4 animate-node-pulse`}
                        >
                            🧱 {t('getABlock', lang)}
                        </button>
                    )}
                    {user.tickets > 0 && (
                        <button
                            onClick={onOpenPack}
                            className={`${big} w-full bg-purple-600 hover:bg-purple-500 text-white font-black rounded-2xl border-b-8 border-purple-800 transition active:translate-y-1 active:border-b-4`}
                        >
                            {t('openPack', lang)}
                        </button>
                    )}
                    {hasNext && (
                        <button
                            onClick={onNext}
                            className={`${big} w-full bg-green-700 hover:bg-green-600 text-white font-black rounded-2xl border-b-8 border-green-900 transition active:translate-y-1 active:border-b-4`}
                        >
                            {t('nextSkill', lang)}
                        </button>
                    )}
                    <button
                        onClick={onMap}
                        className={`${big} w-full bg-amber-200 hover:bg-amber-100 text-amber-900 font-black rounded-2xl border-b-8 border-amber-400 transition active:translate-y-1 active:border-b-4`}
                    >
                        {t('backToMap', lang)}
                    </button>
                </div>
            </div>
        </div>
    );
};
