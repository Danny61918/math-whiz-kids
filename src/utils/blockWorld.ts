import { BLOCK_COLORS, getBlockPiece, type BlockPiece } from '../data/blocks';

/** The buildable area: WORLD_SIZE x WORLD_SIZE cells, WORLD_HEIGHT layers. */
export const WORLD_SIZE = 16;
export const WORLD_HEIGHT = 16;

export type Rotation = 0 | 1 | 2 | 3;
export type Vec3 = [number, number, number];

export interface PlacedBlock {
    id: number;
    piece: string;
    /** Lowest corner, in cells. */
    x: number;
    y: number;
    z: number;
    r: Rotation; // quarter turns
    c: number; // index into BLOCK_COLORS
}

export type Occupancy = Map<string, number>; // "x,y,z" -> block id
const cellKey = (x: number, y: number, z: number) => `${x},${y},${z}`;

/** Bounding size after rotation. */
export function rotatedSize(piece: BlockPiece, r: Rotation): Vec3 {
    const [w, h, d] = piece.size;
    return r % 2 === 0 ? [w, h, d] : [d, h, w];
}

/** Cells filled by the piece at the origin. Matches a three.js rotation of r * 90 degrees around +y. */
export function pieceCells(piece: BlockPiece, r: Rotation): Vec3[] {
    const [w, h, d] = piece.size;
    const holes = new Set((piece.holes ?? []).map((c) => cellKey(...c)));
    const cells: Vec3[] = [];
    for (let x = 0; x < w; x++) {
        for (let y = 0; y < h; y++) {
            for (let z = 0; z < d; z++) {
                if (holes.has(cellKey(x, y, z))) continue;
                if (r === 0) cells.push([x, y, z]);
                else if (r === 1) cells.push([z, y, w - 1 - x]);
                else if (r === 2) cells.push([w - 1 - x, y, d - 1 - z]);
                else cells.push([d - 1 - z, y, x]);
            }
        }
    }
    return cells;
}

export function buildOccupancy(blocks: PlacedBlock[], ignoreId?: number): Occupancy {
    const occ: Occupancy = new Map();
    for (const b of blocks) {
        const piece = getBlockPiece(b.piece);
        if (!piece || b.id === ignoreId) continue;
        for (const [x, y, z] of pieceCells(piece, b.r)) occ.set(cellKey(b.x + x, b.y + y, b.z + z), b.id);
    }
    return occ;
}

export function fits(occ: Occupancy, piece: BlockPiece, r: Rotation, [x, y, z]: Vec3): boolean {
    const [w, h, d] = rotatedSize(piece, r);
    if (x < 0 || y < 0 || z < 0 || x + w > WORLD_SIZE || z + d > WORLD_SIZE || y + h > WORLD_HEIGHT) return false;
    return pieceCells(piece, r).every(([cx, cy, cz]) => !occ.has(cellKey(x + cx, y + cy, z + cz)));
}

export interface CellHit {
    point: Vec3;
    /** The empty cell next to the hit face. */
    cell: Vec3;
    normal: Vec3;
    blockId: number | null; // null = the ground
}

/** Walks a ray through the grid and returns the first filled cell or the ground. World units = cells, corner at 0,0,0. */
export function raycastWorld(origin: Vec3, dir: Vec3, occ: Occupancy): CellHit | null {
    const max: Vec3 = [WORLD_SIZE, WORLD_HEIGHT, WORLD_SIZE];
    // Clip the ray to the build volume first.
    let near = 0;
    let far = Infinity;
    let axis = -1;
    for (let i = 0; i < 3; i++) {
        if (Math.abs(dir[i]) < 1e-9) {
            if (origin[i] < 0 || origin[i] >= max[i]) return null;
            continue;
        }
        const a = (0 - origin[i]) / dir[i];
        const b = (max[i] - origin[i]) / dir[i];
        if (Math.min(a, b) > near) {
            near = Math.min(a, b);
            axis = i;
        }
        far = Math.min(far, Math.max(a, b));
    }
    if (near >= far) return null;

    const at = (t: number): Vec3 => [origin[0] + dir[0] * t, origin[1] + dir[1] * t, origin[2] + dir[2] * t];
    const start = at(near + 1e-6);
    const cell = start.map((v, i) => Math.min(max[i] - 1, Math.max(0, Math.floor(v)))) as Vec3;
    const step = dir.map((d) => Math.sign(d)) as Vec3;
    const next = dir.map((d, i) => (d === 0 ? Infinity : (cell[i] + (d > 0 ? 1 : 0) - origin[i]) / d)) as Vec3;
    let t = near;

    for (;;) {
        const normal: Vec3 = [0, 0, 0];
        if (axis >= 0) normal[axis] = -step[axis];
        const id = occ.get(cellKey(...cell));
        if (id !== undefined) {
            return { point: at(t), cell: [cell[0] + normal[0], cell[1] + normal[1], cell[2] + normal[2]], normal, blockId: id };
        }
        axis = next[0] <= next[1] && next[0] <= next[2] ? 0 : next[1] <= next[2] ? 1 : 2;
        t = next[axis];
        const previous: Vec3 = [...cell];
        cell[axis] += step[axis];
        if (axis === 1 && cell[1] < 0) return { point: at(t), cell: previous, normal: [0, 1, 0], blockId: null };
        if (cell[axis] < 0 || cell[axis] >= max[axis]) return null;
        next[axis] += Math.abs(1 / dir[axis]);
    }
}

/**
 * Where a piece lands when the player points at `hit`. It never fails because of an obstacle: the piece
 * moves up until it fits, then drops until it rests on something. Null only when the column is full.
 */
export function landingSpot(occ: Occupancy, piece: BlockPiece, r: Rotation, hit: CellHit): Vec3 | null {
    const [w, h, d] = rotatedSize(piece, r);
    const along = (i: 0 | 2, size: number) => {
        const n = hit.normal[i];
        const v = n > 0 ? hit.cell[i] : n < 0 ? hit.cell[i] - size + 1 : Math.round(hit.point[i] - size / 2);
        return Math.min(WORLD_SIZE - size, Math.max(0, v));
    };
    const x = along(0, w);
    const z = along(2, d);
    let y = Math.max(0, hit.cell[1]);
    while (y + h <= WORLD_HEIGHT && !fits(occ, piece, r, [x, y, z])) y++;
    if (y + h > WORLD_HEIGHT) return null;
    while (y > 0 && fits(occ, piece, r, [x, y - 1, z])) y--;
    return [x, y, z];
}

export function placedCount(world: PlacedBlock[], pieceId: string): number {
    return world.filter((b) => b.piece === pieceId).length;
}

/** Copies of a piece that are owned but not on the island. */
export function availableCount(owned: Record<string, number>, world: PlacedBlock[], pieceId: string): number {
    return Math.max(0, (owned[pieceId] ?? 0) - placedCount(world, pieceId));
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Keeps only known pieces with a positive whole count. */
export function cleanOwned(raw: unknown): Record<string, number> {
    const out: Record<string, number> = {};
    if (!isRecord(raw)) return out;
    for (const [id, n] of Object.entries(raw)) {
        if (getBlockPiece(id) && typeof n === 'number' && Number.isFinite(n) && n >= 1) out[id] = Math.floor(n);
    }
    return out;
}

/** Drops blocks that are malformed, out of bounds, overlapping or not owned. Never throws. */
export function cleanWorld(raw: unknown, owned: Record<string, number>): PlacedBlock[] {
    const out: PlacedBlock[] = [];
    if (!Array.isArray(raw)) return out;
    const occ: Occupancy = new Map();
    const used: Record<string, number> = {};
    const ids = new Set<number>();
    for (const b of raw) {
        if (!isRecord(b) || typeof b.piece !== 'string') continue;
        const piece = getBlockPiece(b.piece);
        const { id, x, y, z, r, c } = b;
        if (!piece || ![id, x, y, z, r, c].every((v) => Number.isInteger(v))) continue;
        const block = { id, piece: piece.id, x, y, z, r, c } as PlacedBlock;
        if (block.r < 0 || block.r > 3 || block.c < 0 || block.c >= BLOCK_COLORS.length || ids.has(block.id)) continue;
        if ((used[piece.id] ?? 0) >= (owned[piece.id] ?? 0) || !fits(occ, piece, block.r, [block.x, block.y, block.z])) continue;
        for (const [cx, cy, cz] of pieceCells(piece, block.r)) occ.set(cellKey(block.x + cx, block.y + cy, block.z + cz), block.id);
        used[piece.id] = (used[piece.id] ?? 0) + 1;
        ids.add(block.id);
        out.push(block);
    }
    return out;
}
