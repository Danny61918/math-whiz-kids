import type { Skill } from '../data/skills';

/** One-time bonus when a fact first reaches the top box (kinder). */
export const FACT_MASTERY_BONUS = 20;

const BASE_COINS = 10;
const HELPED_COINS = 5;

/**
 * Coins for one first-attempt correct answer: fixed for every skill, half when the Help button was used.
 * Speed never pays, so nobody is rewarded for rushing (careless mistakes).
 */
export function questionCoins(skill: Skill, helped = false): number {
    return Math.round((helped ? HELPED_COINS : BASE_COINS) * skill.multiplier);
}

export function sessionBonus(total: number, correctCount: number, totalQuestions: number): number {
    return totalQuestions > 0 && correctCount === totalQuestions ? Math.round(total * 1.2) : total;
}

/** Grade 4: every fifth first-try correct answer in a row. Rewards being careful, never speed. */
export const STEADY_RUN = 5;
export const STEADY_BONUS = 10;

export function steadyBonus(run: number): number {
    return run > 0 && run % STEADY_RUN === 0 ? STEADY_BONUS : 0;
}
