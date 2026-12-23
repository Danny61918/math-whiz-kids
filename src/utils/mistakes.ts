import type { Question } from './mathEngine';

/** Why an answer was probably wrong. Best guess from the numbers alone; 'other' when nothing matches. */
export type MistakeKind = 'carry' | 'borrow' | 'fact' | 'zero' | 'swap' | 'operator' | 'remainder' | 'align' | 'slip' | 'other';
export const MISTAKE_KINDS: MistakeKind[] = ['carry', 'borrow', 'fact', 'zero', 'swap', 'operator', 'remainder', 'align', 'slip', 'other'];

/** missed = still wrong in the end, fixed = found by the child on the second try, nudged = caught by the check before it counted. */
export type MistakeOutcome = 'missed' | 'fixed' | 'nudged';

export interface Mistake {
    id: number;
    day: string;
    skillId: string;
    operator: Question['operator'];
    left: number | null;
    right: number | null;
    result: number | null;
    answer: number;
    remainder?: number;
    given: number;
    givenRemainder?: number;
    ms: number;
    kind: MistakeKind;
    outcome: MistakeOutcome;
}

export const MISTAKE_LIMIT = 200;

const digitsOf = (n: number): number[] => [...String(n)].reverse().map(Number); // lowest first
const fromDigits = (d: number[]): number => d.reduce((sum, v, i) => sum + v * 10 ** i, 0);

/** Same digits with one neighbouring pair swapped, e.g. 5283 / 5823. */
function neighbourSwaps(n: number): number[] {
    const d = digitsOf(n);
    const out: number[] = [];
    for (let i = 0; i + 1 < d.length; i++) {
        if (d[i] === d[i + 1]) continue;
        const copy = [...d];
        [copy[i], copy[i + 1]] = [copy[i + 1], copy[i]];
        out.push(fromDigits(copy));
    }
    return out;
}

function withoutCarry(a: number, b: number): number[] {
    const x = digitsOf(a);
    const y = digitsOf(b);
    const out: number[] = [];
    let carry = 0;
    let none = 0;
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
        const s = (x[i] ?? 0) + (y[i] ?? 0);
        none += (s % 10) * 10 ** i;
        carry = s + carry >= 10 ? 1 : 0;
        if (carry) out.push(a + b - 10 ** (i + 1));
    }
    return [...out, none];
}

function withoutBorrow(a: number, b: number): number[] {
    const x = digitsOf(a);
    const y = digitsOf(b);
    const out: number[] = [];
    let borrow = 0;
    let bigMinusSmall = 0;
    let noDecrement = 0;
    for (let i = 0; i < x.length; i++) {
        const d = x[i] - (y[i] ?? 0);
        bigMinusSmall += Math.abs(d) * 10 ** i;
        noDecrement += ((d + 10) % 10) * 10 ** i;
        borrow = d - borrow < 0 ? 1 : 0;
        if (borrow) out.push(a - b + 10 ** (i + 1));
    }
    return [...out, bigMinusSmall, noDecrement];
}

/** Wrong products from dropping one carry, or all of them, while multiplying by each digit of b. */
function productWithoutCarry(a: number, b: number): number[] {
    const out: number[] = [];
    let allDropped = 0;
    digitsOf(b).forEach((m, j) => {
        let carry = 0;
        let bare = 0;
        const digits = digitsOf(a);
        digits.forEach((d, i) => {
            const v = d * m + carry;
            bare += (i === digits.length - 1 ? d * m : (d * m) % 10) * 10 ** i;
            carry = Math.floor(v / 10);
            if (carry && i < digits.length - 1) out.push(a * b - carry * 10 ** (i + 1 + j));
        });
        out.push(a * b - (a * m - bare) * 10 ** j);
        allDropped += bare * 10 ** j;
    });
    return [...out, allDropped];
}

/** One digit product read from the wrong row of the times table (one step too far or too short). */
function wrongTableRow(a: number, b: number): number[] {
    const out: number[] = [];
    digitsOf(a).forEach((x, i) =>
        digitsOf(b).forEach((y, j) => {
            const unit = 10 ** (i + j);
            out.push(a * b + x * unit, a * b - x * unit, a * b + y * unit, a * b - y * unit);
        }),
    );
    return out;
}

const compute = (op: Question['operator'], a: number, b: number): number => (op === '+' ? a + b : op === '-' ? a - b : op === '×' ? a * b : Math.floor(a / b));

const noZeros = (n: number) => String(n).replaceAll('0', '');

function differentDigits(a: number, b: number): number {
    const x = String(a);
    const y = String(b);
    return x.length === y.length ? [...x].filter((ch, i) => ch !== y[i]).length : Infinity;
}

/** Best guess for a wrong answer. Call it only when the answer is wrong. */
export function classifyMistake(q: Question, given: number, givenRemainder = 0): MistakeKind {
    const { operator: op, answer } = q;
    const known = [q.left, q.right, q.result].filter((v): v is number => v !== null);
    const [a, b] = known;
    if (op === '÷' && q.remainder !== undefined && (given === answer || givenRemainder >= b)) return 'remainder';

    const others = [a + b, Math.abs(a - b), a * b].filter((v) => v !== answer);
    if (others.includes(given)) return 'operator';
    if (q.factKey !== undefined) return op === '×' || op === '÷' ? 'fact' : Math.abs(given - answer) <= 2 ? 'slip' : 'other';

    if (given > 0 && noZeros(given) === noZeros(answer)) return 'zero';
    if (neighbourSwaps(answer).includes(given)) return 'swap';
    if (op === '+' && withoutCarry(a, b).includes(given)) return 'carry';
    if (op === '-' && withoutBorrow(a, b).includes(given)) return 'borrow';
    if (op === '×') {
        if (productWithoutCarry(a, b).includes(given)) return 'carry';
        if (b >= 10 && digitsOf(b).reduce((sum, d) => sum + a * d, 0) === given) return 'align';
        if (wrongTableRow(a, b).includes(given)) return 'fact';
    }
    // The child worked with a number that was copied the wrong way round.
    if (neighbourSwaps(a).some((n) => compute(op, n, b) === given) || neighbourSwaps(b).some((n) => n > 0 && compute(op, a, n) === given)) return 'swap';
    return differentDigits(given, answer) === 1 ? 'slip' : 'other';
}

/** The most frequent known kind among the latest mistakes, or null when nothing stands out (fewer than two). */
export function commonMistake(mistakes: Pick<Mistake, 'kind'>[], last = 30): MistakeKind | null {
    const counts = new Map<MistakeKind, number>();
    for (const m of mistakes.slice(-last)) if (m.kind !== 'other') counts.set(m.kind, (counts.get(m.kind) ?? 0) + 1);
    const top = [...counts].sort((x, y) => y[1] - x[1])[0];
    return top && top[1] >= 2 ? top[0] : null;
}
