import { describe, expect, it } from 'vitest';
import { ORDER_COUNT, apply, buildOrderSession, collapse, readyOps, whyNot, type Op, type Token } from './orderOps';

function seeded(seed: number) {
    let s = seed;
    return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** Independent reference: JavaScript's own operator precedence. */
const reference = (tokens: Token[]) => Number(new Function(`return ${tokens.map((t) => (t === '×' ? '*' : t === '÷' ? '/' : t === '−' ? '-' : t)).join(' ')}`)());

/** Follows every allowed order and collects all results. */
function results(tokens: Token[], steps: number[] = []): Set<number> {
    if (tokens.length === 1) return new Set([tokens[0] as number]);
    const ready = readyOps(tokens);
    expect(ready.length, tokens.join(' ')).toBeGreaterThan(0);
    const out = new Set<number>();
    for (const i of ready) {
        const v = apply(tokens[i] as Op, tokens[i - 1] as number, tokens[i + 1] as number);
        expect(Number.isInteger(v) && v > 0, `${tokens.join(' ')} -> ${v}`).toBe(true);
        for (const r of results(collapse(tokens, i), [...steps, v])) out.add(r);
    }
    return out;
}

describe('order of operations', () => {
    it('knows what comes first', () => {
        expect(readyOps([2, '+', 3, '×', 4])).toEqual([3]);
        expect(readyOps([9, '−', 3, '+', 4])).toEqual([1]);
        expect(readyOps([2, '×', 3, '+', 4, '×', 5])).toEqual([1, 5]);
        expect(readyOps([2, '×', '(', 3, '+', 4, ')'])).toEqual([4]);
        expect(readyOps([20, '÷', 5, '×', 2])).toEqual([1]);
    });
    it('explains the wait', () => {
        expect(whyNot([2, '×', '(', 3, '+', 4, ')'], 1)).toBe('brackets');
        expect(whyNot([2, '+', 3, '×', 4], 1)).toBe('times');
        expect(whyNot([9, '−', 3, '+', 4], 3)).toBe('left');
    });
    it.each(['g_o5', 'g_o1', 'g_o2', 'g_o3'])('%s: every allowed order gives whole positive steps and the right result', (id) => {
        for (let seed = 1; seed <= 200; seed++) {
            expect(buildOrderSession(id, seeded(seed))).toHaveLength(ORDER_COUNT);
            for (const tokens of buildOrderSession(id, seeded(seed))) expect([...results(tokens)], tokens.join(' ')).toEqual([reference(tokens)]);
        }
    });
});
