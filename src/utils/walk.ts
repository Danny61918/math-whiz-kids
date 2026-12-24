import { getBlockPiece } from '../data/blocks';
import { WORLD_HEIGHT, WORLD_SIZE, pieceCells, type PlacedBlock, type Vec3 } from './blockWorld';

/** Where the little figure can stand and walk. It is two cells tall and climbs one cell at a time. */

const FLAT_TOP = new Set(['brick1', 'brick2', 'brick4', 'beam', 'floor', 'wall', 'window', 'door', 'arch', 'pillar', 'slope']);

interface Cell {
    piece: string;
    /** How much lower than the cell's top the visible surface is (ramps). */
    dip: number;
}

export interface WalkMap {
    cells: Map<number, Cell>;
}

const key = (x: number, y: number, z: number) => (y * WORLD_SIZE + z) * WORLD_SIZE + x;
const inside = (x: number, z: number) => x >= 0 && z >= 0 && x < WORLD_SIZE && z < WORLD_SIZE;

/** With `doorsOpen` false a door is a wall, for the animals while the child is building. */
export function buildWalkMap(blocks: PlacedBlock[], doorsOpen = true): WalkMap {
    const cells = new Map<number, Cell>();
    for (const b of blocks) {
        const piece = getBlockPiece(b.piece);
        if (!piece) continue;
        const unturned = pieceCells(piece, 0);
        pieceCells(piece, b.r).forEach(([x, y, z], i) => {
            // The ramp rises along its own x axis: the low half shows its surface far below the cell top.
            const dip = piece.id === 'slope' ? (unturned[i][0] === 0 ? 0.72 : 0.24) : 0;
            cells.set(key(b.x + x, b.y + y, b.z + z), { piece: piece.id === 'door' && !doorsOpen ? 'shut' : piece.id, dip });
        });
    }
    return { cells };
}

export function canStand(map: WalkMap, [x, y, z]: Vec3): boolean {
    if (!inside(x, z) || y < 0 || y > WORLD_HEIGHT) return false;
    const here = map.cells.get(key(x, y, z));
    const head = map.cells.get(key(x, y + 1, z));
    if ((here && here.piece !== 'door') || (head && head.piece !== 'door')) return false;
    if (y === 0) return true;
    const below = map.cells.get(key(x, y - 1, z));
    return below !== undefined && FLAT_TOP.has(below.piece) && !(below.piece === 'door' && here?.piece === 'door');
}

/** Height at which the feet are drawn. */
export function feetHeight(map: WalkMap, [x, y, z]: Vec3): number {
    return y - (y > 0 ? (map.cells.get(key(x, y - 1, z))?.dip ?? 0) : 0);
}

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** Steps are never more than one cell up or down, so every way can also be walked back. */
function neighbours(map: WalkMap, [x, y, z]: Vec3): Vec3[] {
    const out: Vec3[] = [];
    for (const [dx, dz] of SIDES) {
        for (const dy of [0, 1, -1]) {
            const next: Vec3 = [x + dx, y + dy, z + dz];
            if (!canStand(map, next)) continue;
            // Room for the head while hopping up or down.
            const [cx, cy, cz] = dy > 0 ? [x, y + 2, z] : [next[0], y + 1, next[2]];
            if (dy !== 0 && map.cells.has(key(cx, cy, cz))) continue;
            out.push(next);
            break;
        }
    }
    return out;
}

/** Every spot that can be reached from `start`, with the spot before it on the shortest way. */
export function reachable(map: WalkMap, start: Vec3): Map<number, { spot: Vec3; from: number | null }> {
    const seen = new Map<number, { spot: Vec3; from: number | null }>([[key(...start), { spot: start, from: null }]]);
    const queue: Vec3[] = [start];
    for (let i = 0; i < queue.length; i++) {
        for (const next of neighbours(map, queue[i])) {
            const k = key(...next);
            if (seen.has(k)) continue;
            seen.set(k, { spot: next, from: key(...queue[i]) });
            queue.push(next);
        }
    }
    return seen;
}

const gap = (a: Vec3, b: Vec3) => (a[0] - b[0]) ** 2 + (a[2] - b[2]) ** 2 + ((a[1] - b[1]) * 0.8) ** 2;

/** The way to the goal, or to the nearest spot that can be reached. The first element is `start`. */
export function findPath(map: WalkMap, start: Vec3, goal: Vec3): { path: Vec3[]; arrived: boolean } {
    const seen = reachable(map, start);
    let best = key(...start);
    let bestGap = Infinity;
    for (const [k, { spot }] of seen) {
        const d = gap(spot, goal);
        if (d < bestGap) [best, bestGap] = [k, d];
    }
    const path: Vec3[] = [];
    for (let k: number | null = best; k !== null; k = seen.get(k)?.from ?? null) path.unshift(seen.get(k)?.spot ?? start);
    return { path, arrived: bestGap === 0 };
}

/** The spot a tap means: the highest place to stand in that column at or below the tapped cell, else the lowest above it. */
export function standingSpot(map: WalkMap, [x, y, z]: Vec3): Vec3 {
    for (let h = y; h >= 0; h--) if (canStand(map, [x, h, z])) return [x, h, z];
    for (let h = y + 1; h <= WORLD_HEIGHT; h++) if (canStand(map, [x, h, z])) return [x, h, z];
    return [x, y, z];
}

/** Regions that are connected by walking, largest first: from the ground, or from the roofs when no ground is left. */
function walkRegions(map: WalkMap): Map<number, { spot: Vec3; from: number | null }>[] {
    const regions: Map<number, { spot: Vec3; from: number | null }>[] = [];
    for (let y = 0; y <= WORLD_HEIGHT && regions.length === 0; y++) {
        for (let z = WORLD_SIZE - 1; z >= 0; z--) {
            for (let x = 0; x < WORLD_SIZE; x++) {
                if (!canStand(map, [x, y, z]) || regions.some((r) => r.has(key(x, y, z)))) continue;
                regions.push(reachable(map, [x, y, z]));
            }
        }
    }
    return regions.sort((a, b) => b.size - a.size);
}

/** Everything the figure can reach on the main part of the island. Empty only when there is no place to stand. */
export function mainRegion(map: WalkMap): Vec3[] {
    return [...(walkRegions(map)[0]?.values() ?? [])].map((v) => v.spot);
}

/** A start on the main part of the island, as near as possible to `wish`. Null when there is no room at all. */
export function startSpot(map: WalkMap, wish: Vec3): Vec3 | null {
    const region = mainRegion(map);
    return region.length === 0 ? null : region.reduce((best, s) => (gap(s, wish) < gap(best, wish) ? s : best));
}
