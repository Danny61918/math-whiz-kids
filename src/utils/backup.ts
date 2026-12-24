import { SAVE_VERSION, migrateSave } from '../store/migration';
import type { UserProfile } from '../store/useGameStore';
import { cleanOwned, cleanWorld } from './blockWorld';
import { MISTAKE_KINDS } from './mistakes';
import { cleanPets } from './pets';

const APP = 'math-whiz-kids';
/** Where the progress from before the last import is kept, so an import can be taken back. */
export const BEFORE_IMPORT_KEY = 'math-whiz-kids-before-import';

export interface SavedState {
    users: Record<string, UserProfile>;
    currentUserId: string | null;
}

export type BackupResult = { ok: true; state: SavedState } | { ok: false; reason: 'bad' | 'newer' };

export function makeBackup(state: SavedState, now: Date = new Date()): string {
    return JSON.stringify({ app: APP, version: SAVE_VERSION, savedAt: now.toISOString(), state: { users: state.users, currentUserId: state.currentUserId } });
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isText = (v: unknown): v is string => typeof v === 'string';
const isDay = (v: unknown) => v === null || isText(v);
const everyValue = (v: unknown, test: (x: unknown) => boolean) => isRecord(v) && Object.values(v).every(test);
const isResults = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === 'boolean');

const isSkill = (v: unknown) => isRecord(v) && [v.attempts, v.correct, v.avgTimeMs, v.lastPlayedAt].every(isCount) && isResults(v.recent);
const isFact = (v: unknown) => isRecord(v) && [v.box, v.attempts, v.correct].every(isCount) && (v.box as number) <= 5 && isDay(v.lastSeenDay) && isDay(v.lastUpDay) && (v.bestMs === null || isCount(v.bestMs));
const isMistake = (v: unknown) =>
    isRecord(v) && isCount(v.id) && isText(v.day) && isText(v.operator) && isCount(v.answer) && isCount(v.given) &&
    [v.left, v.right, v.result].every((n) => n === null || isCount(n)) && MISTAKE_KINDS.some((k) => k === v.kind) && ['missed', 'fixed', 'nudged'].some((o) => o === v.outcome);

function isUser(u: unknown): u is UserProfile {
    return (
        isRecord(u) && isText(u.id) && isText(u.name) && isText(u.avatar) &&
        (u.mode === 'kinder' || u.mode === 'grade4') && (u.language === 'en' || u.language === 'zh-TW') &&
        [u.coins, u.tickets, u.pity, u.totalSessions, u.blitzBest].every(isCount) &&
        everyValue(u.skills, isSkill) && everyValue(u.stars, (n) => isCount(n) && n <= 3) && everyValue(u.cards, isCount) && everyValue(u.facts, isFact) &&
        isRecord(u.streak) && isCount(u.streak.count) && isCount(u.streak.best) && isDay(u.streak.lastDay) &&
        isDay(u.dailyBonusDay) && isDay(u.blitzBestDay) &&
        Array.isArray(u.chartClaims) && u.chartClaims.every(isText) &&
        isRecord(u.blocks) && Array.isArray(u.world) &&
        Array.isArray(u.mistakes) && u.mistakes.every(isMistake) &&
        everyValue(u.wordSteps, (s) => everyValue(s, isResults)) &&
        everyValue(u.history, (d) => isRecord(d) && isCount(d.answered) && isCount(d.correct)) &&
        isText(u.theme) && Array.isArray(u.missions) && u.missions.every(isText) &&
        Array.isArray(u.pets)
    );
}

/** Reads a backup file. Older saves are upgraded from their own version; anything odd is refused as a whole. Never throws. */
export function readBackup(text: string): BackupResult {
    const bad: BackupResult = { ok: false, reason: 'bad' };
    try {
        const file: unknown = JSON.parse(text);
        if (!isRecord(file) || file.app !== APP || !Number.isInteger(file.version) || (file.version as number) < 1) return bad;
        if ((file.version as number) > SAVE_VERSION) return { ok: false, reason: 'newer' };
        const state = migrateSave(file.state, file.version as number);
        if (!isRecord(state) || !isRecord(state.users)) return bad;
        const entries = Object.entries(state.users);
        const users: Record<string, UserProfile> = {};
        for (const [id, user] of entries) {
            if (!isUser(user) || user.id !== id) return bad;
            const blocks = cleanOwned(user.blocks);
            users[id] = { ...user, blocks, world: cleanWorld(user.world, blocks), pets: cleanPets(user.pets) };
        }
        if (entries.length === 0) return bad;
        const current = state.currentUserId;
        return { ok: true, state: { users, currentUserId: isText(current) && current in users ? current : entries[0][0] } };
    } catch {
        return bad;
    }
}
