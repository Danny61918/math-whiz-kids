import type { Rng } from './mathEngine';

/** "Spot the mistake": somebody else's written calculation with one wrong digit, or none. */
export interface SpotPuzzle {
    operator: '+' | '-' | '×';
    a: number;
    b: number;
    answer: number;
    shown: number;
    /** Column of the wrong digit, 0 = ones; null when the calculation is right. */
    wrongColumn: number | null;
    kind: 'carry' | 'borrow' | null;
}

const randInt = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
const digitAt = (n: number, column: number) => Math.floor(n / 10 ** column) % 10;

/** Amounts that go missing when one carry (or borrow) is forgotten, limited to those that change exactly one digit. */
function slips(operator: SpotPuzzle['operator'], a: number, b: number, answer: number): { column: number; change: number }[] {
    const out: { column: number; change: number }[] = [];
    const columns = String(answer).length;
    let carry = 0;
    for (let i = 0; i + 1 < columns; i++) {
        const column = i + 1;
        if (operator === '-') {
            carry = digitAt(a, i) - digitAt(b, i) - carry < 0 ? 1 : 0;
            if (carry && digitAt(answer, column) < 9) out.push({ column, change: 1 });
            continue;
        }
        carry = Math.floor((operator === '+' ? digitAt(a, i) + digitAt(b, i) + carry : digitAt(a, i) * b + carry) / 10);
        const lowest = column === columns - 1 ? carry + 1 : carry; // the top digit must not become 0
        if (carry && digitAt(answer, column) >= lowest) out.push({ column, change: -carry });
    }
    return out;
}

export function makeSpotPuzzle(rng: Rng, correct: boolean): SpotPuzzle {
    const operator = (['+', '-', '×'] as const)[Math.floor(rng() * 3)];
    for (let i = 0; i < 200; i++) {
        const a = randInt(rng, operator === '×' ? 123 : 1234, operator === '×' ? 987 : 9876);
        const b = operator === '×' ? randInt(rng, 3, 9) : randInt(rng, 345, operator === '-' ? a - 100 : 9876);
        const answer = operator === '+' ? a + b : operator === '-' ? a - b : a * b;
        const options = slips(operator, a, b, answer);
        if (options.length < 1) continue; // boring: nothing to check
        if (correct) return { operator, a, b, answer, shown: answer, wrongColumn: null, kind: null };
        const { column, change } = options[Math.floor(rng() * options.length)];
        return { operator, a, b, answer, shown: answer + change * 10 ** column, wrongColumn: column, kind: operator === '-' ? 'borrow' : 'carry' };
    }
    return { operator: '+', a: 4567, b: 2785, answer: 7352, shown: correct ? 7352 : 7252, wrongColumn: correct ? null : 2, kind: correct ? null : 'carry' };
}

/** Three of ten calculations are right, so "all correct" stays a real answer. */
export function buildSpotSession(count: number, rng: Rng): SpotPuzzle[] {
    const rightOnes = Math.round(count * 0.3);
    const flags = Array.from({ length: count }, (_, i) => i < rightOnes);
    for (let i = flags.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [flags[i], flags[j]] = [flags[j], flags[i]];
    }
    return flags.map((correct) => makeSpotPuzzle(rng, correct));
}
