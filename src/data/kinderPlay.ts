/**
 * Levels for children who cannot read yet: every sentence is spoken (Chinese or English) and shown as short English.
 * All sentences live here. `scripts/make_voice.py` turns them into files in public/voice; a test checks none is missing.
 */
export type VoiceLang = 'zh' | 'en';
export interface Line {
    id: string; // file name
    zh: string;
    en: string;
}

const ZH = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
/** 13 → 十三 */
export const zhNumber = (n: number): string => (n <= 10 ? ZH[n] : `十${ZH[n - 10]}`);
/** In front of a measure word two is 兩. */
const many = (n: number): string => (n === 2 ? '兩' : zhNumber(n));

export type StoryKind = 'join' | 'take' | 'compare';
export interface Story {
    id: string;
    kind: StoryKind;
    /** What is counted. */
    item: string;
    /** Who owns the two rows (comparing). */
    owners?: [string, string];
    numbers: [number, number][];
    zh: (a: string, b: string) => string;
    en: (a: number, b: number) => string;
}

const JOIN: [number, number][] = [[3, 2], [4, 3], [5, 3], [6, 2]];
const TAKE: [number, number][] = [[5, 2], [7, 3], [8, 5], [10, 4]];
const COMPARE: [number, number][] = [[5, 3], [6, 2], [8, 5], [9, 6]];

export const stories: Story[] = [
    { id: 'chicks', kind: 'join', item: '🐥', numbers: JOIN, zh: (a, b) => `草地上有${a}隻小雞，又來了${b}隻，現在有幾隻？`, en: (a, b) => `There are ${a} chicks. ${b} more come. How many now?` },
    { id: 'cars', kind: 'join', item: '🚗', numbers: JOIN, zh: (a, b) => `停車場有${a}輛車，又開來${b}輛，現在有幾輛？`, en: (a, b) => `There are ${a} cars. ${b} more come. How many now?` },
    { id: 'fish', kind: 'join', item: '🐟', numbers: JOIN, zh: (a, b) => `水裡有${a}條魚，又游來${b}條，現在有幾條？`, en: (a, b) => `There are ${a} fish. ${b} more come. How many now?` },
    { id: 'apples', kind: 'join', item: '🍎', numbers: JOIN, zh: (a, b) => `籃子裡有${a}顆蘋果，又放進${b}顆，現在有幾顆？`, en: (a, b) => `There are ${a} apples. Put in ${b} more. How many now?` },
    { id: 'cats', kind: 'join', item: '🐱', numbers: JOIN, zh: (a, b) => `家裡有${a}隻小貓，又來了${b}隻，現在有幾隻？`, en: (a, b) => `There are ${a} cats. ${b} more come. How many now?` },
    { id: 'candies', kind: 'take', item: '🍬', numbers: TAKE, zh: (a, b) => `盒子裡有${a}顆糖果，吃掉${b}顆，還剩幾顆？`, en: (a, b) => `There are ${a} candies. We eat ${b}. How many are left?` },
    { id: 'birds', kind: 'take', item: '🐦', numbers: TAKE, zh: (a, b) => `樹上有${a}隻小鳥，飛走${b}隻，還剩幾隻？`, en: (a, b) => `There are ${a} birds. ${b} fly away. How many are left?` },
    { id: 'balloons', kind: 'take', item: '🎈', numbers: TAKE, zh: (a, b) => `小熊有${a}個氣球，飛走${b}個，還剩幾個？`, en: (a, b) => `There are ${a} balloons. ${b} fly away. How many are left?` },
    { id: 'cookies', kind: 'take', item: '🍪', numbers: TAKE, zh: (a, b) => `盤子裡有${a}片餅乾，吃掉${b}片，還剩幾片？`, en: (a, b) => `There are ${a} cookies. We eat ${b}. How many are left?` },
    { id: 'frogs', kind: 'take', item: '🐸', numbers: TAKE, zh: (a, b) => `池塘邊有${a}隻青蛙，跳走${b}隻，還剩幾隻？`, en: (a, b) => `There are ${a} frogs. ${b} jump away. How many are left?` },
    { id: 'cat-fish', kind: 'compare', item: '🐟', owners: ['🐱', '🐰'], numbers: COMPARE, zh: (a, b) => `小貓有${a}條魚，兔子有${b}條，小貓多幾條？`, en: (a, b) => `Cat has ${a} fish. Bunny has ${b}. How many more does Cat have?` },
    { id: 'dog-bones', kind: 'compare', item: '🦴', owners: ['🐶', '🦊'], numbers: COMPARE, zh: (a, b) => `小狗有${a}根骨頭，狐狸有${b}根，小狗多幾根？`, en: (a, b) => `Dog has ${a} bones. Fox has ${b}. How many more does Dog have?` },
    { id: 'bear-apples', kind: 'compare', item: '🍎', owners: ['🐻', '🐷'], numbers: COMPARE, zh: (a, b) => `小熊有${a}顆蘋果，小豬有${b}顆，小熊多幾顆？`, en: (a, b) => `Bear has ${a} apples. Pig has ${b}. How many more does Bear have?` },
    { id: 'monkey-bananas', kind: 'compare', item: '🍌', owners: ['🐵', '🐼'], numbers: COMPARE, zh: (a, b) => `猴子有${a}根香蕉，熊貓有${b}根，猴子多幾根？`, en: (a, b) => `Monkey has ${a} bananas. Panda has ${b}. How many more does Monkey have?` },
];

/** Pairs a + b that go over ten, the bigger number first. */
export const overTen: Record<number, [number, number][]> = Object.fromEntries(
    [9, 8, 7, 6].map((a) => [a, Array.from({ length: a }, (_, i) => a - i).filter((b) => a + b > 10).map((b): [number, number] => [a, b])]),
);

export const LINES = {
    friend: (a: number): Line => ({ id: `friend-${a}`, zh: `公車上有${many(a)}個人，再來幾個，就有十個？`, en: `There are ${a} on the bus. How many more to make 10?` }),
    plusAsk: (a: number, b: number): Line => ({ id: `ask-${a}-${b}`, zh: `${zhNumber(a)}加${zhNumber(b)}，是多少？`, en: `What is ${a} plus ${b}?` }),
    ten: (rest: number): Line => ({ id: `ten-${rest}`, zh: `十加${zhNumber(rest)}，是多少？`, en: `What is 10 plus ${rest}?` }),
    plus: (a: number, b: number): Line => ({ id: `plus-${a}-${b}`, zh: `${zhNumber(a)}加${zhNumber(b)}，等於${zhNumber(a + b)}。`, en: `${a} plus ${b} is ${a + b}.` }),
    minus: (a: number, b: number): Line => ({ id: `minus-${a}-${b}`, zh: `${zhNumber(a)}減${zhNumber(b)}，等於${zhNumber(a - b)}。`, en: `${a} minus ${b} is ${a - b}.` }),
    story: (s: Story, a: number, b: number): Line => ({ id: `${s.id}-${a}-${b}`, zh: s.zh(many(a), many(b)), en: s.en(a, b) }),
    seats: { id: 'seats', zh: '點空的座位，請大家上車。', en: 'Tap the empty seats.' },
    move: { id: 'move', zh: '點藍色的球，把十格填滿。', en: 'Tap the blue balls. Fill the ten.' },
    choose: { id: 'choose', zh: '要用加的，還是用減的？', en: 'Plus or minus?' },
    hintJoin: { id: 'hint-join', zh: '又有新的來了，會變多，要用加的。', en: 'More come. We add.' },
    hintTake: { id: 'hint-take', zh: '有一些不見了，會變少，要用減的。', en: 'Some go away. We take away.' },
    hintCompare: { id: 'hint-compare', zh: '一個對一個排好，看看多出來幾個。要用減的。', en: 'Match them. What is left over? We take away.' },
    again: { id: 'again', zh: '看看圖，再試一次。', en: 'Look at the picture. Try again.' },
    good: { id: 'good', zh: '答對了，好棒！', en: 'Yes! Well done!' },
} as const;

/** Every sentence the levels can say. */
export function allLines(): Line[] {
    const out = new Map<string, Line>();
    const add = (line: Line) => out.set(line.id, line);
    for (let a = 2; a <= 9; a++) [LINES.friend(a), LINES.plus(a, 10 - a), LINES.ten(a)].forEach(add);
    add(LINES.ten(1));
    for (const [a, b] of Object.values(overTen).flat()) [LINES.plusAsk(a, b), LINES.plus(a, b)].forEach(add);
    for (const s of stories) {
        for (const [a, b] of s.numbers) [LINES.story(s, a, b), s.kind === 'join' ? LINES.plus(a, b) : LINES.minus(a, b)].forEach(add);
    }
    [LINES.seats, LINES.move, LINES.choose, LINES.hintJoin, LINES.hintTake, LINES.hintCompare, LINES.again, LINES.good].forEach(add);
    return [...out.values()];
}
