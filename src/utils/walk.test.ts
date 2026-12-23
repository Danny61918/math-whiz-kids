import { describe, expect, it } from 'vitest';
import { STARTER_BLOCKS, getBlockPiece } from '../data/blocks';
import { islandThemes, getIslandTheme } from '../data/islands';
import { buildMissions, newlyFinished } from '../data/missions';
import { WORLD_SIZE, cleanWorld, type PlacedBlock, type Rotation, type Vec3 } from './blockWorld';
import { buildWalkMap, canStand, feetHeight, findPath, mainRegion, standingSpot, startSpot } from './walk';

let id = 0;
const b = (piece: string, x: number, y: number, z: number, r: Rotation = 0): PlacedBlock => ({ id: ++id, piece, x, y, z, r, c: 0 });
/** A closed 1-cell thick wall of small bricks, two high, around x,z in 4..7 (inside 5..6). */
const ring = (skip: (x: number, z: number) => boolean = () => false) => {
    const out: PlacedBlock[] = [];
    for (let x = 4; x <= 7; x++) for (let z = 4; z <= 7; z++) if ((x === 4 || x === 7 || z === 4 || z === 7) && !skip(x, z)) out.push(b('brick1', x, 0, z), b('brick1', x, 1, z));
    return out;
};
const go = (blocks: PlacedBlock[], from: Vec3, to: Vec3) => findPath(buildWalkMap(blocks), from, to);

describe('walking', () => {
    it('walks straight on empty ground, one cell at a time', () => {
        const r = go([], [0, 0, 0], [5, 0, 3]);
        expect(r.arrived).toBe(true);
        expect(r.path).toHaveLength(9);
        for (let i = 1; i < r.path.length; i++) expect(Math.abs(r.path[i][0] - r.path[i - 1][0]) + Math.abs(r.path[i][2] - r.path[i - 1][2])).toBe(1);
    });
    it('cannot enter a closed room, stops nearby, and can enter through a door or an arch', () => {
        const closed = go(ring(), [0, 0, 0], [5, 0, 5]);
        expect(closed.arrived).toBe(false);
        expect(closed.path.length).toBeGreaterThan(1);
        for (const r of [0, 2] as const) expect(go([...ring((x, z) => z === 7 && (x === 5 || x === 6)), b('door', 5, 0, 7, r)], [0, 0, 0], [5, 0, 5]).arrived).toBe(true);
        expect(go([b('arch', 4, 0, 8)], [5, 0, 7], [5, 0, 9]).path).toHaveLength(3);
    });
    it('climbs one cell per step but not two', () => {
        const steps = [b('brick1', 5, 0, 5), b('brick1', 6, 0, 5), b('brick1', 6, 1, 5)];
        expect(go(steps, [4, 0, 5], [6, 2, 5])).toEqual({ arrived: true, path: [[4, 0, 5], [5, 1, 5], [6, 2, 5]] });
        expect(go(steps.slice(1), [4, 0, 5], [6, 2, 5]).arrived).toBe(false);
    });
    it('needs room for the head', () => {
        const low = [b('brick1', 5, 0, 5), b('brick1', 4, 2, 5)]; // something right above the start
        expect(go(low, [4, 0, 5], [5, 1, 5]).path.length).not.toBe(2);
        expect(canStand(buildWalkMap([b('brick1', 3, 1, 3)]), [3, 0, 3])).toBe(false);
    });
    it('never stands on trees, animals or inside a door', () => {
        for (const piece of ['tree', 'dino', 'fence', 'roof']) {
            const h = getBlockPiece(piece)?.size[1] ?? 0;
            expect(canStand(buildWalkMap([b(piece, 3, 0, 3)]), [3, h, 3]), piece).toBe(false);
        }
        const door = buildWalkMap([b('door', 3, 0, 3)]);
        expect([canStand(door, [3, 0, 3]), canStand(door, [3, 1, 3]), canStand(door, [3, 2, 3])]).toEqual([true, false, true]);
    });
    it('ramps show the feet low at the low end in every rotation', () => {
        const low: Record<Rotation, [number, number]> = { 0: [3, 3], 1: [3, 4], 2: [4, 3], 3: [3, 3] };
        for (const r of [0, 1, 2, 3] as const) {
            const [x, z] = low[r];
            expect(feetHeight(buildWalkMap([b('slope', 3, 0, 3, r)]), [x, 1, z]), `r${r}`).toBeCloseTo(0.28);
        }
    });
    it('starts on the largest free area, or on top when the ground is full', () => {
        const map = buildWalkMap(ring());
        expect(startSpot(map, [5, 0, 5])).not.toEqual([5, 0, 5]);
        expect(mainRegion(map).some(([x, , z]) => x === 5 && z === 5)).toBe(false);
        const full = Array.from({ length: 16 }, (_, i) => b('floor', (i % 4) * 4, 0, Math.floor(i / 4) * 4));
        expect(startSpot(buildWalkMap(full), [0, 0, 0])).toEqual([0, 1, 0]);
        expect(standingSpot(buildWalkMap(full), [2, 0, 2])).toEqual([2, 1, 2]);
    });
    it('stays fast on a full-size build', () => {
        const many = Array.from({ length: 200 }, (_, i) => b('brick1', i % WORLD_SIZE, 0, Math.floor(i / WORLD_SIZE)));
        const t0 = performance.now();
        go(many, [0, 0, 15], [15, 1, 0]);
        expect(performance.now() - t0).toBeLessThan(150);
    });
});

describe('missions', () => {
    const examples: Record<string, PlacedBlock[]> = {
        start: [b('brick4', 0, 0, 0), b('brick4', 2, 0, 0), b('brick2', 4, 0, 0), b('tree', 8, 0, 8)],
        tower: [b('brick4', 0, 0, 0), b('brick4', 0, 1, 0), b('brick2', 0, 2, 0), b('brick2', 0, 3, 0), b('roof', 0, 4, 0)],
        house: [b('door', 4, 0, 4), b('window', 6, 0, 4), b('roof', 4, 2, 3)],
        garden: [b('pine', 1, 0, 1), b('flowers', 3, 0, 1), b('fence', 1, 0, 3)],
        stairs: [b('brick1', 5, 0, 5), b('pillar', 6, 0, 5), b('pillar', 7, 0, 5), b('brick1', 7, 2, 5)],
        bridge: [b('brick1', 2, 0, 5), b('pillar', 3, 0, 5), b('pillar', 4, 0, 5), b('beam', 4, 2, 5)],
        street: [b('lamp', 0, 0, 0), b('lamp', 5, 0, 0), b('car', 1, 0, 3)],
        castle: [b('brick4', 0, 0, 0), b('spire', 0, 1, 0), b('brick4', 8, 0, 0), b('spire', 8, 1, 0), b('arch', 3, 0, 0)],
    };
    it.each(buildMissions.map((m) => [m.id, m] as const))('%s: works for an example that can really be built, not for an empty island', (name, mission) => {
        const world = examples[name];
        expect(cleanWorld(world, Object.fromEntries(world.map((w) => [w.piece, 9])))).toHaveLength(world.length);
        expect(mission.done(world)).toBe(true);
        expect(mission.done([])).toBe(false);
    });
    it('the first two can be done with the pieces everybody gets', () => {
        for (const name of ['start', 'tower']) expect(cleanWorld(examples[name], STARTER_BLOCKS)).toHaveLength(examples[name].length);
    });
    it('lists only new ones, and scenery stays locked until it is earned', () => {
        expect(newlyFinished(examples.start, ['start'])).toEqual([]);
        expect(getIslandTheme('moon', 6).id).toBe('meadow');
        expect(getIslandTheme('moon', 7).id).toBe('moon');
        expect(Math.max(...islandThemes.map((x) => x.needs))).toBeLessThanOrEqual(buildMissions.length);
    });
});
