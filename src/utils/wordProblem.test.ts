import { describe, expect, it } from 'vitest';
import { wordTemplates } from '../data/wordTemplates';
import { WORD_COUNT, WRONG_PICTURES, buildWordProblem, buildWordSession, isFaded, stepsFor } from './wordProblem';

function seeded(seed: number) {
    let s = seed;
    return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** Small evaluator for + − × ÷ and brackets, so the texts of the expressions are really checked. */
function evaluate(text: string): number {
    const tokens = text.match(/\d+|[+−×÷()]/g) ?? [];
    let i = 0;
    const atom = (): number => {
        if (tokens[i] === '(') { i++; const v = sum(); i++; return v; }
        return Number(tokens[i++]);
    };
    const product = (): number => {
        let v = atom();
        while (tokens[i] === '×' || tokens[i] === '÷') v = tokens[i++] === '×' ? v * atom() : v / atom();
        return v;
    };
    const sum = (): number => {
        let v = product();
        while (tokens[i] === '+' || tokens[i] === '−') v = tokens[i++] === '+' ? v + product() : v - product();
        return v;
    };
    return sum();
}

describe('word templates', () => {
    it.each(wordTemplates.map((t) => [t.id, t] as const))('%s: right expression = answer, wrong ones differ, texts are complete', (_id, template) => {
        const rng = seeded(41);
        for (let i = 0; i < 150; i++) {
            for (const lang of ['zh-TW', 'en'] as const) {
                const p = buildWordProblem(template, lang, rng);
                expect(Number.isInteger(p.answer) && p.answer > 0, `${p.answer}`).toBe(true);
                expect(new Set(p.expression.options).size).toBe(p.expression.options.length);
                for (const e of p.expression.options) {
                    if (e === p.expression.right) expect(evaluate(e.replaceAll(',', ''))).toBe(p.answer);
                    else expect(evaluate(e.replaceAll(',', '')), e).not.toBe(p.answer);
                }
                for (const c of [p.ask, p.unit, ...(p.first ? [p.first] : [])]) {
                    expect(c.options).toContain(c.right);
                    expect(new Set(c.options).size).toBe(3);
                }
                const story = p.parts.map((x) => ('text' in x ? x.text : x.number)).join('');
                expect(story + p.say + p.ask.options + p.unit.options).not.toMatch(/[{}]|undefined|NaN/);
                expect(p.parts.filter((x) => 'number' in x)).toHaveLength(p.numbers.length);
            }
        }
    });
    it('one-step problems have a picture, two-step problems a first step', () => {
        for (const t of wordTemplates) {
            expect(Boolean(t.picture)).toBe(t.level <= 2);
            expect(Boolean(t.zh.first && t.en.first)).toBe(t.level >= 3);
            expect(t.useful.length < t.make(seeded(5)).length || t.level !== 2).toBe(true);
        }
    });
    it('a wrong picture never means the same operation as the right one', () => {
        const op = { join: '+', more: '+', part: '-', compare: '-', less: '-', times: '×', share: '÷' };
        for (const [right, wrong] of Object.entries(WRONG_PICTURES)) for (const w of wrong) expect(op[w]).not.toBe(op[right as keyof typeof op]);
    });
});

describe('word sessions', () => {
    it('has five different stories in every skill', () => {
        for (const id of ['g_w1', 'g_w2', 'g_w3', 'g_w4']) {
            for (let seed = 1; seed < 30; seed++) {
                const s = buildWordSession(id, 'zh-TW', seeded(seed));
                expect(new Set(s.map((p) => p.template)).size).toBe(WORD_COUNT);
            }
        }
    });
    it('drops a thinking step after 7 of 8 right, never on the first problem, never the calculation', () => {
        const good = Array(8).fill(true);
        const recent = { ask: good, picture: [false, ...good.slice(1)], compute: good, expression: good, unit: good };
        expect(isFaded('ask', { ask: good.slice(1) })).toBe(false);
        const p = buildWordProblem(wordTemplates[0], 'en', seeded(9));
        expect(stepsFor(p, 1, 0, recent)).toEqual(['ask', 'picture', 'expression', 'compute', 'unit']);
        expect(stepsFor(p, 1, 1, recent)).toEqual(['expression', 'compute', 'unit']);
    });
});
