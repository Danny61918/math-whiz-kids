import { GROW_AT, PET_NAME_MAX, getPetKind, type PetId } from '../data/pets';
import { isValidDayKey } from './streak';

/**
 * An animal on the island. A fed animal is awake for the day; without a meal it only sleeps.
 * Nothing is ever lost: no illness, no leaving, no shrinking, and no missed meals to pay back.
 */
export interface Pet {
    id: PetId; // one of each kind
    name: string;
    meals: number; // days it was fed, the only thing growing depends on
    lastMeal: string; // local 'YYYY-MM-DD'
}

export type PetStage = 0 | 1 | 2;

export const isAwake = (pet: Pet, today: string): boolean => pet.lastMeal === today;
export const petStage = (meals: number): PetStage => (meals >= GROW_AT[1] ? 2 : meals >= GROW_AT[0] ? 1 : 0);
/** Meals until the next size, or null when it is fully grown. */
export const mealsToGrow = (meals: number): number | null => {
    const next = GROW_AT.find((n) => n > meals);
    return next === undefined ? null : next - meals;
};
export const cleanPetName = (name: string): string => [...name.trim().replace(/\s+/g, ' ')].slice(0, PET_NAME_MAX).join('');

/** For backup files: drops anything that is not a proper animal. */
export function cleanPets(raw: unknown): Pet[] {
    if (!Array.isArray(raw)) return [];
    const out: Pet[] = [];
    for (const v of raw as Partial<Record<keyof Pet, unknown>>[]) {
        const kind = typeof v?.id === 'string' ? getPetKind(v.id) : undefined;
        if (!kind || out.some((p) => p.id === kind.id) || !isValidDayKey(v.lastMeal)) continue;
        const name = typeof v.name === 'string' ? cleanPetName(v.name) : '';
        out.push({ id: kind.id, name: name || kind.nameZh, meals: Number.isInteger(v.meals) && (v.meals as number) > 0 ? (v.meals as number) : 1, lastMeal: v.lastMeal });
    }
    return out;
}
