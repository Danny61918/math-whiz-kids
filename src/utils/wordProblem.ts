import { wordTemplates, type Picture, type WordTemplate } from '../data/wordTemplates';
import type { Language } from './i18n';
import type { Rng } from './mathEngine';

export type WordStep = 'ask' | 'know' | 'picture' | 'first' | 'expression' | 'compute' | 'unit';
export const WORD_STEPS: WordStep[] = ['ask', 'know', 'picture', 'first', 'expression', 'compute', 'unit'];
export type StepRecent = Partial<Record<WordStep, boolean[]>>; // latest first-try results, newest last

export interface WordProblem {
    template: string;
    numbers: number[];
    useful: number[];
    /** The story, cut into plain text and tappable numbers. */
    parts: ({ text: string } | { number: number; index: number })[];
    ask: { options: string[]; right: string };
    first?: { options: string[]; right: string };
    picture?: { options: Picture[]; right: Picture };
    expression: { options: string[]; right: string };
    unit: { options: string[]; right: string };
    answer: number;
    say: string;
    /** Names of the two bars in a comparing picture. */
    labels: [string, string] | null;
}

const NAMES = { 'zh-TW': ['小安', '小宇', '小晴', '小樂', '小傑'], en: ['Ann', 'Leo', 'Mia', 'Sam', 'Ben'] };

export function shuffle<T>(items: T[], rng: Rng): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

/** Wrong pictures always mean another operation than the right one, so no two options fit the story. */
export const WRONG_PICTURES: Record<Picture, Picture[]> = {
    join: ['part', 'times'], part: ['join', 'share'], compare: ['join', 'times'], more: ['less', 'times'], less: ['more', 'share'], times: ['join', 'share'], share: ['times', 'part'],
};

export function buildWordProblem(template: WordTemplate, lang: Language, rng: Rng): WordProblem {
    const numbers = template.make(rng);
    const { answer, expressions } = template.solve(numbers);
    const copy = lang === 'en' ? template.en : template.zh;
    const names = shuffle(NAMES[lang], rng);
    const fill = (s: string) => s.replace(/\{(\d|A|B|x)\}/g, (_, k: string) => (k === 'A' ? names[0] : k === 'B' ? names[1] : k === 'x' ? answer.toLocaleString('en-US') : numbers[Number(k)].toLocaleString('en-US')));
    const choice = (options: string[]) => {
        const filled = options.map(fill);
        return { right: filled[0], options: shuffle(filled, rng) };
    };
    return {
        template: template.id,
        numbers,
        useful: template.useful,
        parts: copy.text.split(/(\{\d\})/).filter(Boolean).map((s) => (/^\{\d\}$/.test(s) ? { number: numbers[Number(s[1])], index: Number(s[1]) } : { text: fill(s) })),
        ask: choice(copy.ask),
        first: copy.first ? choice(copy.first) : undefined,
        picture: template.picture ? { right: template.picture, options: shuffle([template.picture, ...WRONG_PICTURES[template.picture]], rng) } : undefined,
        expression: choice(expressions),
        unit: choice(copy.unit),
        answer,
        say: fill(copy.say),
        labels: copy.labels ?? (copy.text.includes('{A}') && copy.text.includes('{B}') ? [names[0], names[1]] : null),
    };
}

export const WORD_COUNT = 5;
export const WORD_SKILL_LEVEL: Record<string, 1 | 2 | 3 | 4> = { g_w1: 1, g_w2: 2, g_w3: 3, g_w4: 4 };

/** Different stories in one session; the level-2 session also gets two plain ones, so "one number is useless" is never a given. */
export function buildWordSession(skillId: string, lang: Language, rng: Rng): WordProblem[] {
    const level = WORD_SKILL_LEVEL[skillId];
    const own = shuffle(wordTemplates.filter((t) => t.level === level), rng);
    const other = shuffle(wordTemplates.filter((t) => (level === 2 ? t.level === 1 : level === 4 && t.level === 3)), rng);
    const list = level === 2 ? [...own.slice(0, 3), ...other.slice(0, 2)] : [...own, ...other].slice(0, WORD_COUNT);
    return shuffle(list, rng).map((t) => buildWordProblem(t, lang, rng));
}

const FADE_WINDOW = 8;
const FADE_RIGHT = 7;

/** A thinking step is dropped once it nearly always goes right. Writing the expression, computing and the unit always stay. */
export function isFaded(step: WordStep, recent: StepRecent): boolean {
    if (step === 'expression' || step === 'compute' || step === 'unit') return false;
    const last = (recent[step] ?? []).slice(-FADE_WINDOW);
    return last.length >= FADE_WINDOW && last.filter(Boolean).length >= FADE_RIGHT;
}

/** Steps for one problem. The first problem of a session is always complete, so faded steps are not forgotten. */
export function stepsFor(problem: WordProblem, level: number, position: number, recent: StepRecent): WordStep[] {
    return WORD_STEPS.filter((step) => {
        if (step === 'know' && level === 1) return false; // every number matters there
        if (step === 'picture' && !problem.picture) return false;
        if (step === 'first' && !problem.first) return false;
        return position === 0 || !isFaded(step, recent);
    });
}

