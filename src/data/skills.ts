import type { TranslationKey } from '../utils/i18n';

export type UserMode = 'kinder' | 'grade4';

export interface Skill {
    id: string;
    mode: UserMode;
    nameKey: TranslationKey;
    order: number;
    multiplier: number;
    /** Unlock chain / recommendation track. Absent = 'main'. */
    track?: 'main' | 'table' | 'word' | 'unit' | 'play';
    /** Where the topic is taught in the 南一 textbook ('4A-9' = first term, unit 9), revision of earlier years, or beyond the book. */
    book?: `4${'A' | 'B'}-${number}` | 'review' | 'extra';
}

export const skills: Skill[] = [
    { id: 'k_add_5', mode: 'kinder', nameKey: 'skill_k_add_5', order: 1, multiplier: 1.0 },
    { id: 'k_sub_5', mode: 'kinder', nameKey: 'skill_k_sub_5', order: 2, multiplier: 1.0 },
    { id: 'k_plus12', mode: 'kinder', nameKey: 'skill_k_plus12', order: 3, multiplier: 1.0 },
    { id: 'k_doubles', mode: 'kinder', nameKey: 'skill_k_doubles', order: 4, multiplier: 1.1 },
    { id: 'k_make10', mode: 'kinder', nameKey: 'skill_k_make10', order: 5, multiplier: 1.1 },
    { id: 'k_add_10', mode: 'kinder', nameKey: 'skill_k_add_10', order: 6, multiplier: 1.1 },
    { id: 'k_sub_10', mode: 'kinder', nameKey: 'skill_k_sub_10', order: 7, multiplier: 1.1 },
    { id: 'k_family_10', mode: 'kinder', nameKey: 'skill_k_family_10', order: 8, multiplier: 1.2 },
    { id: 'k_near_doubles', mode: 'kinder', nameKey: 'skill_k_near_doubles', order: 9, multiplier: 1.2 },
    { id: 'k_plus89', mode: 'kinder', nameKey: 'skill_k_plus89', order: 10, multiplier: 1.2 },
    { id: 'k_add_11_18', mode: 'kinder', nameKey: 'skill_k_add_11_18', order: 11, multiplier: 1.3 },
    { id: 'k_sub_11_18', mode: 'kinder', nameKey: 'skill_k_sub_11_18', order: 12, multiplier: 1.3 },
    { id: 'k_mixed', mode: 'kinder', nameKey: 'skill_k_mixed', order: 13, multiplier: 1.3 },
    { id: 'g_add_4', mode: 'grade4', nameKey: 'skill_g_add_4', order: 1, multiplier: 1.2, book: 'review' },
    { id: 'g_sub_4', mode: 'grade4', nameKey: 'skill_g_sub_4', order: 2, multiplier: 1.2, book: 'review' },
    { id: 'g_add_6', mode: 'grade4', nameKey: 'skill_g_add_6', order: 3, multiplier: 1.4, book: '4A-1' },
    { id: 'g_sub_6', mode: 'grade4', nameKey: 'skill_g_sub_6', order: 4, multiplier: 1.4, book: '4A-1' },
    { id: 'g_mul_21', mode: 'grade4', nameKey: 'skill_g_mul_21', order: 5, multiplier: 1.3, book: 'review' },
    { id: 'g_mul_32', mode: 'grade4', nameKey: 'skill_g_mul_32', order: 6, multiplier: 1.6, book: '4A-2' },
    { id: 'g_mul_42', mode: 'grade4', nameKey: 'skill_g_mul_42', order: 7, multiplier: 1.8, book: '4A-2' },
    { id: 'g_div_21', mode: 'grade4', nameKey: 'skill_g_div_21', order: 8, multiplier: 1.4, book: 'review' },
    { id: 'g_div_32', mode: 'grade4', nameKey: 'skill_g_div_32', order: 9, multiplier: 1.8, book: '4A-4' },
    { id: 'g_div_41', mode: 'grade4', nameKey: 'skill_g_div_41', order: 10, multiplier: 1.6, book: '4A-4' },
];

/** Kinder skills outside the unlock chain. They never appear in skillsForMode(). */
export const REVIEW_SKILL_ID = 'k_review';
/** Pseudo-skill id of the 60-second blitz (not a Skill: no stars, no coins). */
export const BLITZ_ID = 'k_blitz';

export const specialSkills: Skill[] = [
    { id: REVIEW_SKILL_ID, mode: 'kinder', nameKey: 'skill_k_review', order: 0, multiplier: 1.2 },
];

/** Grade 4 "spot the mistake": checking somebody else's written calculation (outside the unlock chain). */
export const SPOT_SKILL: Skill = { id: 'g_spot', mode: 'grade4', nameKey: 'skill_g_spot', order: 0, multiplier: 1.0 };

/** Grade 4 word problems: five problems per session, so each one pays about double. Own unlock chain, own screen. */
export const wordSkills: Skill[] = [
    { id: 'g_w1', mode: 'grade4', nameKey: 'skill_g_w1', order: 1, multiplier: 2.0, track: 'word' },
    { id: 'g_w2', mode: 'grade4', nameKey: 'skill_g_w2', order: 2, multiplier: 2.0, track: 'word' },
    { id: 'g_w3', mode: 'grade4', nameKey: 'skill_g_w3', order: 3, multiplier: 2.4, track: 'word' },
    { id: 'g_w4', mode: 'grade4', nameKey: 'skill_g_w4', order: 4, multiplier: 2.4, track: 'word' },
];
export const isWordSkill = (id: string): boolean => wordSkills.some((s) => s.id === id);

/** Other grade 4 topics in the order of the 南一 textbook (first term units 6, 8, 9, 10). Each has its own unlock chain. */
export const unitGroups: { id: string; titleKey: TranslationKey; icon: string; skills: Skill[] }[] = [
    { id: 'fraction', titleKey: 'unit_fraction', icon: '🍕', skills: [
        { id: 'g_f1', mode: 'grade4', nameKey: 'skill_g_f1', order: 1, multiplier: 1.1, track: 'unit', book: '4A-6' },
        { id: 'g_f5', mode: 'grade4', nameKey: 'skill_g_f5', order: 2, multiplier: 1.1, track: 'unit', book: '4A-6' },
        { id: 'g_f2', mode: 'grade4', nameKey: 'skill_g_f2', order: 3, multiplier: 1.2, track: 'unit', book: '4B-3' },
        { id: 'g_f3', mode: 'grade4', nameKey: 'skill_g_f3', order: 4, multiplier: 1.3, track: 'unit', book: '4B-3' },
        { id: 'g_f4', mode: 'grade4', nameKey: 'skill_g_f4', order: 5, multiplier: 1.2, track: 'unit', book: '4B-8' },
    ] },
    { id: 'order', titleKey: 'unit_order', icon: '🧮', skills: [
        { id: 'g_o5', mode: 'grade4', nameKey: 'skill_g_o5', order: 1, multiplier: 1.7, track: 'unit', book: '4A-8' },
        { id: 'g_o2', mode: 'grade4', nameKey: 'skill_g_o2', order: 2, multiplier: 1.7, track: 'unit', book: '4A-8' },
        { id: 'g_o1', mode: 'grade4', nameKey: 'skill_g_o1', order: 3, multiplier: 1.7, track: 'unit', book: '4A-8' },
        { id: 'g_o3', mode: 'grade4', nameKey: 'skill_g_o3', order: 4, multiplier: 1.8, track: 'unit', book: 'extra' },
        { id: 'g_o4', mode: 'grade4', nameKey: 'skill_g_o4', order: 5, multiplier: 1.7, track: 'unit', book: 'extra' },
    ] },
    { id: 'decimal', titleKey: 'unit_decimal', icon: '🔹', skills: [
        { id: 'g_dc1', mode: 'grade4', nameKey: 'skill_g_dc1', order: 1, multiplier: 1.0, track: 'unit', book: '4A-9' },
        { id: 'g_dc2', mode: 'grade4', nameKey: 'skill_g_dc2', order: 2, multiplier: 1.0, track: 'unit', book: '4A-9' },
        { id: 'g_dc3', mode: 'grade4', nameKey: 'skill_g_dc3', order: 3, multiplier: 1.2, track: 'unit', book: '4A-9' },
        { id: 'g_dc5', mode: 'grade4', nameKey: 'skill_g_dc5', order: 4, multiplier: 1.1, track: 'unit', book: '4A-9' },
        { id: 'g_dc4', mode: 'grade4', nameKey: 'skill_g_dc4', order: 5, multiplier: 1.3, track: 'unit', book: '4B-6' },
    ] },
    { id: 'measure', titleKey: 'unit_measure', icon: '📏', skills: [
        { id: 'g_u1', mode: 'grade4', nameKey: 'skill_g_u1', order: 1, multiplier: 1.0, track: 'unit', book: '4A-10' },
        { id: 'g_u2', mode: 'grade4', nameKey: 'skill_g_u2', order: 2, multiplier: 1.0, track: 'unit', book: 'review' },
        { id: 'g_u4', mode: 'grade4', nameKey: 'skill_g_u4', order: 3, multiplier: 1.3, track: 'unit', book: '4A-10' },
        { id: 'g_u3', mode: 'grade4', nameKey: 'skill_g_u3', order: 4, multiplier: 1.1, track: 'unit', book: '4B-9' },
        { id: 'g_u5', mode: 'grade4', nameKey: 'skill_g_u5', order: 5, multiplier: 1.3, track: 'unit', book: '4B-9' },
    ] },
];
export const unitSkills: Skill[] = unitGroups.flatMap((g) => g.skills);
export const isUnitSkill = (id: string): boolean => unitSkills.some((s) => s.id === id);
/** Skills where the child picks the order of the steps; the other units fill in boxes. */
export const isOrderSkill = (id: string): boolean => ['g_o5', 'g_o1', 'g_o2', 'g_o3'].includes(id);
/** Spoken levels for children who cannot read yet. Fewer questions than a normal practice, so each pays a little more. */
export const kinderGroups: { id: string; titleKey: TranslationKey; icon: string; skills: Skill[] }[] = [
    { id: 'ten', titleKey: 'play_ten', icon: '🔟', skills: [
        { id: 'kt1', mode: 'kinder', nameKey: 'skill_kt1', order: 1, multiplier: 1.3, track: 'play' },
        { id: 'kt2', mode: 'kinder', nameKey: 'skill_kt2', order: 2, multiplier: 1.3, track: 'play' },
        { id: 'kt3', mode: 'kinder', nameKey: 'skill_kt3', order: 3, multiplier: 1.3, track: 'play' },
        { id: 'kt4', mode: 'kinder', nameKey: 'skill_kt4', order: 4, multiplier: 1.3, track: 'play' },
    ] },
    { id: 'story', titleKey: 'play_story', icon: '📖', skills: [
        { id: 'ks1', mode: 'kinder', nameKey: 'skill_ks1', order: 1, multiplier: 1.5, track: 'play' },
        { id: 'ks2', mode: 'kinder', nameKey: 'skill_ks2', order: 2, multiplier: 1.5, track: 'play' },
        { id: 'ks3', mode: 'kinder', nameKey: 'skill_ks3', order: 3, multiplier: 1.5, track: 'play' },
    ] },
];
export const playSkills: Skill[] = kinderGroups.flatMap((g) => g.skills);
export const isPlaySkill = (id: string): boolean => playSkills.some((s) => s.id === id);

/** The next skill of the same topic. */
export function nextInUnit(id: string): string | undefined {
    const list = [...unitGroups, ...kinderGroups].find((g) => g.skills.some((s) => s.id === id))?.skills ?? [];
    return list[list.findIndex((s) => s.id === id) + 1]?.id;
}

/** Grade 4 times-table ladder (its own sequential track). Never part of skillsForMode(). */
export const tableSkills: Skill[] = [
    { id: 'g_x25', mode: 'grade4', nameKey: 'skill_g_x25', order: 1, multiplier: 1.0, track: 'table' },
    { id: 'g_x34', mode: 'grade4', nameKey: 'skill_g_x34', order: 2, multiplier: 1.1, track: 'table' },
    { id: 'g_x6', mode: 'grade4', nameKey: 'skill_g_x6', order: 3, multiplier: 1.2, track: 'table' },
    { id: 'g_x7', mode: 'grade4', nameKey: 'skill_g_x7', order: 4, multiplier: 1.3, track: 'table' },
    { id: 'g_x8', mode: 'grade4', nameKey: 'skill_g_x8', order: 5, multiplier: 1.3, track: 'table' },
    { id: 'g_x9', mode: 'grade4', nameKey: 'skill_g_x9', order: 6, multiplier: 1.4, track: 'table' },
    { id: 'g_xmix', mode: 'grade4', nameKey: 'skill_g_xmix', order: 7, multiplier: 1.5, track: 'table' },
    { id: 'g_d25', mode: 'grade4', nameKey: 'skill_g_d25', order: 8, multiplier: 1.2, track: 'table' },
    { id: 'g_d34', mode: 'grade4', nameKey: 'skill_g_d34', order: 9, multiplier: 1.3, track: 'table' },
    { id: 'g_d69', mode: 'grade4', nameKey: 'skill_g_d69', order: 10, multiplier: 1.5, track: 'table' },
    { id: 'g_dmix', mode: 'grade4', nameKey: 'skill_g_dmix', order: 11, multiplier: 1.6, track: 'table' },
];

/** Grade 4 daily review of the attempted table facts (pinned on the map, outside the unlock chain). */
export const TABLE_REVIEW_SKILL: Skill = { id: 'g_review', mode: 'grade4', nameKey: 'skill_g_review', order: 0, multiplier: 1.2, track: 'table' };

export const specialTableSkills: Skill[] = [TABLE_REVIEW_SKILL];

export function skillsForTrack(mode: UserMode, track: 'main' | 'table'): Skill[] {
    return track === 'table' ? (mode === 'grade4' ? tableSkills : []) : skillsForMode(mode);
}

export function skillsForMode(mode: UserMode): Skill[] {
    return skills.filter((s) => s.mode === mode).sort((a, b) => a.order - b.order);
}

export function getSkill(id: string): Skill | undefined {
    if (id === SPOT_SKILL.id) return SPOT_SKILL;
    return skills.find((s) => s.id === id) ?? wordSkills.find((s) => s.id === id) ?? unitSkills.find((s) => s.id === id) ?? playSkills.find((s) => s.id === id) ?? specialSkills.find((s) => s.id === id) ?? tableSkills.find((s) => s.id === id) ?? specialTableSkills.find((s) => s.id === id);
}
