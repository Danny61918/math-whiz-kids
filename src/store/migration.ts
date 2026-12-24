import type { Language, SkillStats, UserProfile } from './useGameStore';
import type { Stars } from '../utils/stars';
import { dayKey, isValidDayKey } from '../utils/streak';
import { parseFactKey } from '../data/facts';
import { parseTableKey } from '../data/tableFacts';
import type { FactStats } from '../utils/factProgress';
import { STARTER_BLOCKS } from '../data/blocks';

type V4Keys = 'facts' | 'chartClaims' | 'blitzBest' | 'blitzBestDay';
type V5Keys = 'blocks' | 'world';
type UserProfileV5 = Omit<UserProfile, 'mistakes' | 'wordSteps' | 'history' | 'theme' | 'missions' | 'pets'>;
type UserProfileV4 = Omit<UserProfileV5, V5Keys>;
type UserProfileV3 = Omit<UserProfileV4, V4Keys>;
type V3Keys = 'stars' | 'cards' | 'tickets' | 'pity' | 'streak' | 'dailyBonusDay' | 'totalSessions';
type UserProfileV2 = Omit<UserProfileV3, V3Keys>;

interface MigratedState {
    users: Record<string, UserProfileV2>;
    currentUserId: string | null;
}

interface MigratedStateV3 {
    users: Record<string, UserProfileV3>;
    currentUserId: string | null;
}

interface MigratedStateV4 {
    users: Record<string, UserProfileV4>;
    currentUserId: string | null;
}

interface MigratedStateV5 {
    users: Record<string, UserProfileV5>;
    currentUserId: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toLanguage(value: unknown): Language {
    return value === 'en' || value === 'zh-TW' ? value : 'zh-TW';
}

/** v1 stored the literal string 'default-avatar'; v2 expects an emoji. Keep emoji-like values, otherwise use a default. */
function toAvatar(value: unknown): string {
    return typeof value === 'string' && value.length > 0 && [...value].length <= 4 && [...value].every((ch) => (ch.codePointAt(0) ?? 0) > 127) ? value : '🦊';
}

/** Pure migration of a v1 (farm era) save to the v2 shape. Never throws. */
export function migrateV1ToV2(persisted: unknown): MigratedState {
    const old = isRecord(persisted) ? persisted : {};
    const language = toLanguage(old.language);
    const users: Record<string, UserProfileV2> = {};

    if (isRecord(old.users)) {
        for (const [key, raw] of Object.entries(old.users)) {
            if (!isRecord(raw)) continue;
            const id = typeof raw.id === 'string' && raw.id ? raw.id : key;
            const coins = typeof raw.coins === 'number' && Number.isFinite(raw.coins) && raw.coins > 0 ? raw.coins : 0;
            users[id] = {
                id,
                name: typeof raw.name === 'string' ? raw.name : '',
                avatar: toAvatar(raw.avatar),
                mode: 'grade4',
                language,
                coins,
                skills: {},
            };
        }
    }

    const currentUserId =
        typeof old.currentUserId === 'string' && old.currentUserId in users ? old.currentUserId : null;
    return { users, currentUserId };
}

function num(value: unknown, fallback = 0): number {
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function nonNegInt(value: unknown): number {
    return Math.max(0, Math.floor(num(value)));
}

/** A real calendar date that is not in the future, else null. */
function dayOrNull(value: unknown, today: string): string | null {
    return isValidDayKey(value) && value <= today ? value : null;
}

function cleanSkills(raw: unknown): Record<string, SkillStats> {
    const out: Record<string, SkillStats> = {};
    if (!isRecord(raw)) return out;
    for (const [id, value] of Object.entries(raw)) {
        if (!isRecord(value)) continue;
        out[id] = {
            attempts: nonNegInt(value.attempts),
            correct: nonNegInt(value.correct),
            recent: Array.isArray(value.recent) ? value.recent.filter((r): r is boolean => typeof r === 'boolean').slice(-10) : [],
            avgTimeMs: Math.max(0, num(value.avgTimeMs)),
            lastPlayedAt: num(value.lastPlayedAt),
        };
    }
    return out;
}

/**
 * Pure migration of a v2 save to v3: adds stars/cards/tickets/pity/streak/dailyBonusDay/totalSessions.
 * Skills that already have attempts get 1 star so existing progress stays unlocked.
 * Repairs bad fields and never throws; running it on v3 data keeps valid values.
 */
export function migrateV2ToV3(persisted: unknown, today: string = dayKey(new Date())): MigratedStateV3 {
    const old = isRecord(persisted) ? persisted : {};
    const users: Record<string, UserProfileV3> = {};

    if (isRecord(old.users)) {
        for (const [key, raw] of Object.entries(old.users)) {
            if (!isRecord(raw)) continue;
            const id = typeof raw.id === 'string' && raw.id ? raw.id : key;
            const skills = cleanSkills(raw.skills);

            const stars: Record<string, Stars> = {};
            if (isRecord(raw.stars)) {
                for (const [skillId, v] of Object.entries(raw.stars)) {
                    if (v === 1 || v === 2 || v === 3) stars[skillId] = v;
                }
            }
            for (const [skillId, stats] of Object.entries(skills)) {
                if (stats.attempts > 0 && !stars[skillId]) stars[skillId] = 1;
            }

            const cards: Record<string, number> = {};
            if (isRecord(raw.cards)) {
                for (const [cardId, n] of Object.entries(raw.cards)) {
                    if (nonNegInt(n) > 0) cards[cardId] = nonNegInt(n);
                }
            }

            const streakRaw = isRecord(raw.streak) ? raw.streak : {};
            const count = nonNegInt(streakRaw.count);

            users[id] = {
                id,
                name: typeof raw.name === 'string' ? raw.name : '',
                avatar: typeof raw.avatar === 'string' && raw.avatar ? raw.avatar : '🙂',
                mode: raw.mode === 'kinder' ? 'kinder' : 'grade4',
                language: toLanguage(raw.language),
                coins: Math.max(0, num(raw.coins)),
                skills,
                stars,
                cards,
                tickets: nonNegInt(raw.tickets),
                pity: nonNegInt(raw.pity),
                streak: { count, best: Math.max(count, nonNegInt(streakRaw.best)), lastDay: dayOrNull(streakRaw.lastDay, today) },
                dailyBonusDay: dayOrNull(raw.dailyBonusDay, today),
                totalSessions: nonNegInt(raw.totalSessions),
            };
        }
    }

    const currentUserId =
        typeof old.currentUserId === 'string' && old.currentUserId in users ? old.currentUserId : null;
    return { users, currentUserId };
}

function cleanFacts(raw: unknown, today: string): Record<string, FactStats> {
    const out: Record<string, FactStats> = {};
    if (!isRecord(raw)) return out;
    for (const [key, value] of Object.entries(raw)) {
        if ((!parseFactKey(key) && !parseTableKey(key)) || !isRecord(value)) continue;
        const box = Math.min(5, nonNegInt(value.box)) as FactStats['box'];
        const bestMs = typeof value.bestMs === 'number' && Number.isFinite(value.bestMs) && value.bestMs > 0 ? value.bestMs : null;
        const stats: FactStats = {
            box,
            attempts: nonNegInt(value.attempts),
            correct: nonNegInt(value.correct),
            lastSeenDay: dayOrNull(value.lastSeenDay, today),
            lastUpDay: dayOrNull(value.lastUpDay, today),
            bestMs,
        };
        if (value.lastWrong === true) stats.lastWrong = true;
        if (value.paid5 === true) stats.paid5 = true;
        out[key] = stats;
    }
    return out;
}

/** Old kinder skill ids that were renamed when the ladder was rebuilt. */
const RENAMED_SKILLS: Record<string, string> = { k_add_20: 'k_add_11_18', k_sub_20: 'k_sub_11_18' };

function renameStars(stars: Record<string, Stars>): Record<string, Stars> {
    const out: Record<string, Stars> = { ...stars };
    for (const [oldId, newId] of Object.entries(RENAMED_SKILLS)) {
        if (!(oldId in out)) continue;
        out[newId] = Math.max(out[newId] ?? 0, out[oldId]) as Stars;
        delete out[oldId];
    }
    return out;
}

/**
 * Pure migration of a v3 save to v4: adds facts/chartClaims/blitzBest/blitzBestDay and renames the
 * stars of k_add_20/k_sub_20 to k_add_11_18/k_sub_11_18 (keeping the larger). Repairs bad fields,
 * never throws, and keeps valid v4 values when run again.
 */
export function migrateV3ToV4(persisted: unknown, today: string = dayKey(new Date())): MigratedStateV4 {
    const base = migrateV2ToV3(persisted, today);
    const old = isRecord(persisted) ? persisted : {};
    const users: Record<string, UserProfileV4> = {};

    for (const [key, v3] of Object.entries(base.users)) {
        const rawUsers = isRecord(old.users) ? old.users : {};
        const found = Object.entries(rawUsers).find(([k, r]) => isRecord(r) && (typeof r.id === 'string' && r.id ? r.id : k) === key);
        const raw = found && isRecord(found[1]) ? found[1] : {};
        const claims = Array.isArray(raw.chartClaims)
            ? [...new Set(raw.chartClaims.filter((c): c is string => typeof c === 'string'))]
            : [];
        users[key] = {
            ...v3,
            stars: renameStars(v3.stars),
            facts: cleanFacts(raw.facts, today),
            chartClaims: claims,
            blitzBest: nonNegInt(raw.blitzBest),
            blitzBestDay: dayOrNull(raw.blitzBestDay, today),
        };
    }
    return { users, currentUserId: base.currentUserId };
}

/** Pure migration of a v4 save to v5: everybody gets the starter blocks and an empty island. Never throws. */
export function migrateV4ToV5(persisted: unknown, today: string = dayKey(new Date())): MigratedStateV5 {
    const base = migrateV3ToV4(persisted, today);
    const users: Record<string, UserProfileV5> = {};
    for (const [id, user] of Object.entries(base.users)) users[id] = { ...user, blocks: { ...STARTER_BLOCKS }, world: [] };
    return { users, currentUserId: base.currentUserId };
}

/** Adds new fields to every user and keeps everything else as is. */
function addFields(persisted: unknown, fields: () => Record<string, unknown>): unknown {
    if (!isRecord(persisted) || !isRecord(persisted.users)) return { users: {}, currentUserId: null };
    const users = Object.fromEntries(Object.entries(persisted.users).map(([id, user]) => [id, isRecord(user) ? { ...user, ...fields() } : user]));
    return { ...persisted, users };
}

/** v5 -> v6: the empty mistake log. */
export const migrateV5ToV6 = (persisted: unknown): unknown => addFields(persisted, () => ({ mistakes: [] }));

/** v6 -> v7: word-problem steps, daily history, island theme and building missions. */
export const migrateV6ToV7 = (persisted: unknown): unknown => addFields(persisted, () => ({ wordSteps: {}, history: {}, theme: 'meadow', missions: [] }));

/** v7 -> v8: animals on the island. */
export const migrateV7ToV8 = (persisted: unknown): unknown => addFields(persisted, () => ({ pets: [] }));

export const SAVE_VERSION = 8;

/** Brings a save of any older version up to date. */
export function migrateSave(persisted: unknown, version: number): unknown {
    let state: unknown = persisted;
    if (version < 2) state = migrateV1ToV2(state);
    if (version < 3) state = migrateV2ToV3(state);
    if (version < 4) state = migrateV3ToV4(state);
    if (version < 5) state = migrateV4ToV5(state);
    if (version < 6) state = migrateV5ToV6(state);
    if (version < 7) state = migrateV6ToV7(state);
    if (version < 8) state = migrateV7ToV8(state);
    return state;
}
