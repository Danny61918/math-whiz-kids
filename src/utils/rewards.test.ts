import { describe, expect, it } from 'vitest';
import { BLOCK_PRICE } from '../data/blocks';
import { SPOT_SKILL, skills, specialSkills, specialTableSkills, tableSkills, unitSkills, wordSkills, isOrderSkill, isUnitSkill, type Skill } from '../data/skills';
import { FACT_MASTERY_BONUS, questionCoins, sessionBonus, steadyBonus } from './rewards';
import { ORDER_COUNT } from './orderOps';
import { QUESTION_COUNT } from './session';
import { unitCount } from './units';
import { WORD_COUNT } from './wordProblem';

const skill = (multiplier: number): Skill => ({ id: 'x', mode: 'grade4', nameKey: 'skill_g_add_4', order: 1, multiplier });
const kinder = (multiplier: number): Skill => ({ id: 'k', mode: 'kinder', nameKey: 'skill_k_add_5', order: 1, multiplier });

describe('questionCoins', () => {
    it('is fixed at 10 x multiplier for every mode (speed never pays)', () => {
        for (const make of [skill, kinder]) {
            expect(questionCoins(make(1))).toBe(10);
            expect(questionCoins(make(1.1))).toBe(11);
            expect(questionCoins(make(1.25))).toBe(13);
            expect(questionCoins(make(1.8))).toBe(18);
        }
    });
    it('is 5 x multiplier when the Help button was used', () => {
        expect(questionCoins(kinder(1), true)).toBe(5);
        expect(questionCoins(kinder(1.3), true)).toBe(7);
    });
    it('exposes the box-5 bonus', () => {
        expect(FACT_MASTERY_BONUS).toBe(20);
    });
});

describe('one practice buys about one block', () => {
    const everySkill = [SPOT_SKILL, ...skills, ...specialSkills, ...tableSkills, ...specialTableSkills];
    it('an ordinary session (kinder 6/8, grade4 8/10) affords one piece in every skill', () => {
        for (const s of everySkill) {
            const right = s.mode === 'kinder' ? 6 : 8;
            expect(questionCoins(s) * right, s.id).toBeGreaterThanOrEqual(BLOCK_PRICE[s.mode]);
        }
    });
    it('a perfect session never affords more than two pieces', () => {
        for (const s of everySkill) {
            const n = QUESTION_COUNT[s.mode];
            const steady = s.mode === 'grade4' ? Array.from({ length: n }, (_, i) => steadyBonus(i + 1)).reduce((x, y) => x + y) : 0;
            expect(Math.floor((sessionBonus(questionCoins(s) * n, n, n) + steady) / BLOCK_PRICE[s.mode]), s.id).toBeLessThanOrEqual(2);
        }
    });
});

describe('practices with their own number of questions', () => {
    const count = (id: string) => (isOrderSkill(id) ? ORDER_COUNT : isUnitSkill(id) ? unitCount(id) : WORD_COUNT);
    it.each([...wordSkills, ...unitSkills].map((s) => [s.id, s] as const))('%s: an ordinary session buys one piece, a perfect one at most two', (id, s) => {
        const n = count(id);
        const ordinary = questionCoins(s) * Math.floor(n * 0.85) + questionCoins(s, true) * (n - Math.floor(n * 0.85));
        expect(ordinary).toBeGreaterThanOrEqual(BLOCK_PRICE.grade4);
        expect(Math.floor(sessionBonus(questionCoins(s) * n, n, n) / BLOCK_PRICE.grade4)).toBeLessThanOrEqual(2);
    });
});

describe('sessionBonus', () => {
    it('adds 20% when all correct', () => {
        expect(sessionBonus(100, 5, 5)).toBe(120);
        expect(sessionBonus(55, 10, 10)).toBe(66);
    });
    it('no bonus otherwise', () => {
        expect(sessionBonus(100, 4, 5)).toBe(100);
        expect(sessionBonus(0, 0, 5)).toBe(0);
    });
});
