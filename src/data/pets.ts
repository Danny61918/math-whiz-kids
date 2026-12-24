import type { UserMode } from './skills';

export type PetId = 'chick' | 'cat' | 'bunny';

export interface PetKind {
    id: PetId;
    nameEn: string;
    nameZh: string; // zh-TW wording
    /** Building mission that brings this animal to the island. */
    mission: string;
    /** The first animal costs nothing, so every child can try what caring for one is like. */
    free: boolean;
    /** Name ideas, for children who cannot type yet. */
    ideasEn: string[];
    ideasZh: string[];
}

export const petKinds: PetKind[] = [
    { id: 'chick', nameEn: 'Chick', nameZh: '小雞', mission: 'start', free: true, ideasEn: ['Sunny', 'Pip', 'Peep'], ideasZh: ['啾啾', '蛋蛋', '小黃'] },
    { id: 'cat', nameEn: 'Kitten', nameZh: '小貓', mission: 'house', free: false, ideasEn: ['Mochi', 'Milo', 'Ginger'], ideasZh: ['咪咪', '橘子', '湯圓'] },
    { id: 'bunny', nameEn: 'Bunny', nameZh: '兔子', mission: 'garden', free: false, ideasEn: ['Hoppy', 'Snowball', 'Clover'], ideasZh: ['跳跳', '雪球', '麻糬'] },
];

export const getPetKind = (id: string): PetKind | undefined => petKinds.find((p) => p.id === id);

/** About three practice sessions. */
export const PET_PRICE: Record<UserMode, number> = { kinder: 180, grade4: 240 };
/** One meal a day, less than a fifth of a session: caring must never eat up the money for building. */
export const MEAL_PRICE: Record<UserMode, number> = { kinder: 10, grade4: 15 };
export const petPrice = (kind: PetKind, mode: UserMode): number => (kind.free ? 0 : PET_PRICE[mode]);

/** Meals needed for the second and third size. */
export const GROW_AT = [3, 10] as const;
export const PET_NAME_MAX = 8;
