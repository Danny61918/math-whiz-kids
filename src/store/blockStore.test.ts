import { beforeEach, describe, expect, it } from 'vitest';
import { BLOCK_PRICE, STARTER_BLOCKS } from '../data/blocks';
import { migrateV4ToV5 } from './migration';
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
