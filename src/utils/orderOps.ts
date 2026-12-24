import type { Rng } from './mathEngine';

/** Arithmetic with several operations, worked out one step at a time. */
export type Op = '+' | '−' | '×' | '÷';
export type Token = number | Op | '(' | ')';

const isOp = (t: Token | undefined): t is Op => t === '+' || t === '−' || t === '×' || t === '÷';
const rank = (op: Op) => (op === '×' || op === '÷' ? 2 : 1);

/** Positions of the operators that may be worked out now: brackets first, × ÷ before + −, equal ones from the left. */
export function readyOps(tokens: Token[]): number[] {
    const out: number[] = [];
    const inBrackets = tokens.includes('(');
    let depth = 0;
    tokens.forEach((t, i) => {
        if (t === '(') depth++;
        else if (t === ')') depth--;
        else if (isOp(t) && typeof tokens[i - 1] === 'number' && typeof tokens[i + 1] === 'number') {
            if (inBrackets && depth === 0) return;
            const before = tokens[i - 2];
            const after = tokens[i + 2];
            if (isOp(before) && rank(before) >= rank(t)) return;
            if (isOp(after) && rank(after) > rank(t)) return;
            out.push(i);
        }
    });
    return out;
}

export function apply(op: Op, a: number, b: number): number {
    return op === '+' ? a + b : op === '−' ? a - b : op === '×' ? a * b : a / b;
}

/** Replaces the operation at `i` by its result and drops brackets that hold a single number. */
export function collapse(tokens: Token[], i: number): Token[] {
    const value = apply(tokens[i] as Op, tokens[i - 1] as number, tokens[i + 1] as number);
    const next: Token[] = [...tokens.slice(0, i - 1), value, ...tokens.slice(i + 2)];
    const at = i - 1;
    return next[at - 1] === '(' && next[at + 1] === ')' ? [...next.slice(0, at - 1), value, ...next.slice(at + 2)] : next;
}

const int = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));

type Make = (r: Rng) => Token[];

/** a × b, or the same turned into a division with a whole result. */
const FORMS: Record<string, Make[]> = {
    // Only + − or only × ÷, so the one rule is: from left to right.
    g_o5: [
        (r) => { const b = int(r, 15, 60); return [b + int(r, 10, 50), '−', b, '+', int(r, 11, 49)]; },
        (r) => { const b = int(r, 12, 40); const c = int(r, 12, 40); return [b + c + int(r, 15, 90), '−', b, '−', c]; },
        (r) => { const a = int(r, 20, 80); const b = int(r, 20, 80); return [a, '+', b, '−', int(r, 11, a + b - 10)]; },
        (r) => { const b = int(r, 3, 9); return [b * int(r, 4, 15), '÷', b, '×', int(r, 2, 9)]; },
        (r) => { const b = int(r, 2, 6); const c = int(r, 2, 6); return [b * c * int(r, 3, 12), '÷', b, '÷', c]; },
        (r) => { const c = int(r, 2, 6); return [c * int(r, 2, 8), '×', int(r, 3, 9), '÷', c]; },
    ],
    g_o1: [
        (r) => [int(r, 12, 80), '+', int(r, 6, 24), '×', int(r, 3, 9)],
        (r) => { const b = int(r, 6, 18); const c = int(r, 3, 8); return [b * c + int(r, 15, 90), '−', b, '×', c]; },
        (r) => [int(r, 6, 24), '×', int(r, 3, 9), '+', int(r, 12, 80)],
        (r) => { const c = int(r, 3, 9); return [int(r, 20, 90), '+', c * int(r, 4, 15), '÷', c]; },
        (r) => { const c = int(r, 3, 9); const q = int(r, 4, 15); return [q + int(r, 12, 60), '−', c * q, '÷', c]; },
        (r) => { const b = int(r, 15, 60); const a = b + int(r, 10, 50); return [a, '−', b, '+', int(r, 11, 49)]; },
    ],
    g_o2: [
        (r) => [int(r, 4, 9), '×', '(', int(r, 6, 20), '+', int(r, 5, 20), ')'],
        (r) => { const c = int(r, 7, 25); return ['(', c + int(r, 5, 25), '−', c, ')', '×', int(r, 3, 9)]; },
        (r) => { const c = int(r, 3, 9); const total = c * int(r, 6, 20); const a = int(r, 5, total - 5); return ['(', a, '+', total - a, ')', '÷', c]; },
        (r) => { const b = int(r, 12, 40); const c = int(r, 12, 40); return [b + c + int(r, 15, 90), '−', '(', b, '+', c, ')']; },
        (r) => { const c = int(r, 8, 30); const d = int(r, 3, 7); return [(c + d - c) * int(r, 6, 15), '÷', '(', c + d, '−', c, ')']; },
        (r) => { const c = int(r, 9, 30); const b = c + int(r, 8, 40); return [b - c + int(r, 20, 90), '−', '(', b, '−', c, ')']; },
    ],
    g_o3: [
        (r) => [int(r, 6, 20), '×', int(r, 3, 9), '+', int(r, 6, 20), '×', int(r, 3, 9)],
        (r) => { const c = int(r, 6, 15); const d = int(r, 3, 6); return [c * d + int(r, 20, 60), '−', c, '×', d, '+', int(r, 11, 60)]; },
        (r) => { const a = int(r, 6, 20); const b = int(r, 5, 20); const c = int(r, 3, 7); return ['(', a, '+', b, ')', '×', c, '−', int(r, 12, (a + b) * c - 5)]; },
        (r) => { const d = int(r, 3, 8); const total = d * int(r, 5, 12); const b = int(r, 4, total - 4); return [int(r, 20, 90), '+', '(', b, '+', total - b, ')', '÷', d]; },
        (r) => { const b = int(r, 6, 20); const c = int(r, 5, 15); const a = int(r, 4, 8); return [a, '×', '(', b, '+', c, ')', '−', int(r, 10, a * (b + c) - 10)]; },
        (r) => { const b = int(r, 3, 8); const d = int(r, 3, 8); return [b * int(r, 8, 20), '÷', b, '+', d * int(r, 5, 15), '÷', d]; },
    ],
};

export const ORDER_COUNT = 6;

/** One of each form, in random order. */
export function buildOrderSession(skillId: string, rng: Rng): Token[][] {
    const forms = [...FORMS[skillId]];
    for (let i = forms.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [forms[i], forms[j]] = [forms[j], forms[i]];
    }
    return forms.slice(0, ORDER_COUNT).map((make) => make(rng));
}

export type OrderReason = 'brackets' | 'times' | 'left';

/** Why the tapped operator has to wait. */
export function whyNot(tokens: Token[], i: number): OrderReason {
    const depth = tokens.slice(0, i).filter((t) => t === '(').length - tokens.slice(0, i).filter((t) => t === ')').length;
    if (tokens.includes('(') && depth === 0) return 'brackets';
    const op = tokens[i];
    return isOp(op) && rank(op) === 1 && readyOps(tokens).some((k) => rank(tokens[k] as Op) === 2) ? 'times' : 'left';
}
