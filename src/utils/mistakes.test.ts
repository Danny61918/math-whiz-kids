import { describe, expect, it } from 'vitest';
import { classifyMistake, commonMistake, type MistakeKind } from './mistakes';
import { generateSession, type Question } from './mathEngine';
import { buildEstimate, canShowSize, findDoubt, roughly } from './estimate';
import { buildSpotSession } from './spot';

function q(left: number, operator: Question['operator'], right: number, extra: Partial<Question> = {}): Question {
    const answer = operator === '+' ? left + right : operator === '-' ? left - right : operator === '×' ? left * right : Math.floor(left / right);
    return { skillId: 'x', key: 'x', left, right, result: null, operator, answer, ...(operator === '÷' ? { remainder: left % right } : {}), ...extra };
}
/** Small deterministic generator. */
function seeded(seed: number) {
    let s = seed;
    return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

describe('classifyMistake', () => {
    const cases: [string, Question, number, number, MistakeKind][] = [
        ['one carry forgotten', q(4567, '+', 2785), 7252, 0, 'carry'],
        ['all carries forgotten', q(4567, '+', 2785), 6242, 0, 'carry'],
        ['one borrow forgotten', q(5234, '-', 1876), 3458, 0, 'borrow'],
        ['small from large in every column', q(5234, '-', 1876), 4642, 0, 'borrow'],
        ['carry forgotten in a product', q(47, '×', 6), 242, 0, 'carry'],
        ['second row not shifted', q(364, '×', 27), 364 * 9, 0, 'align'],
        ['wrong times-table row', q(47, '×', 6), 288, 0, 'fact'],
        ['missing zero', q(6000, '+', 2050), 805, 0, 'zero'],
        ['extra zero', q(125, '×', 4), 5000, 0, 'zero'],
        ['answer digits swapped', q(4000, '+', 1283), 5238, 0, 'swap'],
        ['operand copied the wrong way round', q(4312, '+', 2111), 3412 + 2111, 0, 'swap'],
        ['added instead of subtracted', q(5234, '-', 1876), 7110, 0, 'operator'],
        ['remainder too big', q(47, '÷', 5), 8, 7, 'remainder'],
        ['remainder forgotten', q(47, '÷', 5), 9, 0, 'remainder'],
        ['one digit off', q(4111, '+', 2222), 6373, 0, 'slip'],
        ['nothing fits', q(4111, '+', 2222), 1999, 0, 'other'],
        ['times table', q(7, '×', 8, { factKey: '7x8' }), 54, 0, 'fact'],
        ['times table read as plus', q(7, '×', 8, { factKey: '7x8' }), 15, 0, 'operator'],
        ['kinder off by one', q(3, '+', 4, { factKey: '3+4' }), 8, 0, 'slip'],
    ];
    it.each(cases)('%s', (_name, question, given, rem, kind) => expect(classifyMistake(question, given, rem)).toBe(kind));

    it('handles the missing-number form', () => {
        const missing: Question = { skillId: 'x', key: 'x', left: 6, right: null, result: 42, operator: '×', answer: 7, factKey: '6x7' };
        expect(classifyMistake(missing, 8)).toBe('fact');
        expect(classifyMistake(missing, 36)).toBe('operator');
    });
});

describe('commonMistake', () => {
    it('needs two of a kind and ignores "other"', () => {
        const of = (...kinds: MistakeKind[]) => commonMistake(kinds.map((kind) => ({ kind })));
        expect(of('carry')).toBeNull();
        expect(of('other', 'other', 'other')).toBeNull();
        expect(of('carry', 'swap', 'carry')).toBe('carry');
    });
});

describe('estimates', () => {
    const everyMain = ['g_add_4', 'g_sub_4', 'g_add_6', 'g_sub_6', 'g_mul_21', 'g_mul_32', 'g_mul_42', 'g_div_21', 'g_div_32', 'g_div_41'];
    it('rounds to the leading digit', () => expect([8811, 102492, 9, 96].map(roughly)).toEqual([9000, 100000, 9, 100]));
    it('offers three clearly different sizes and never shows the exact answer', () => {
        const rng = seeded(7);
        for (const id of everyMain) {
            for (const question of generateSession(id, 60, rng)) {
                const e = buildEstimate(question, rng);
                expect(e === null).toBe(!canShowSize(question));
                if (!e) continue;
                expect(e.options, question.key).not.toContain(question.answer);
                expect(new Set(e.options).size, question.key).toBe(3);
                expect(e.options).toContain(e.right);
                expect(e.options.every((o) => Number.isInteger(o) && o >= 1)).toBe(true);
            }
        }
    });
    it('never doubts a right answer; doubts wrong sizes and big remainders', () => {
        const rng = seeded(3);
        for (const id of everyMain) for (const x of generateSession(id, 40, rng)) expect(findDoubt(x, x.answer, x.remainder)).toBeNull();
        expect(findDoubt(q(364, '×', 27), 98280)).toBe('size');
        expect(findDoubt(q(47, '÷', 5), 8, 7)).toBe('remainder');
        expect(findDoubt(q(4567, '+', 2785), 7252)).toBeNull();
        expect(findDoubt(q(4567, '+', 2785), 0)).toBe('size');
    });
});

describe('spot the mistake', () => {
    it('shows exactly one wrong digit in the marked column, or none; 3 of 10 are right', () => {
        for (let seed = 1; seed <= 200; seed++) {
            const session = buildSpotSession(10, seeded(seed * 97));
            expect(session.filter((p) => p.wrongColumn === null)).toHaveLength(3);
            for (const p of session) {
                expect(p.answer).toBe(p.operator === '+' ? p.a + p.b : p.operator === '-' ? p.a - p.b : p.a * p.b);
                const right = String(p.answer);
                const shown = String(p.shown);
                expect(shown.length).toBe(right.length);
                const wrong = [...right].map((_, i) => right.length - 1 - i).filter((col) => right.at(-1 - col) !== shown.at(-1 - col));
                expect(wrong, JSON.stringify(p)).toEqual(p.wrongColumn === null ? [] : [p.wrongColumn]);
            }
        }
    });
});
