import { beforeEach, describe, expect, it } from 'vitest';
import { MEAL_PRICE, PET_PRICE, petKinds } from '../data/pets';
import { buildMissions } from '../data/missions';
import { makeBackup, readBackup } from '../utils/backup';
import { cleanPetName, cleanPets, isAwake, mealsToGrow, petStage } from '../utils/pets';
import { migrateV7ToV8 } from './migration';
import { useGameStore } from './useGameStore';

const store = () => useGameStore.getState();
const me = () => store().users[store().currentUserId ?? ''];
const day = (n: number) => new Date(2026, 11, n, 15);

beforeEach(() => {
    useGameStore.setState({ users: {}, currentUserId: null });
    store().createUser('Ann', '🐱', 'grade4', 'zh-TW');
});

describe('pets', () => {
    it('come with a building mission; only the first one is free', () => {
        for (const kind of petKinds) expect(buildMissions.some((m) => m.id === kind.mission), kind.id).toBe(true);
        expect(petKinds.filter((k) => k.free).map((k) => k.id)).toEqual(['chick']);
        expect(store().adoptPet('chick', '啾啾', day(1))).toBe(false);
        store().finishMissions(['start', 'house']);
        expect(store().adoptPet('chick', '  ', day(1))).toBe(true);
        expect(me().pets).toEqual([{ id: 'chick', name: '小雞', meals: 1, lastMeal: '2026-12-01' }]);
        expect(store().adoptPet('chick', '又一隻', day(1))).toBe(false);
        store().addCoins(PET_PRICE.grade4 - 1);
        expect(store().adoptPet('cat', '咪咪', day(1))).toBe(false);
        store().addCoins(1);
        expect(store().adoptPet('cat', '咪咪', day(1))).toBe(true);
        expect(me().coins).toBe(0);
        expect(store().adoptPet('bunny', '跳跳', day(1))).toBe(false);
    });
    it('eat once a day and grow with the number of meals', () => {
        store().finishMissions(['start']);
        store().adoptPet('chick', '啾啾', day(1));
        store().addCoins(1000);
        expect(store().feedPet('chick', day(1))).toBe(false); // the first meal is included
        expect(me().coins).toBe(1000);
        const results = Array.from({ length: 10 }, (_, i) => store().feedPet('chick', day(i + 2)));
        expect(results).toEqual(['fed', 'grew', 'fed', 'fed', 'fed', 'fed', 'fed', 'fed', 'grew', 'fed']);
        expect(store().feedPet('chick', day(11))).toBe(false);
        expect(me().coins).toBe(1000 - 10 * MEAL_PRICE.grade4);
    });
    it('lose nothing during a long break, and one meal is enough', () => {
        store().finishMissions(['start']);
        store().adoptPet('chick', '啾啾', day(1));
        store().addCoins(MEAL_PRICE.grade4);
        store().feedPet('chick', day(2));
        const before = me().pets;
        expect(isAwake(before[0], '2027-03-01')).toBe(false);
        expect(store().feedPet('chick', new Date(2027, 2, 1))).toBe(false); // no coins: nothing changes
        expect(me().pets).toEqual(before);
        store().addCoins(MEAL_PRICE.grade4);
        expect(store().feedPet('chick', new Date(2027, 2, 1))).toBe('grew');
        expect(me().coins).toBe(0);
    });
    it('a meal stays below a quarter of a block, for both children', () => {
        expect(MEAL_PRICE.kinder * 4).toBeLessThanOrEqual(60);
        expect(MEAL_PRICE.grade4 * 4).toBeLessThanOrEqual(80);
    });
    it('sizes and names', () => {
        expect([1, 2, 3, 9, 10, 99].map(petStage)).toEqual([0, 0, 1, 1, 2, 2]);
        expect([1, 3, 9, 10].map(mealsToGrow)).toEqual([2, 7, 1, null]);
        expect(cleanPetName('  a   b  ')).toBe('a b');
        expect([...cleanPetName('🐱'.repeat(20))]).toHaveLength(8);
        store().finishMissions(['start']);
        store().adoptPet('chick', '啾啾', day(1));
        store().renamePet('chick', '蛋蛋');
        store().renamePet('chick', '   ');
        expect(me().pets[0].name).toBe('蛋蛋');
    });
    it('are kept in a backup; odd entries are dropped', () => {
        store().finishMissions(['start']);
        store().adoptPet('chick', '啾啾', day(1));
        const back = readBackup(makeBackup(store()));
        expect(back.ok && Object.values(back.state.users)[0].pets).toEqual(me().pets);
        expect(cleanPets([null, 5, { id: 'dragon' }, { id: 'cat', name: 'A', meals: -3, lastMeal: '2026-12-01' }, { id: 'cat', name: 'B', meals: 2, lastMeal: '2026-12-01' }, { id: 'bunny', lastMeal: 'x' }])).toEqual([{ id: 'cat', name: 'A', meals: 1, lastMeal: '2026-12-01' }]);
    });
    it('older saves start without animals', () => {
        expect(migrateV7ToV8({ users: { a: { id: 'a', coins: 5 } }, currentUserId: 'a' })).toEqual({ users: { a: { id: 'a', coins: 5, pets: [] } }, currentUserId: 'a' });
    });
});
