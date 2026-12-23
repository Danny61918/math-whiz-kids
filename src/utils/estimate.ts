import type { Question, Rng } from './mathEngine';

export interface Estimate {
    options: number[]; // smallest first
    right: number;
}

/** Every third big-number question starts with "about how much?". */
export const ESTIMATE_EVERY = 3;

/** Rounds to one leading digit: 8,811 -> 9,000. */
export function roughly(n: number): number {
    if (n < 10) return Math.round(n);
    const unit = 10 ** (String(Math.floor(n)).length - 1);
    return Math.round(n / unit) * unit;
}

/** The rounded size may be shown only when it does not give the answer away (one-digit quotients, 700...). */
export const canShowSize = (q: Question): boolean => q.answer >= 10 && roughly(q.answer) !== q.answer;

/** Three clearly different sizes to choose from; one is right. Null when the right size would be the answer itself. */
export function buildEstimate(q: Question, rng: Rng): Estimate | null {
    if (!canShowSize(q)) return null;
    const right = roughly(q.answer);
    const a = q.left ?? 0;
    const b = q.right ?? 0;
    const otherOperation = q.operator === '+' ? Math.abs(a - b) : q.operator === '-' ? a + b : 0;
    const bySize = rng() < 0.5 ? [right * 10, right / 10] : [right / 10, right * 10];
    const wrong: number[] = [];
    for (const raw of [otherOperation, ...bySize, right * 100]) {
        const n = roughly(raw);
        const farEnough = n >= 1 && Math.max(n, right) / Math.min(n, right) >= 1.5;
        if (farEnough && !wrong.includes(n) && wrong.length < 2) wrong.push(n);
    }
    return { right, options: [right, ...wrong].sort((x, y) => x - y) };
}

export type Doubt = 'size' | 'remainder';

/** Something a quick look should catch before the answer counts: a remainder that is too big, or an answer of the wrong size. */
export function findDoubt(q: Question, given: number, givenRemainder = 0): Doubt | null {
    if (q.operator === '÷' && q.right !== null && givenRemainder >= q.right) return 'remainder';
    if (given <= 0) return 'size';
    const ratio = Math.max(given, q.answer) / Math.min(given, q.answer);
    return ratio >= 3 ? 'size' : null;
}
