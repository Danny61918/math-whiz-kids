import { beforeEach, describe, expect, it } from 'vitest';
import { useGameStore, type UserProfile } from '../store/useGameStore';
import { BLOCK_PRICE } from '../data/blocks';
import { makeBackup, readBackup } from './backup';
import type { Mistake } from './mistakes';
import { advise, lastDays, mistakeCounts, stepRates, weekSummary } from './report';

const today = new Date(2026, 11, 24, 23, 30);
const mistake = (id: number, kind: Mistake['kind'], day = '2026-12-20'): Mistake => ({ id, day, kind, skillId: 'g_add_4', operator: '+', left: 1, right: 2, result: null, answer: 3, given: 4, ms: 10, outcome: 'missed' });
const user = () => useGameStore.getState().users[useGameStore.getState().currentUserId ?? ''];

beforeEach(() => {
    useGameStore.setState({ users: {}, currentUserId: null });
    useGameStore.getState().createUser('A', '🐱', 'grade4', 'zh-TW');
});

describe('report', () => {
    it('sums the last seven days only, across a month change', () => {
        expect(lastDays(3, new Date(2027, 0, 1))).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
        const w = weekSummary({ '2026-12-17': { answered: 9, correct: 9 }, '2026-12-18': { answered: 10, correct: 8 }, '2026-12-24': { answered: 5, correct: 1 } }, today);
        expect([w.activeDays, w.answered, w.correct, w.days.length]).toEqual([2, 15, 9, 7]);
    });
    it('counts mistakes by kind with "other" last', () => {
        const list = [mistake(1, 'other'), mistake(2, 'other'), mistake(3, 'carry'), mistake(4, 'swap', '2026-01-01')];
        expect(mistakeCounts(list, '2026-12-01')).toEqual([{ kind: 'carry', count: 1 }, { kind: 'other', count: 2 }]);
    });
    it('adds the word steps of all levels, weakest first', () => {
        const rates = stepRates({ g_w1: { ask: [true, true, true], unit: Array(5).fill(true) }, g_w2: { ask: [false, false], know: [false] } });
        expect(rates).toEqual([{ step: 'ask', right: 3, total: 5 }, { step: 'unit', right: 5, total: 5 }]);
    });
    it('gives one piece of advice', () => {
        const base: UserProfile = { ...user(), history: { '2026-12-24': { answered: 20, correct: 18 } } };
        expect(advise({ ...base, history: {} }, today).type).toBe('start');
        expect(advise({ ...base, history: { '2026-12-24': { answered: 20, correct: 5 } } }, today).type).toBe('easier');
        expect(advise(base, today).type).toBe('go');
        expect(advise({ ...base, mistakes: [1, 2, 3].map((i) => mistake(i, 'fact')) }, today).type).toBe('tables');
        expect(advise({ ...base, mistakes: [1, 2, 3].map((i) => mistake(i, 'carry')) }, today)).toEqual({ type: 'care', kind: 'carry' });
        expect(advise({ ...base, wordSteps: { g_w1: { expression: [false, false, true, true, true] } } }, today)).toEqual({ type: 'word', step: 'expression' });
    });
});

describe('backup', () => {
    it('gives back exactly what was saved, blocks and island included', () => {
        const s = useGameStore.getState();
        s.addCoins(BLOCK_PRICE.grade4 + 5);
        s.buyBlock('dino');
        s.setWorld([{ id: 1, piece: 'dino', x: 2, y: 0, z: 3, r: 1, c: 2 }]);
        s.recordAnswer('g_add_4', true, 1200);
        s.recordMistake({ ...mistake(1, 'carry') });
        s.recordWordStep('g_w1', 'ask', false);
        s.recordFact('mul:3x4', true, 900, false);
        const { users, currentUserId } = useGameStore.getState();
        expect(readBackup(makeBackup({ users, currentUserId }))).toEqual({ ok: true, state: { users, currentUserId } });
    });
    it('upgrades an old save from its own version and keeps the island of a v6 save', () => {
        const u: Partial<UserProfile> = { ...user(), blocks: { brick1: 1 }, world: [{ id: 1, piece: 'brick1', x: 0, y: 0, z: 0, r: 0, c: 0 }] };
        for (const k of ['wordSteps', 'history', 'theme', 'missions'] as const) delete u[k];
        const r = readBackup(JSON.stringify({ app: 'math-whiz-kids', version: 6, state: { users: { [user().id]: u }, currentUserId: null } }));
        expect(r.ok && r.state.users[user().id]).toMatchObject({ world: u.world, theme: 'meadow', history: {} });
    });
    it('refuses other files, newer versions and damaged users', () => {
        const good = JSON.parse(makeBackup(useGameStore.getState()));
        expect(readBackup(JSON.stringify({ ...good, version: 99 }))).toEqual({ ok: false, reason: 'newer' });
        const id = user().id;
        const broken = [
            '', '[]', '{"a":1}', JSON.stringify({ ...good, app: 'x' }), JSON.stringify({ ...good, state: null }), JSON.stringify({ ...good, state: { users: {} } }),
            ...[{ coins: 'many' }, { mistakes: [1] }, { skills: { a: 1 } }, { mode: 'x' }, { history: null }, { facts: { a: {} } }].map((patch) => JSON.stringify({ ...good, state: { users: { [id]: { ...user(), ...patch } }, currentUserId: id } })),
        ];
        for (const text of broken) expect(readBackup(text), text.slice(0, 80)).toEqual({ ok: false, reason: 'bad' });
    });
});
