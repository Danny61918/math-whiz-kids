import { beforeEach, describe, expect, it } from 'vitest';
import { BLOCK_PRICE, STARTER_BLOCKS } from '../data/blocks';
import { migrateSave, migrateV4ToV5, migrateV5ToV6, migrateV6ToV7 } from './migration';
import { useGameStore } from './useGameStore';

const store = () => useGameStore.getState();
const me = () => store().users[store().currentUserId!];

beforeEach(() => {
    useGameStore.setState({ users: {}, currentUserId: null });
    store().createUser('Amy', '🦊', 'kinder', 'en');
});

describe('buyBlock', () => {
    it('spends the price and adds one piece', () => {
        store().addCoins(BLOCK_PRICE.kinder + 5);
        expect(store().buyBlock('car')).toBe(true);
        expect(me().coins).toBe(5);
        expect(me().blocks).toEqual({ ...STARTER_BLOCKS, car: 1 });
        expect(store().buyBlock('car')).toBe(false);
        expect(me().blocks.car).toBe(1);
    });
    it('rejects unknown pieces', () => {
        store().addCoins(1000);
        expect(store().buyBlock('nope')).toBe(false);
        expect(me().coins).toBe(1000);
    });
});

describe('setWorld', () => {
    it('stores owned blocks only, per user, and never changes ownership', () => {
        const tree = { id: 1, piece: 'tree', x: 2, y: 0, z: 2, r: 0 as const, c: 0 };
        store().setWorld([tree, { ...tree, id: 2, x: 10 }]);
        expect(me().world).toEqual([tree]);
        const amy = store().currentUserId!;
        store().createUser('Ben', '🐼', 'grade4', 'zh-TW');
        expect(me().world).toEqual([]);
        store().switchUser(amy);
        store().setWorld([]);
        expect(me().blocks).toEqual(STARTER_BLOCKS);
    });
});

describe('migrateV4ToV5', () => {
    it('keeps all v4 progress and adds the starter blocks', () => {
        const v4 = {
            users: {
                a: {
                    id: 'a', name: 'Amy', avatar: '🦊', mode: 'grade4', language: 'zh-TW', coins: 345, skills: {}, stars: { g_x25: 3 },
                    cards: { dino_tyrannosaurus: 2 }, tickets: 1, pity: 4, streak: { count: 2, best: 5, lastDay: '2026-05-09' }, dailyBonusDay: '2026-05-09', totalSessions: 9,
                    facts: { '3x4': { box: 5, attempts: 6, correct: 6, lastSeenDay: '2026-05-09', lastUpDay: '2026-05-09', bestMs: 900, paid5: true } },
                    chartClaims: ['mul25'], blitzBest: 12, blitzBestDay: '2026-05-08',
                },
            },
            currentUserId: 'a',
        };
        const out = migrateV4ToV5(v4, '2026-05-10');
        expect(out).toEqual({ ...v4, users: { a: { ...v4.users.a, blocks: STARTER_BLOCKS, world: [] } } });
    });
    it('never throws on garbage', () => {
        for (const bad of [null, 1, 'x', [], { users: 3 }]) expect(migrateV4ToV5(bad)).toEqual({ users: {}, currentUserId: null });
    });
});

describe('mistake log (v6)', () => {
    const wrong = { skillId: 'g_add_4', operator: '+' as const, left: 1, right: 2, result: null, answer: 3, given: 4, ms: 900, kind: 'slip' as const, outcome: 'missed' as const };
    it('logs per user, settles an entry and keeps only the latest 200', () => {
        const id = store().recordMistake(wrong)!;
        store().settleMistake(id, 'fixed');
        expect(me().mistakes).toMatchObject([{ id, given: 4, outcome: 'fixed' }]);
        for (let i = 0; i < 205; i++) store().recordMistake(wrong);
        expect(me().mistakes).toHaveLength(200);
        expect(new Set(me().mistakes.map((m) => m.id)).size).toBe(200);
        store().createUser('Ben', '🐼', 'grade4', 'zh-TW');
        expect(me().mistakes).toEqual([]);
    });
    it('migration keeps blocks and the island', () => {
        const user = { id: 'a', blocks: { car: 2 }, world: [{ id: 1 }] };
        expect(migrateV5ToV6({ users: { a: user }, currentUserId: 'a' })).toEqual({ users: { a: { ...user, mistakes: [] } }, currentUserId: 'a' });
        expect(migrateV5ToV6(null)).toEqual({ users: {}, currentUserId: null });
    });
});

describe('migrateV6ToV7', () => {
    const added = { wordSteps: {}, history: {}, theme: 'meadow', missions: [] };
    it('adds the new fields and keeps blocks, island and mistakes', () => {
        const user = { id: 'a', coins: 70, blocks: { cube: 5 }, world: [{ id: 'p1' }], mistakes: [{ id: 1, kind: 'carry' }] };
        expect(migrateV6ToV7({ users: { a: user }, currentUserId: 'a' })).toEqual({ users: { a: { ...user, ...added } }, currentUserId: 'a' });
        expect(migrateV6ToV7(null)).toEqual({ users: {}, currentUserId: null });
    });
    it('a v4 save goes all the way to v7', () => {
        const v4 = { users: { a: { id: 'a', name: 'A', avatar: '🐱', mode: 'grade4', language: 'zh-TW', coins: 90, facts: {} } }, currentUserId: 'a' };
        const out = migrateV6ToV7(migrateV5ToV6(migrateV4ToV5(v4))) as { users: Record<string, unknown> };
        expect(out.users.a).toMatchObject({ coins: 90, world: [], mistakes: [], ...added });
    });
    it('the live site save (v4, both children) keeps every bit of progress', () => {
        const day = '2026-05-09';
        const common = { tickets: 2, pity: 7, dailyBonusDay: day, blitzBest: 14, blitzBestDay: day };
        const skill = { attempts: 30, correct: 27, recent: [true, true, false, true], avgTimeMs: 4200.5, lastPlayedAt: 1778300000000 };
        const fact = { box: 4, attempts: 9, correct: 8, lastSeenDay: day, lastUpDay: day, bestMs: 1500 };
        const v4 = {
            users: {
                k: { ...common, id: 'k', name: '妹妹', avatar: '🐰', mode: 'kinder', language: 'en', coins: 123, skills: { k_add_5: skill }, stars: { k_add_5: 3, k_sub_5: 1 }, cards: { dino_tyrannosaurus: 1 }, streak: { count: 4, best: 9, lastDay: day }, totalSessions: 41, facts: { '3+4': fact }, chartClaims: ['add25'] },
                g: { ...common, id: 'g', name: '哥哥', avatar: '🦁', mode: 'grade4', language: 'zh-TW', coins: 987, skills: { g_mul_32: skill, g_x7: skill }, stars: { g_mul_32: 2, g_x7: 3 }, cards: { dino_tyrannosaurus: 3 }, streak: { count: 1, best: 12, lastDay: day }, totalSessions: 88, facts: { '7x8': { ...fact, lastWrong: true } }, chartClaims: [] },
            },
            currentUserId: 'g',
        };
        const fresh = { blocks: STARTER_BLOCKS, world: [], mistakes: [], ...added, pets: [] };
        expect(migrateSave(structuredClone(v4), 4)).toEqual({ users: { k: { ...v4.users.k, ...fresh }, g: { ...v4.users.g, ...fresh } }, currentUserId: 'g' });
    });
});
