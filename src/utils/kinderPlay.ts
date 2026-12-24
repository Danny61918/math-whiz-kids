import { LINES, overTen, stories, type Line, type Story, type StoryKind } from '../data/kinderPlay';
import type { Rng } from './mathEngine';

/** How much help the picture gives: move the balls yourself, look at them, or think first (the picture is covered). */
export type Stage = 'move' | 'look' | 'think';

export interface TenPuzzle {
    type: 'friend' | 'plus';
    a: number;
    b: number;
    answer: number;
    stage: Stage;
    ask: Line;
    result: Line;
}
export interface StoryPuzzle {
    type: 'story';
    story: Story;
    a: number;
    b: number;
    answer: number;
    op: '+' | '-';
    /** The child decides between plus and minus first. */
    chooses: boolean;
    stage: Exclude<Stage, 'move'>;
    ask: Line;
    result: Line;
}
export type Puzzle = TenPuzzle | StoryPuzzle;

export const TEN_COUNT = 6;
export const STORY_COUNT = 5;
/** After this many wrong answers the answer is told, so nobody gets stuck. */
export const MAX_TRIES = 3;

function shuffle<T>(items: readonly T[], rng: Rng): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

const stageAt = (i: number): Stage => (i < 2 ? 'move' : i < 4 ? 'look' : 'think');

const plusPuzzle = ([a, b]: [number, number], stage: Stage): TenPuzzle => ({ type: 'plus', a, b, answer: a + b, stage, ask: LINES.plusAsk(a, b), result: LINES.plus(a, b) });

/** Which kinds of story each level tells. From the second level on they are mixed, so the child has to listen. */
const STORY_MIX: Record<string, StoryKind[]> = {
    ks1: ['join', 'join', 'join', 'join', 'join'],
    ks2: ['take', 'take', 'take', 'join', 'join'],
    ks3: ['compare', 'compare', 'compare', 'join', 'take'],
};

export function buildPlaySession(skillId: string, rng: Rng): Puzzle[] {
    const mix = STORY_MIX[skillId];
    if (mix) {
        const left = shuffle(stories, rng);
        const usedNumbers = new Set<string>();
        // A new kind of story is met first with its picture.
        const kinds = skillId === 'ks1' ? mix : [mix[0], ...shuffle(mix.slice(1), rng)];
        return kinds.map((kind, i) => {
            const story = left.splice(left.findIndex((s) => s.kind === kind), 1)[0];
            const fresh = story.numbers.filter((n) => !usedNumbers.has(n.join()));
            const [a, b] = shuffle(fresh.length > 0 ? fresh : story.numbers, rng)[0];
            usedNumbers.add([a, b].join());
            const op = kind === 'join' ? '+' : '-';
            return {
                type: 'story', story, a, b, op, answer: op === '+' ? a + b : a - b, chooses: skillId !== 'ks1', stage: i < 3 ? 'look' : 'think',
                ask: LINES.story(story, a, b), result: op === '+' ? LINES.plus(a, b) : LINES.minus(a, b),
            };
        });
    }
    if (skillId === 'kt1') {
        // Nearly full buses first.
        const easy = shuffle([6, 7, 8, 9], rng);
        const rest = shuffle([2, 3, 4, 5], rng);
        return [easy[0], easy[1], easy[2], rest[0], rest[1], easy[3]].map((a, i) => ({ type: 'friend', a, b: 10 - a, answer: 10 - a, stage: stageAt(i), ask: LINES.friend(a), result: LINES.plus(a, 10 - a) }));
    }
    if (skillId === 'kt2') return shuffle(overTen[9], rng).slice(0, TEN_COUNT).map((p, i) => plusPuzzle(p, stageAt(i)));
    if (skillId === 'kt3') {
        const eights = shuffle(overTen[8], rng);
        const sevens = shuffle(overTen[7], rng);
        return [eights[0], eights[1], sevens[0], eights[2], sevens[1], eights[3]].map((p, i) => plusPuzzle(p, stageAt(i)));
    }
    // kt4: all in the head; the picture can always be opened.
    return shuffle(Object.values(overTen).flat(), rng).slice(0, TEN_COUNT).map((p) => plusPuzzle(p, 'think'));
}

/** One step more help after a wrong answer. */
export const moreHelp = (puzzle: Puzzle, stage: Stage): Stage => (stage === 'think' ? 'look' : puzzle.type === 'story' ? 'look' : 'move');
