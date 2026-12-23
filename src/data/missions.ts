import { WORLD_SIZE, rotatedSize, type PlacedBlock } from '../utils/blockWorld';
import { buildWalkMap, mainRegion } from '../utils/walk';
import { getBlockPiece } from './blocks';

/** Building ideas. Checks are generous on purpose: when it looks right to a child, it counts. */
export interface BuildMission {
    id: string;
    icon: string;
    titleEn: string;
    titleZh: string; // zh-TW wording
    hintEn: string;
    hintZh: string;
    done: (world: PlacedBlock[]) => boolean;
}

const count = (world: PlacedBlock[], ...pieces: string[]) => world.filter((b) => pieces.includes(b.piece)).length;
const center = (b: PlacedBlock): [number, number] => {
    const piece = getBlockPiece(b.piece);
    const [w, , d] = piece ? rotatedSize(piece, b.r) : [1, 1, 1];
    return [b.x + w / 2, b.z + d / 2];
};
const near = (a: PlacedBlock, b: PlacedBlock, reach: number) => Math.hypot(center(a)[0] - center(b)[0], center(a)[1] - center(b)[1]) <= reach;
const top = (b: PlacedBlock) => b.y + (getBlockPiece(b.piece)?.size[1] ?? 1);

export const buildMissions: BuildMission[] = [
    { id: 'start', icon: '🧱', titleEn: 'First steps', titleZh: '開始動工', hintEn: 'Put 4 pieces on the island.', hintZh: '在島上放 4 個積木', done: (w) => w.length >= 4 },
    { id: 'tower', icon: '🗼', titleEn: 'Tall tower', titleZh: '高高的塔', hintEn: 'Build 6 layers high.', hintZh: '蓋到 6 層高', done: (w) => w.some((b) => top(b) >= 6) },
    {
        id: 'house', icon: '🏠', titleEn: 'A house', titleZh: '一間房子', hintEn: 'A door, a window wall, and a roof on top.', hintZh: '有門、有窗戶牆，上面有屋頂',
        done: (w) => w.some((r) => r.piece === 'roof' && r.y >= 2 && w.some((b) => b.piece === 'door' && near(b, r, 5)) && w.some((b) => b.piece === 'window' && near(b, r, 5))),
    },
    {
        id: 'garden', icon: '🌷', titleEn: 'A garden', titleZh: '小花園', hintEn: 'A tree, flowers and a fence close together.', hintZh: '大樹或松樹、花圃、籬笆，放在附近',
        done: (w) => w.some((f) => f.piece === 'flowers' && w.some((b) => (b.piece === 'tree' || b.piece === 'pine') && near(b, f, 6)) && w.some((b) => b.piece === 'fence' && near(b, f, 6))),
    },
    {
        id: 'stairs', icon: '🪜', titleEn: 'Stairs that work', titleZh: '真的能走的樓梯', hintEn: 'Let your little figure climb 3 layers high.', hintZh: '讓小人能走到 3 層高的地方',
        done: (w) => mainRegion(buildWalkMap(w)).some(([, y]) => y >= 3),
    },
    {
        id: 'bridge', icon: '🌉', titleEn: 'A bridge', titleZh: '一座橋', hintEn: 'Your figure can walk over it and under it.', hintZh: '小人可以從上面走，也可以從下面穿過去',
        done: (w) => {
            const levels = new Map<number, number>();
            for (const [x, , z] of mainRegion(buildWalkMap(w))) levels.set(z * WORLD_SIZE + x, (levels.get(z * WORLD_SIZE + x) ?? 0) + 1);
            return [...levels.values()].some((n) => n >= 2);
        },
    },
    { id: 'street', icon: '🚗', titleEn: 'A lively street', titleZh: '熱鬧的街道', hintEn: '2 street lamps and a car or a train.', hintZh: '2 盞路燈，加上小汽車或火車頭', done: (w) => count(w, 'lamp') >= 2 && count(w, 'car', 'train') >= 1 },
    { id: 'castle', icon: '🏰', titleEn: 'A castle', titleZh: '一座城堡', hintEn: '2 castle tops up high and an arch as the gate.', hintZh: '2 個放在高處的城堡尖頂，加上拱門當大門', done: (w) => w.filter((b) => b.piece === 'spire' && b.y >= 1).length >= 2 && count(w, 'arch') >= 1 },
];

/** Missions that are fulfilled now but were not finished before. */
export function newlyFinished(world: PlacedBlock[], finished: string[]): BuildMission[] {
    return buildMissions.filter((m) => !finished.includes(m.id) && m.done(world));
}
