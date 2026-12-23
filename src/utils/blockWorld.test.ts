import { describe, expect, it } from 'vitest';
import { BLOCK_COLORS, STARTER_BLOCKS, blockPieces, getBlockPiece, type BlockPiece } from '../data/blocks';
import {
    WORLD_HEIGHT, WORLD_SIZE, availableCount, buildOccupancy, cleanOwned, cleanWorld, fits, landingSpot, pieceCells, raycastWorld, rotatedSize,
    type CellHit, type PlacedBlock, type Rotation,
} from './blockWorld';

const piece = (id: string): BlockPiece => getBlockPiece(id)!;
const block = (id: number, p: string, x: number, y: number, z: number, r: Rotation = 0): PlacedBlock => ({ id, piece: p, x, y, z, r, c: 0 });
const ground = (x: number, z: number): CellHit => ({ point: [x, 0, z], cell: [Math.floor(x), 0, Math.floor(z)], normal: [0, 1, 0], blockId: null });

describe('block catalog', () => {
    it('has unique ids, valid colours and names in both languages', () => {
        expect(new Set(blockPieces.map((p) => p.id)).size).toBe(blockPieces.length);
        for (const p of blockPieces) {
            expect(p.color).toBeLessThan(BLOCK_COLORS.length);
            expect(p.nameEn && p.nameZh).toBeTruthy();
        }
        for (const id of Object.keys(STARTER_BLOCKS)) expect(getBlockPiece(id)).toBeDefined();
    });
});

describe('pieceCells', () => {
    it('stays inside the rotated bounding box, without duplicates, for every piece and rotation', () => {
        for (const p of blockPieces) {
            const count = p.size[0] * p.size[1] * p.size[2] - (p.holes?.length ?? 0);
            for (const r of [0, 1, 2, 3] as const) {
                const cells = pieceCells(p, r);
                const [w, h, d] = rotatedSize(p, r);
                expect(new Set(cells.map(String)).size).toBe(count);
                expect(cells.every(([x, y, z]) => x >= 0 && x < w && y >= 0 && y < h && z >= 0 && z < d)).toBe(true);
            }
        }
    });
});

describe('landingSpot', () => {
    it('centres the piece on the tapped ground and keeps it on the island', () => {
        expect(landingSpot(new Map(), piece('brick4'), 0, ground(5.1, 7.9))).toEqual([4, 0, 7]);
        expect(landingSpot(new Map(), piece('floor'), 0, ground(0.2, 19.9))).toEqual([0, 0, WORLD_SIZE - 4]);
    });
    it('stacks when the spot is taken', () => {
        const occ = buildOccupancy([block(1, 'brick4', 4, 0, 4)]);
        expect(landingSpot(occ, piece('brick4'), 0, ground(5, 5))).toEqual([4, 1, 4]);
    });
    it('puts a piece flush against a tapped side and lets it fall to the ground', () => {
        const occ = buildOccupancy([block(1, 'brick4', 4, 0, 4), block(2, 'brick4', 4, 1, 4)]);
        const left: CellHit = { point: [4, 1.5, 5], cell: [3, 1, 5], normal: [-1, 0, 0], blockId: 2 };
        expect(landingSpot(occ, piece('brick2'), 0, left)).toEqual([2, 0, 5]);
    });
    it('fits a piece under an arch', () => {
        const occ = buildOccupancy([block(1, 'arch', 4, 0, 4)]);
        expect(landingSpot(occ, piece('brick2'), 0, ground(6, 4.5))).toEqual([5, 0, 4]);
    });
    it('returns null when the column is full', () => {
        const tower = Array.from({ length: WORLD_HEIGHT }, (_, y) => block(y + 1, 'brick1', 3, y, 3));
        expect(landingSpot(buildOccupancy(tower), piece('brick1'), 0, ground(3.5, 3.5))).toBeNull();
    });
    it('can ignore the piece being moved', () => {
        const occ = buildOccupancy([block(1, 'brick4', 4, 0, 4)], 1);
        expect(landingSpot(occ, piece('brick4'), 0, ground(5, 5))).toEqual([4, 0, 4]);
    });
});

describe('raycastWorld', () => {
    const occ = buildOccupancy([block(7, 'brick4', 4, 0, 4)]);
    it('hits the ground', () => {
        expect(raycastWorld([10.5, 30, 10.5], [0, -1, 0], occ)).toMatchObject({ cell: [10, 0, 10], normal: [0, 1, 0], blockId: null });
    });
    it('hits the top and the side of a block', () => {
        expect(raycastWorld([5, 30, 5], [0, -1, 0], occ)).toMatchObject({ cell: [5, 1, 5], normal: [0, 1, 0], blockId: 7 });
        expect(raycastWorld([-5, 0.5, 4.5], [1, 0, 0], occ)).toMatchObject({ cell: [3, 0, 4], normal: [-1, 0, 0], blockId: 7 });
        expect(raycastWorld([30, 0.5, 4.5], [-1, 0, 0], occ)).toMatchObject({ cell: [6, 0, 4], normal: [1, 0, 0], blockId: 7 });
    });
    it('hits a diagonal ray and misses beside the island', () => {
        const s = Math.SQRT1_2;
        expect(raycastWorld([15, 10, 5.5], [-s, -s, 0], occ)).toMatchObject({ blockId: 7 });
        expect(raycastWorld([-5, 10, 5], [0, -1, 0], occ)).toBeNull();
        expect(raycastWorld([5, 10, 5], [0, 1, 0], occ)).toBeNull();
    });
});

describe('ownership and cleaning', () => {
    it('counts available pieces', () => {
        expect(availableCount({ brick4: 3 }, [block(1, 'brick4', 0, 0, 0)], 'brick4')).toBe(2);
        expect(availableCount({}, [], 'brick4')).toBe(0);
    });
    it('cleanOwned drops unknown pieces and bad counts', () => {
        expect(cleanOwned({ brick4: 2.9, nope: 3, roof: -1, tree: NaN, car: '2' })).toEqual({ brick4: 2 });
        expect(cleanOwned(null)).toEqual({});
    });
    it('cleanWorld drops overlaps, unowned, out-of-bounds and malformed blocks', () => {
        const good = block(1, 'brick4', 0, 0, 0);
        const raw = [good, block(2, 'brick4', 1, 0, 1), block(3, 'brick4', 19, 0, 0), block(4, 'roof', 8, 0, 8), block(1, 'brick4', 8, 0, 8), { ...good, id: 9, x: 'a' }, null];
        expect(cleanWorld(raw, { brick4: 9 })).toEqual([good]);
        expect(cleanWorld([good, block(2, 'brick4', 8, 0, 8)], { brick4: 1 })).toEqual([good]);
        expect(cleanWorld('x', {})).toEqual([]);
    });
    it('fits rejects blocks outside the island', () => {
        expect(fits(new Map(), piece('brick1'), 0, [-1, 0, 0])).toBe(false);
        expect(fits(new Map(), piece('brick1'), 0, [0, WORLD_HEIGHT, 0])).toBe(false);
    });
});
