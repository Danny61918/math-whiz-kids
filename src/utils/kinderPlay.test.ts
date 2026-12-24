import { describe, expect, it } from 'vitest';
import { allLines, stories, zhNumber } from '../data/kinderPlay';
import { kinderGroups, playSkills } from '../data/skills';
import { STORY_COUNT, TEN_COUNT, buildPlaySession, moreHelp } from './kinderPlay';
import { mulberry32 } from '../test-rng';
import made from '../../public/voice/lines.json';

const sessions = (id: string) => Array.from({ length: 300 }, (_, seed) => buildPlaySession(id, mulberry32(seed)));

describe('levels for children who cannot read', () => {
    it('every answer is right, by counting again', () => {
        for (const { id } of playSkills) {
            for (const session of sessions(id)) {
                expect(session).toHaveLength(id.startsWith('kt') ? TEN_COUNT : STORY_COUNT);
                for (const p of session) {
                    if (p.type === 'story') {
                        expect(p.answer).toBe(p.story.kind === 'join' ? p.a + p.b : p.a - p.b);
                        expect(p.answer).toBeGreaterThan(0);
                        expect(p.answer).toBeLessThanOrEqual(10);
                        expect(p.ask.en).toContain(String(p.a));
                        expect(p.ask.en).toContain(String(p.b));
                    } else if (p.type === 'friend') expect(p.a + p.answer).toBe(10);
                    else {
                        expect(p.answer).toBe(p.a + p.b);
                        expect(p.answer).toBeGreaterThan(10);
                        expect(p.b).toBeLessThanOrEqual(p.a);
                    }
                }
                expect(new Set(session.map((p) => p.ask.id)).size).toBe(session.length);
            }
        }
    });
    it('goes from moving to looking to thinking, and back one step after a mistake', () => {
        for (const id of ['kt1', 'kt2', 'kt3']) expect(buildPlaySession(id, mulberry32(1)).map((p) => p.stage)).toEqual(['move', 'move', 'look', 'look', 'think', 'think']);
        const [ten] = buildPlaySession('kt4', mulberry32(1));
        expect(ten.stage).toBe('think');
        expect(moreHelp(ten, 'think')).toBe('look');
        expect(moreHelp(ten, 'look')).toBe('move');
        expect(moreHelp(buildPlaySession('ks1', mulberry32(1))[0], 'look')).toBe('look');
    });
    it('mixes plus and minus stories as soon as the child has to choose', () => {
        for (const id of ['ks2', 'ks3']) for (const s of sessions(id)) expect(new Set(s.map((p) => p.type === 'story' && p.op)).size).toBe(2);
        expect(sessions('ks1').flat().every((p) => p.type === 'story' && !p.chooses && p.op === '+')).toBe(true);
    });
    it('opens each group with its first level', () => {
        expect(kinderGroups.map((g) => g.skills.map((s) => s.id))).toEqual([['kt1', 'kt2', 'kt3', 'kt4'], ['ks1', 'ks2', 'ks3']]);
    });
});

describe('spoken sentences', () => {
    const lines = allLines();
    it('are written for speaking: no digits in Chinese, 兩 before a measure word', () => {
        expect(zhNumber(13)).toBe('十三');
        for (const l of lines) {
            expect(l.zh).not.toMatch(/\d/);
            expect(l.zh).not.toMatch(/二[隻輛條顆個片根]/);
            expect(l.en).not.toMatch(/\b1 more\b/);
        }
        expect(new Set(lines.map((l) => l.id)).size).toBe(lines.length);
    });
    it('covers everything a session can say', () => {
        const ids = new Set(lines.map((l) => l.id));
        for (const { id } of playSkills) {
            for (const p of sessions(id).flat()) {
                expect(ids.has(p.ask.id), p.ask.id).toBe(true);
                expect(ids.has(p.result.id), p.result.id).toBe(true);
                if (p.type === 'plus') expect(ids.has(`ten-${p.answer - 10}`)).toBe(true);
            }
        }
        expect(stories.length).toBe(14);
    });
    it('have a recording of exactly this text in both languages', () => {
        expect(made).toEqual(Object.fromEntries(lines.map((l) => [l.id, { zh: l.zh, en: l.en }])));
        const files = Object.keys(import.meta.glob('../../public/voice/*/*.mp3')).map((f) => f.replace('../../public/voice/', '')).sort();
        expect(files).toEqual(lines.flatMap((l) => [`zh/${l.id}.mp3`, `en/${l.id}.mp3`]).sort());
    });
});
