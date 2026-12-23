import { describe, expect, it } from 'vitest';
import { boxCount, buildUnitSession, checkBoxes, unitCount, type UnitPart } from './units';

const SKILLS = ['g_o4', 'g_u1', 'g_u2', 'g_u3', 'g_u4', 'g_dc1', 'g_dc2', 'g_dc3', 'g_dc4', 'g_f1', 'g_f2', 'g_f3', 'g_f4'];
function seeded(seed: number) {
    let s = seed;
    return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** Independent check: every quantity becomes a plain number in its smallest unit. */
const BASE: Record<string, number> = { 公里: 1e6, 公尺: 1e3, 公分: 10, 毫米: 1, km: 1e6, m: 1e3, cm: 10, mm: 1, 公斤: 1e3, 公克: 1, kg: 1e3, g: 1, 公升: 1e3, 毫升: 1, L: 1e3, mL: 1, 日: 86400, 小時: 3600, 分鐘: 60, 秒: 1, days: 86400, h: 3600, min: 60, s: 1 };
function side(text: string): number {
    let code = text.replace(/\{(?:(\S+) )?(\S+?)\/(\S+?)\}/g, (_, w, n, d) => `(${w ?? 0}+${n}/${d})`);
    code = code.replace(/(\d+(?:\.\d+)?) ([^\d\s+−×÷()=]+)(?: (\d+) ([^\d\s+−×÷()=]+))?/g, (_, a, u, b, v) => {
        expect(BASE[u], u).toBeDefined();
        return `(${a}*${BASE[u]}${b ? `+${b}*${BASE[v]}` : ''})`;
    });
    code = code.replaceAll('−', '-').replaceAll('×', '*').replaceAll('÷', '/');
    expect(code).toMatch(/^[\d.+\-*/() ]+$/);
    return Number(new Function(`return ${code}`)());
}
const fill = (p: UnitPart) => p.line.replace(/\[(\d)\]/g, (_, i) => String(p.answers?.[Number(i)]));
const both = (text: string) => text.split(' = ').map(side);
const allParts = (id: string, seeds = 60) => {
    const out: UnitPart[] = [];
    for (let seed = 1; seed <= seeds; seed++) for (const lang of ['zh-TW', 'en'] as const) out.push(...buildUnitSession(id, lang, seeded(seed * 7919)).flatMap((q) => q.parts));
    return out;
};

describe.each(SKILLS)('%s', (id) => {
    const parts = allParts(id);
    it('fills a session without repeats', () => {
        for (let seed = 1; seed < 40; seed++) expect(buildUnitSession(id, 'zh-TW', seeded(seed))).toHaveLength(unitCount(id));
    });
    it('is complete: one right choice or one answer per box, no broken text', () => {
        for (const p of parts) {
            if (p.options) {
                expect(p.options.filter((o) => o === p.right)).toHaveLength(1);
                expect(new Set(p.options).size, p.options.join()).toBe(p.options.length);
            } else {
                expect(p.answers, p.line).toHaveLength(boxCount(p.line));
                expect(p.answers?.every((a) => Number.isFinite(a) && a >= 0), p.line).toBe(true);
                expect(checkBoxes(p, (p.answers ?? []).map(String)), p.line).toBe(true);
                // One box wrong at a time (all at once can be an equal fraction again: 15/3 = 1 16/4).
                p.answers?.forEach((_, k) => expect(checkBoxes(p, (p.answers ?? []).map((a, i) => String(i === k ? a + 1 : a))), p.line).toBe(false));
            }
            expect([p.ask, p.line, p.hint, p.explain, ...(p.options ?? [])].join('|')).not.toMatch(/undefined|NaN|\d\.\d{3,}/);
        }
    });
    it('every equation is true when it is worked out independently', () => {
        let checked = 0;
        for (const p of parts) {
            const text = fill(p);
            if (p.answers && text.includes(' = ') && !/個|ones/.test(text)) {
                const [a, b] = both(text);
                expect(Math.abs(a - b), text).toBeLessThan(1e-6);
                checked++;
            }
            if (p.right && text.includes('◯')) {
                const [a, b] = text.split(' ◯ ').map(side);
                expect(p.right, text).toBe(Math.abs(a - b) < 1e-9 ? '＝' : a > b ? '＞' : '＜');
                checked++;
            }
            if (id === 'g_o4' && p.options) {
                for (const o of p.options) expect(Math.abs(side(o) - side(p.line)) < 1e-9, `${p.line} / ${o}`).toBe(o === p.right);
                checked++;
            }
            if (id === 'g_f4' && p.options) {
                const goal = side(/\{\S+\}/.exec(p.ask)?.[0] ?? '');
                for (const o of p.options) expect(Math.abs(side(o) - goal) < 1e-9, `${p.ask} / ${o}`).toBe(o === p.right);
            }
            if (id === 'g_dc2' && p.line === '') expect(Number(p.right)).toBe(Math.max(...(p.options ?? []).map(Number)));
        }
        if (id !== 'g_dc1') expect(checked).toBeGreaterThan(100);
    });
});

describe('checkBoxes', () => {
    const part = (extra: Partial<UnitPart>): UnitPart => ({ ask: '', line: '', hint: '', explain: '', ...extra });
    it('accepts every equal fraction when the form is free', () => {
        const p = part({ answers: [0, 10, 8], anyForm: true });
        for (const typed of [['', '10', '8'], ['1', '2', '8'], ['1', '1', '4'], ['0', '5', '4']]) expect(checkBoxes(p, typed)).toBe(true);
        for (const typed of [['1', '10', '8'], ['', '10', '0'], ['', '', '']]) expect(checkBoxes(p, typed)).toBe(false);
    });
    it('accepts a whole number alone', () => {
        const p = part({ answers: [0, 8, 4], anyForm: true });
        expect(checkBoxes(p, ['2', '', ''])).toBe(true);
        expect(checkBoxes(p, ['2', '', '4'])).toBe(false);
        expect(checkBoxes(p, ['3', '', ''])).toBe(false);
    });
    it('compares decimals by value', () => {
        expect(checkBoxes(part({ answers: [0.3] }), ['0.30'])).toBe(true);
        expect(checkBoxes(part({ answers: [0.3] }), ['.3'])).toBe(true);
        expect(checkBoxes(part({ answers: [0.3] }), ['3'])).toBe(false);
        expect(checkBoxes(part({ answers: [0] }), [''])).toBe(false);
    });
});
