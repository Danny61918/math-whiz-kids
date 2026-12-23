import type { UserProfile } from '../store/useGameStore';
import type { Mistake, MistakeKind } from './mistakes';
import { dayKey } from './streak';
import type { StepRecent, WordStep } from './wordProblem';

/** The last `n` days as day keys, oldest first, ending today. */
export function lastDays(n: number, today: Date): string[] {
    return Array.from({ length: n }, (_, i) => dayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - (n - 1 - i), 12)));
}

export interface WeekSummary {
    days: { day: string; answered: number; correct: number }[];
    activeDays: number;
    answered: number;
    correct: number;
}

export function weekSummary(history: UserProfile['history'], today: Date): WeekSummary {
    const days = lastDays(7, today).map((day) => ({ day, ...(history[day] ?? { answered: 0, correct: 0 }) }));
    const sum = (key: 'answered' | 'correct') => days.reduce((n, d) => n + d[key], 0);
    return { days, activeDays: days.filter((d) => d.answered > 0).length, answered: sum('answered'), correct: sum('correct') };
}

/** Kinds of mistakes since `fromDay`, most frequent first; "other" always last because it explains nothing. */
export function mistakeCounts(mistakes: Mistake[], fromDay: string): { kind: MistakeKind; count: number }[] {
    const counts = new Map<MistakeKind, number>();
    for (const m of mistakes) if (m.day >= fromDay) counts.set(m.kind, (counts.get(m.kind) ?? 0) + 1);
    return [...counts].map(([kind, count]) => ({ kind, count })).sort((a, b) => Number(a.kind === 'other') - Number(b.kind === 'other') || b.count - a.count);
}

export interface StepRate {
    step: WordStep;
    right: number;
    total: number;
}

/** First-try results per word-problem step over all levels, weakest first. Steps with fewer than 5 answers say too little. */
export function stepRates(wordSteps: Record<string, StepRecent>): StepRate[] {
    const all = new Map<WordStep, boolean[]>();
    for (const level of Object.values(wordSteps)) for (const [step, list] of Object.entries(level) as [WordStep, boolean[]][]) all.set(step, [...(all.get(step) ?? []), ...list]);
    return [...all]
        .map(([step, list]) => ({ step, right: list.filter(Boolean).length, total: list.length }))
        .filter((r) => r.total >= 5)
        .sort((a, b) => a.right / a.total - b.right / b.total);
}

export type Advice = { type: 'start' | 'easier' | 'tables' | 'go' } | { type: 'word'; step: WordStep } | { type: 'care'; kind: MistakeKind };

/** One thing to do next. Plain rules, most helpful first. */
export function advise(user: UserProfile, today: Date): Advice {
    const week = weekSummary(user.history, today);
    if (week.answered === 0) return { type: 'start' };
    if (week.answered >= 10 && week.correct / week.answered < 0.6) return { type: 'easier' };
    if (user.mode === 'kinder') return { type: 'go' };
    const step = stepRates(user.wordSteps)[0];
    if (step && step.right / step.total < 0.7) return { type: 'word', step: step.step };
    const top = mistakeCounts(user.mistakes, lastDays(30, today)[0])[0];
    if (top && top.kind !== 'other' && top.count >= 3) return top.kind === 'fact' ? { type: 'tables' } : { type: 'care', kind: top.kind };
    return { type: 'go' };
}
