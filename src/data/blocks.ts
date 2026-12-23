import type { UserMode } from './skills';

export type BlockGroup = 'build' | 'nature' | 'friends';

export interface BlockPiece {
    id: string;
    group: BlockGroup;
    nameEn: string;
    nameZh: string; // zh-TW wording
    /** Size in grid cells before rotation: width (x), height (y), depth (z). */
    size: [number, number, number];
    /** Default colour index into BLOCK_COLORS. */
    color: number;
    /** False for pieces that keep their own colours (trees, animals...). */
    tint: boolean;
    /** Cells inside the bounding box that stay empty, so things fit through (arch). */
    holes?: [number, number, number][];
}

export const BLOCK_COLORS = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#38bdf8', '#6366f1', '#f472b6', '#f8fafc', '#a16207', '#64748b'];
export const BLOCK_COLOR_NAMES: { en: string; zh: string }[] = [
    { en: 'red', zh: '紅色' }, { en: 'orange', zh: '橘色' }, { en: 'yellow', zh: '黃色' }, { en: 'green', zh: '綠色' }, { en: 'sky blue', zh: '天藍色' },
    { en: 'indigo', zh: '靛藍色' }, { en: 'pink', zh: '粉紅色' }, { en: 'white', zh: '白色' }, { en: 'brown', zh: '咖啡色' }, { en: 'grey', zh: '灰色' },
];

/** Every piece costs the same: one ordinary practice session buys one piece. */
export const BLOCK_PRICE: Record<UserMode, number> = { kinder: 60, grade4: 80 };

/** Given to every player once, so the island is playable before the first purchase. */
export const STARTER_BLOCKS: Record<string, number> = { brick4: 2, brick2: 2, roof: 1, tree: 1 };

export const blockPieces: BlockPiece[] = [
    { id: 'brick1', group: 'build', nameEn: 'Small brick', nameZh: '小方塊', size: [1, 1, 1], color: 2, tint: true },
    { id: 'brick2', group: 'build', nameEn: 'Brick', nameZh: '長方磚', size: [2, 1, 1], color: 0, tint: true },
    { id: 'brick4', group: 'build', nameEn: 'Big brick', nameZh: '大方磚', size: [2, 1, 2], color: 4, tint: true },
    { id: 'beam', group: 'build', nameEn: 'Long beam', nameZh: '長條磚', size: [4, 1, 1], color: 1, tint: true },
    { id: 'floor', group: 'build', nameEn: 'Platform', nameZh: '大平台', size: [4, 1, 4], color: 7, tint: true },
    { id: 'wall', group: 'build', nameEn: 'Wall', nameZh: '牆壁', size: [3, 2, 1], color: 7, tint: true },
    { id: 'window', group: 'build', nameEn: 'Window wall', nameZh: '窗戶牆', size: [3, 2, 1], color: 7, tint: true },
    { id: 'door', group: 'build', nameEn: 'Door', nameZh: '門', size: [2, 2, 1], color: 0, tint: true },
    { id: 'arch', group: 'build', nameEn: 'Arch', nameZh: '拱門', size: [4, 3, 1], color: 5, tint: true, holes: [[1, 0, 0], [2, 0, 0], [1, 1, 0], [2, 1, 0]] },
    { id: 'pillar', group: 'build', nameEn: 'Pillar', nameZh: '圓柱', size: [1, 2, 1], color: 7, tint: true },
    { id: 'slope', group: 'build', nameEn: 'Ramp', nameZh: '斜坡', size: [2, 1, 2], color: 3, tint: true },
    { id: 'roof', group: 'build', nameEn: 'Roof', nameZh: '屋頂', size: [4, 2, 3], color: 0, tint: true },
    { id: 'spire', group: 'build', nameEn: 'Castle top', nameZh: '城堡尖頂', size: [2, 3, 2], color: 5, tint: true },
    { id: 'tree', group: 'nature', nameEn: 'Tree', nameZh: '大樹', size: [2, 3, 2], color: 3, tint: false },
    { id: 'pine', group: 'nature', nameEn: 'Pine tree', nameZh: '松樹', size: [1, 3, 1], color: 3, tint: false },
    { id: 'flowers', group: 'nature', nameEn: 'Flowers', nameZh: '花圃', size: [2, 1, 1], color: 6, tint: true },
    { id: 'fence', group: 'nature', nameEn: 'Fence', nameZh: '籬笆', size: [3, 1, 1], color: 7, tint: true },
    { id: 'lamp', group: 'nature', nameEn: 'Street lamp', nameZh: '路燈', size: [1, 3, 1], color: 2, tint: false },
    { id: 'car', group: 'friends', nameEn: 'Car', nameZh: '小汽車', size: [3, 2, 2], color: 0, tint: true },
    { id: 'train', group: 'friends', nameEn: 'Train', nameZh: '火車頭', size: [4, 3, 2], color: 4, tint: true },
    { id: 'rocket', group: 'friends', nameEn: 'Rocket', nameZh: '火箭', size: [2, 4, 2], color: 0, tint: true },
    { id: 'dino', group: 'friends', nameEn: 'Dinosaur', nameZh: '恐龍', size: [4, 3, 2], color: 3, tint: true },
];

const byId = new Map(blockPieces.map((p) => [p.id, p]));

export function getBlockPiece(id: string): BlockPiece | undefined {
    return byId.get(id);
}
