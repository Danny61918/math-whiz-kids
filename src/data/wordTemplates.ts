import type { Rng } from '../utils/mathEngine';

/** Bar-model pictures. Pictures that would fit the same story are never offered together (see wordProblem.ts). */
export type Picture = 'join' | 'part' | 'compare' | 'more' | 'less' | 'times' | 'share';
/** The right choice first, then the wrong ones. */
export type Choices = [string, string, string];

export interface WordText {
    text: string; // {0} {1} {2} = numbers, {A} {B} = names
    ask: Choices;
    unit: Choices;
    say: string; // full answer sentence, {x} = the answer
    labels?: [string, string]; // names of the two bars in a comparing picture; {A} and {B} when the story has both
    first?: Choices; // two-step problems: what to work out first
}

export interface WordTemplate {
    id: string;
    level: 1 | 2 | 3 | 4;
    picture?: Picture; // one-step problems
    make: (rng: Rng) => number[];
    useful: number[]; // indexes of the numbers that matter
    /** The right expression first. */
    solve: (n: number[]) => { answer: number; expressions: string[] };
    zh: WordText;
    en: WordText;
}

const int = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
const plus = (a: number, b: number) => ({ answer: a + b, expressions: [`${a} + ${b}`, `${a} × ${b}`, `${Math.max(a, b)} − ${Math.min(a, b)}`] });
const minus = (a: number, b: number) => ({ answer: a - b, expressions: [`${a} − ${b}`, `${a} + ${b}`, `${a} × ${b}`] });
const times = (a: number, b: number) => ({ answer: a * b, expressions: [`${a} × ${b}`, `${a} + ${b}`, `${a} ÷ ${b}`] });
const over = (a: number, b: number) => ({ answer: a / b, expressions: [`${a} ÷ ${b}`, `${a} × ${b}`, `${a} − ${b}`] });

export const wordTemplates: WordTemplate[] = [
    // ---------- 1: one step ----------
    {
        id: 'books', level: 1, picture: 'join', useful: [0, 1], make: (r) => [int(r, 126, 489), int(r, 135, 478)], solve: ([a, b]) => plus(a, b),
        zh: { text: '圖書館有 {0} 本故事書和 {1} 本科學書，這兩種書一共有幾本？', ask: ['兩種書合起來有幾本', '兩種書相差幾本', '每個人可以借幾本'], unit: ['本', '個', '元'], say: '一共有 {x} 本書' },
        en: { text: 'A library has {0} story books and {1} science books. How many books are there altogether?', ask: ['How many books of both kinds', 'The difference between the two kinds', 'How many books each person borrows'], unit: ['books', 'people', 'dollars'], say: 'There are {x} books altogether' },
    },
    {
        id: 'orchard', level: 1, picture: 'part', useful: [0, 1], make: (r) => { const a = int(r, 420, 960); return [a, int(r, 125, a - 110)]; }, solve: ([a, b]) => minus(a, b),
        zh: { text: '果園採收了 {0} 顆蘋果，已經賣掉 {1} 顆，還剩下幾顆？', ask: ['還沒賣掉的蘋果有幾顆', '賣掉的蘋果有幾顆', '一共採收了幾顆'], unit: ['顆', '箱', '元'], say: '還剩下 {x} 顆蘋果' },
        en: { text: 'An orchard picked {0} apples and sold {1} of them. How many apples are left?', ask: ['How many apples are not sold yet', 'How many apples were sold', 'How many apples were picked'], unit: ['apples', 'boxes', 'dollars'], say: '{x} apples are left' },
    },
    {
        id: 'rope', level: 1, picture: 'compare', useful: [0, 1], make: (r) => { const b = int(r, 86, 175); return [b + int(r, 18, 85), b]; }, solve: ([a, b]) => minus(a, b),
        zh: { text: '{A}跳繩跳了 {0} 下，{B}跳了 {1} 下，{A}比{B}多跳幾下？', ask: ['兩個人相差幾下', '兩個人一共跳幾下', '{B}跳了幾下'], unit: ['下', '分鐘', '公尺'], say: '{A}比{B}多跳 {x} 下' },
        en: { text: '{A} skipped rope {0} times and {B} skipped {1} times. How many more times did {A} skip than {B}?', ask: ['The difference between them', 'How many skips altogether', "{B}'s number of skips"], unit: ['times', 'minutes', 'metres'], say: '{A} skipped {x} more times' },
    },
    {
        id: 'pencils', level: 1, picture: 'times', useful: [0, 1], make: (r) => [int(r, 12, 48), int(r, 4, 9)], solve: ([a, b]) => times(a, b),
        zh: { text: '一盒鉛筆有 {0} 枝，買了 {1} 盒，一共有幾枝鉛筆？', ask: ['全部的鉛筆有幾枝', '一盒鉛筆有幾枝', '買了幾盒鉛筆'], unit: ['枝', '盒', '元'], say: '一共有 {x} 枝鉛筆' },
        en: { text: 'A box holds {0} pencils. We buy {1} boxes. How many pencils is that altogether?', ask: ['How many pencils in all the boxes', 'How many pencils in one box', 'How many boxes'], unit: ['pencils', 'boxes', 'dollars'], say: 'There are {x} pencils' },
    },
    {
        id: 'stickers', level: 1, picture: 'times', useful: [0, 1], make: (r) => [int(r, 23, 78), int(r, 3, 6)], solve: ([a, b]) => times(a, b),
        zh: { text: '{A}有 {0} 張貼紙，{B}的貼紙是{A}的 {1} 倍，{B}有幾張貼紙？', ask: ['{B}的貼紙有幾張', '{A}的貼紙有幾張', '兩個人相差幾張'], unit: ['張', '倍', '個人'], say: '{B}有 {x} 張貼紙' },
        en: { text: '{A} has {0} stickers. {B} has {1} times as many. How many stickers does {B} have?', ask: ["{B}'s stickers", "{A}'s stickers", 'The difference between them'], unit: ['stickers', 'times', 'people'], say: '{B} has {x} stickers' },
    },
    {
        id: 'coins', level: 1, picture: 'share', useful: [0, 1], make: (r) => { const n = int(r, 3, 8); return [n * int(r, 24, 95), n]; }, solve: ([a, b]) => over(a, b),
        zh: { text: '{0} 元平分給 {1} 個人，每個人可以分到幾元？', ask: ['一個人分到幾元', '一共有幾元', '有幾個人'], unit: ['元', '個人', '張'], say: '每個人分到 {x} 元' },
        en: { text: '{0} dollars are shared equally by {1} people. How many dollars does each person get?', ask: ['How much one person gets', 'How much money there is', 'How many people there are'], unit: ['dollars', 'people', 'cards'], say: 'Each person gets {x} dollars' },
    },
    {
        id: 'moremarbles', level: 1, picture: 'more', useful: [0, 1], make: (r) => [int(r, 145, 380), int(r, 28, 96)], solve: ([a, b]) => plus(a, b),
        zh: { text: '{A}有 {0} 顆彈珠，{B}比{A}多 {1} 顆，{B}有幾顆彈珠？', ask: ['{B}的彈珠有幾顆', '{B}比{A}多幾顆', '兩個人一共有幾顆'], unit: ['顆', '個人', '元'], say: '{B}有 {x} 顆彈珠' },
        en: { text: '{A} has {0} marbles. {B} has {1} more than {A}. How many marbles does {B} have?', ask: ["{B}'s marbles", 'How many more {B} has', 'The marbles of both together'], unit: ['marbles', 'people', 'dollars'], say: '{B} has {x} marbles' },
    },
    {
        // The trap: the story says "more", but the answer needs a subtraction.
        id: 'trap', level: 1, picture: 'less', useful: [0, 1], make: (r) => [int(r, 185, 420), int(r, 27, 95)], solve: ([a, b]) => minus(a, b),
        zh: { text: '{A}存了 {0} 元，{A}比{B}多存 {1} 元，{B}存了幾元？', ask: ['{B}存了幾元', '{A}存了幾元', '兩個人一共存了幾元'], unit: ['元', '天', '個人'], say: '{B}存了 {x} 元' },
        en: { text: '{A} saved {0} dollars. That is {1} dollars more than {B}. How much did {B} save?', ask: ["{B}'s savings", "{A}'s savings", 'The savings of both together'], unit: ['dollars', 'days', 'people'], say: '{B} saved {x} dollars' },
    },
    // ---------- 2: one step with a number that does not matter ----------
    {
        id: 'busstop', level: 2, picture: 'join', useful: [1, 2], make: (r) => [int(r, 7, 9), int(r, 118, 365), int(r, 124, 358)], solve: ([, a, b]) => plus(a, b),
        zh: { text: '早上 {0} 點，動物園來了 {1} 個大人和 {2} 個小孩，一共來了幾個人？', ask: ['大人和小孩合起來有幾個人', '動物園幾點開門', '大人和小孩相差幾個人'], unit: ['個人', '點', '元'], say: '一共來了 {x} 個人' },
        en: { text: "At {0} o'clock, {1} adults and {2} children came to the zoo. How many people came altogether?", ask: ['Adults and children together', 'When the zoo opens', 'The difference between adults and children'], unit: ['people', "o'clock", 'dollars'], say: '{x} people came' },
    },
    {
        id: 'cookies', level: 2, picture: 'times', useful: [0, 1], make: (r) => [int(r, 15, 36), int(r, 4, 9), int(r, 65, 150)], solve: ([a, b]) => times(a, b),
        zh: { text: '一包餅乾有 {0} 片，賣 {2} 元。{A}買了 {1} 包，一共有幾片餅乾？', ask: ['全部的餅乾有幾片', '一共要付幾元', '一包餅乾賣幾元'], unit: ['片', '元', '包'], say: '一共有 {x} 片餅乾' },
        en: { text: 'A bag of {0} cookies costs {2} dollars. {A} buys {1} bags. How many cookies is that?', ask: ['How many cookies in all the bags', 'How much {A} pays', 'What one bag costs'], unit: ['cookies', 'dollars', 'bags'], say: '{A} has {x} cookies' },
    },
    {
        id: 'ribbon', level: 2, picture: 'share', useful: [0, 2], make: (r) => { const n = int(r, 3, 8); return [n * int(r, 14, 45), int(r, 9, 11), n]; }, solve: ([a, , b]) => over(a, b),
        zh: { text: '一條緞帶長 {0} 公分。{1} 歲的{A}把它平分成 {2} 段，每一段長幾公分？', ask: ['一段緞帶有多長', '{A}幾歲', '整條緞帶有多長'], unit: ['公分', '歲', '段'], say: '每一段長 {x} 公分' },
        en: { text: '{A}, who is {1} years old, cuts a ribbon of {0} cm into {2} equal pieces. How long is each piece?', ask: ['The length of one piece', "{A}'s age", 'The length of the whole ribbon'], unit: ['cm', 'years', 'pieces'], say: 'Each piece is {x} cm long' },
    },
    {
        id: 'pages', level: 2, picture: 'part', useful: [0, 2], make: (r) => { const a = int(r, 180, 360); return [a, int(r, 3, 6), int(r, 65, a - 60)]; }, solve: ([a, , b]) => minus(a, b),
        zh: { text: '一本書有 {0} 頁，{A}看了 {1} 天，已經看完 {2} 頁，還有幾頁沒看？', ask: ['還沒看的有幾頁', '一天看幾頁', '已經看了幾天'], unit: ['頁', '天', '本'], say: '還有 {x} 頁沒看' },
        en: { text: 'A book has {0} pages. In {1} days {A} has read {2} pages. How many pages are left?', ask: ['The pages not read yet', 'The pages read in one day', 'How many days it took'], unit: ['pages', 'days', 'books'], say: '{x} pages are left' },
    },
    {
        id: 'height', level: 2, picture: 'compare', useful: [0, 2], make: (r) => { const b = int(r, 108, 128); const a = b + int(r, 12, 34); return [a, Math.round((a - 100) * 0.8) + int(r, 0, 4), b]; }, solve: ([a, , b]) => minus(a, b),
        zh: { text: '{A}身高 {0} 公分、體重 {1} 公斤，{B}身高 {2} 公分，{A}比{B}高幾公分？', ask: ['兩個人的身高相差幾公分', '兩個人的體重相差幾公斤', '{B}有多高'], unit: ['公分', '公斤', '歲'], say: '{A}比{B}高 {x} 公分' },
        en: { text: '{A} is {0} cm tall and weighs {1} kg. {B} is {2} cm tall. How much taller is {A} than {B}?', ask: ['The difference in height', 'The difference in weight', "{B}'s height"], unit: ['cm', 'kg', 'years'], say: '{A} is {x} cm taller' },
    },
    {
        id: 'seats', level: 2, picture: 'times', useful: [0, 1], make: (r) => { const a = int(r, 14, 38); const b = int(r, 6, 9); return [a, b, a * b - int(r, 15, 60)]; }, solve: ([a, b]) => times(a, b),
        zh: { text: '表演廳每排有 {0} 個座位，共有 {1} 排，今天來了 {2} 個人，表演廳一共有幾個座位？', ask: ['全部的座位有幾個', '還有幾個空座位', '今天來了幾個人'], unit: ['個', '排', '元'], say: '一共有 {x} 個座位' },
        en: { text: 'A hall has {1} rows with {0} seats in each row. {2} people came today. How many seats are there altogether?', ask: ['All the seats in the hall', 'The empty seats', 'The people who came'], unit: ['seats', 'rows', 'dollars'], say: 'There are {x} seats' },
    },
    {
        id: 'bread', level: 2, picture: 'more', useful: [0, 2], make: (r) => [int(r, 125, 340), int(r, 25, 48), int(r, 52, 96)], solve: ([a, , b]) => plus(a, b),
        zh: { text: '麵包店第一天賣出 {0} 個麵包，每個 {1} 元。第二天比第一天多賣 {2} 個，第二天賣出幾個麵包？', ask: ['第二天賣出幾個', '兩天一共賣出幾個', '第一天賣了幾元'], unit: ['個', '元', '天'], labels: ['第一天', '第二天'], say: '第二天賣出 {x} 個麵包' },
        en: { text: 'A bakery sold {0} loaves on Monday for {1} dollars each. On Tuesday it sold {2} more loaves than on Monday. How many loaves did it sell on Tuesday?', ask: ['The loaves sold on Tuesday', 'The loaves of both days', 'The money earned on Monday'], unit: ['loaves', 'dollars', 'days'], labels: ['Monday', 'Tuesday'], say: 'It sold {x} loaves on Tuesday' },
    },
    // ---------- 3: two steps ----------
    {
        id: 'change', level: 3, useful: [0, 1, 2], make: (r) => { const a = int(r, 25, 68); const b = int(r, 3, 7); return [a, b, a * b < 300 ? 500 : 1000]; },
        solve: ([a, b, c]) => ({ answer: c - a * b, expressions: [`${c} − ${a} × ${b}`, `${c} − ${a} + ${b}`, `${a} × ${b} + ${c}`, `(${c} − ${a}) × ${b}`] }),
        zh: { text: '一本筆記本 {0} 元，{A}買了 {1} 本，付了 {2} 元，要找回幾元？', ask: ['店員要還{A}幾元', '筆記本一共多少元', '{A}買了幾本'], first: ['{1} 本筆記本一共幾元', '付的錢加上一本的價錢', '一本筆記本找回幾元'], unit: ['元', '本', '個人'], say: '要找回 {x} 元' },
        en: { text: 'A notebook costs {0} dollars. {A} buys {1} and pays with {2} dollars. How much change does {A} get?', ask: ['The money {A} gets back', 'The price of all the notebooks', 'How many notebooks {A} buys'], first: ['The price of {1} notebooks', 'The money paid plus one notebook', 'The change for one notebook'], unit: ['dollars', 'notebooks', 'people'], say: '{A} gets {x} dollars back' },
    },
    {
        id: 'loose', level: 3, useful: [0, 1, 2], make: (r) => { const b = int(r, 24, 48); return [int(r, 4, 9), b, int(r, 11, b - 5)]; },
        solve: ([a, b, c]) => ({ answer: a * b + c, expressions: [`${b} × ${a} + ${c}`, `${b} × ${a} − ${c}`, `${b} + ${a} + ${c}`, `(${b} + ${c}) × ${a}`] }),
        zh: { text: '彈珠裝了 {0} 盒，每盒 {1} 顆，另外還有 {2} 顆沒裝盒，一共有幾顆彈珠？', ask: ['全部的彈珠有幾顆', '裝了幾盒', '每盒有幾顆'], first: ['裝在盒子裡的有幾顆', '一盒加上沒裝盒的有幾顆', '盒數加上每盒的顆數'], unit: ['顆', '盒', '元'], say: '一共有 {x} 顆彈珠' },
        en: { text: 'Marbles are packed in {0} boxes of {1}, and {2} more marbles are not packed. How many marbles are there altogether?', ask: ['All the marbles', 'The number of boxes', 'The marbles in one box'], first: ['The marbles inside the boxes', 'One box plus the loose marbles', 'Boxes plus marbles in a box'], unit: ['marbles', 'boxes', 'dollars'], say: 'There are {x} marbles' },
    },
    {
        id: 'balls', level: 3, useful: [0, 1, 2], make: (r) => { const c = int(r, 4, 9); const total = c * int(r, 16, 38); const a = int(r, Math.floor(total * 0.3), Math.floor(total * 0.6)); return [a, total - a, c]; },
        solve: ([a, b, c]) => ({ answer: (a + b) / c, expressions: [`(${a} + ${b}) ÷ ${c}`, `${a} + ${b} − ${c}`, `(${a} + ${b}) × ${c}`, `${a} + ${b} + ${c}`] }),
        zh: { text: '紅球有 {0} 顆，藍球有 {1} 顆，混在一起後每 {2} 顆裝一袋，可以裝成幾袋？', ask: ['一共裝成幾袋', '紅球和藍球相差幾顆', '一袋裝幾顆'], first: ['紅球和藍球一共幾顆', '紅球和藍球相差幾顆', '紅球加上一袋的顆數'], unit: ['袋', '顆', '元'], say: '可以裝成 {x} 袋' },
        en: { text: '{0} red balls and {1} blue balls are mixed, then packed {2} to a bag. How many bags are there?', ask: ['The number of bags', 'The difference between red and blue', 'The balls in one bag'], first: ['Red and blue balls together', 'The difference between red and blue', 'Red balls plus one bag'], unit: ['bags', 'balls', 'dollars'], say: 'There are {x} bags' },
    },
    {
        id: 'candy', level: 3, useful: [0, 1, 2], make: (r) => { const c = int(r, 3, 8); const rest = c * int(r, 13, 32); const b = int(r, 15, 58); return [rest + b, b, c]; },
        solve: ([a, b, c]) => ({ answer: (a - b) / c, expressions: [`(${a} − ${b}) ÷ ${c}`, `(${a} + ${b}) ÷ ${c}`, `${a} − ${b} − ${c}`, `(${a} − ${b}) × ${c}`] }),
        zh: { text: '{A}有 {0} 顆糖果，先送給妹妹 {1} 顆，剩下的平分給 {2} 個朋友，每個朋友分到幾顆？', ask: ['一個朋友分到幾顆', '還剩下幾顆', '有幾個朋友'], first: ['送給妹妹以後還剩幾顆', '原來的加上送出去的', '妹妹的平分給朋友'], unit: ['顆', '個人', '包'], say: '每個朋友分到 {x} 顆' },
        en: { text: '{A} has {0} candies, gives {1} to a sister, and shares the rest equally among {2} friends. How many does each friend get?', ask: ['The candies for one friend', 'The candies that are left', 'The number of friends'], first: ["The candies left without the sister's", "All candies plus the sister's", "The sister's candies shared out"], unit: ['candies', 'people', 'bags'], say: 'Each friend gets {x} candies' },
    },
    {
        id: 'together', level: 3, useful: [1, 2], make: (r) => [int(r, 9, 11), int(r, 24, 68), int(r, 3, 6)],
        solve: ([, a, n]) => ({ answer: a + a * n, expressions: [`${a} + ${a} × ${n}`, `${a} × ${n}`, `${a} + ${n}`, `${a} × ${n} − ${a}`] }),
        zh: { text: '{0} 歲的{A}有 {1} 張卡片，{B}的卡片是{A}的 {2} 倍，兩個人一共有幾張？', ask: ['{A}和{B}合起來有幾張', '{B}有幾張', '{A}幾歲'], first: ['{B}有幾張', '{A}的年紀加上卡片', '{A}的卡片平分成幾份'], unit: ['張', '歲', '倍'], say: '兩個人一共有 {x} 張' },
        en: { text: '{A}, who is {0}, has {1} cards. {B} has {2} times as many. How many cards do they have together?', ask: ["{A}'s and {B}'s cards together", "{B}'s cards", "{A}'s age"], first: ["{B}'s cards", "{A}'s age plus the cards", "{A}'s cards shared out"], unit: ['cards', 'years', 'times'], say: 'They have {x} cards together' },
    },
    {
        id: 'sale', level: 3, useful: [0, 1, 2], make: (r) => [int(r, 120, 280), int(r, 15, 45), int(r, 3, 7)],
        solve: ([a, b, c]) => ({ answer: (a - b) * c, expressions: [`(${a} − ${b}) × ${c}`, `${a} − ${b} × ${c}`, `(${a} + ${b}) × ${c}`, `${a} × ${c} − ${b}`] }),
        zh: { text: '一件上衣原價 {0} 元，今天每件便宜 {1} 元，買 {2} 件要付幾元？', ask: ['{2} 件一共要付幾元', '一件便宜幾元', '一共便宜幾元'], first: ['今天一件賣幾元', '原價加上便宜的錢', '買的件數加上原價'], unit: ['元', '件', '天'], say: '要付 {x} 元' },
        en: { text: 'A shirt costs {0} dollars, but today each one is {1} dollars cheaper. How much do {2} shirts cost?', ask: ['The price of {2} shirts today', 'How much cheaper one shirt is', 'How much is saved altogether'], first: ["Today's price of one shirt", 'The old price plus the discount', 'The number of shirts plus the price'], unit: ['dollars', 'shirts', 'days'], say: 'They cost {x} dollars' },
    },
    {
        id: 'packs', level: 3, useful: [0, 1, 3], make: (r) => { const n = int(r, 3, 8); return [n, n * int(r, 12, 36), int(r, 2, 5), int(r, 9, 14)]; },
        solve: ([a, b, , c]) => ({ answer: (b / a) * c, expressions: [`${b} ÷ ${a} × ${c}`, `${b} × ${a} × ${c}`, `${b} + ${a} × ${c}`, `${b} ÷ ${a} + ${c}`] }),
        zh: { text: '{A}買了 {0} 枝彩色筆，付了 {1} 元，{2} 天後又想再買。照這個價錢，買 {3} 枝要幾元？', ask: ['{3} 枝彩色筆要幾元', '過了幾天才再買', '{0} 枝彩色筆要幾元'], first: ['一枝彩色筆幾元', '兩次一共買幾枝', '一天要付幾元'], unit: ['元', '枝', '天'], say: '買 {3} 枝要 {x} 元' },
        en: { text: '{A} bought {0} markers for {1} dollars. {2} days later {A} wants more. At the same price, how much do {3} markers cost?', ask: ['The price of {3} markers', 'How many days went by', 'The price of {0} markers'], first: ['The price of one marker', 'The markers bought in all', 'The money for one day'], unit: ['dollars', 'markers', 'days'], say: '{3} markers cost {x} dollars' },
    },
    // ---------- 4: change the unit first ----------
    {
        id: 'cut', level: 4, useful: [0, 1], make: (r) => { const p = [20, 25, 50][int(r, 0, 2)]; return [int(r, 2, 6), p]; },
        solve: ([m, p]) => ({ answer: (m * 100) / p, expressions: [`100 × ${m} ÷ ${p}`, `${p} × ${m}`, `1000 × ${m} ÷ ${p}`, `100 × ${m} − ${p}`] }),
        zh: { text: '一條繩子長 {0} 公尺，每 {1} 公分剪成一段，可以剪成幾段？', ask: ['一共剪成幾段', '一段有幾公分', '繩子有幾公尺'], first: ['{0} 公尺是幾公分', '{0} 公尺加 {1} 公分', '{1} 公分是幾公里'], unit: ['段', '公分', '公尺'], say: '可以剪成 {x} 段' },
        en: { text: 'A rope is {0} m long. It is cut into pieces of {1} cm. How many pieces are there?', ask: ['The number of pieces', 'The length of one piece', 'The length of the rope'], first: ['{0} m in centimetres', '{0} m plus {1} cm', '{1} cm in kilometres'], unit: ['pieces', 'cm', 'm'], say: 'There are {x} pieces' },
    },
    {
        id: 'juice', level: 4, useful: [0, 1], make: (r) => [int(r, 2, 6), [200, 250, 500][int(r, 0, 2)]],
        solve: ([l, c]) => ({ answer: (l * 1000) / c, expressions: [`1000 × ${l} ÷ ${c}`, `${c} × ${l}`, `1000 × ${l} + ${c}`, `1000 × ${l} − ${c}`] }),
        zh: { text: '果汁有 {0} 公升，每杯倒 {1} 毫升，可以倒滿幾杯？', ask: ['可以倒幾杯', '一杯有幾毫升', '果汁有幾公升'], first: ['{0} 公升是幾毫升', '{0} 公升加 {1} 毫升', '一杯是幾公斤'], unit: ['杯', '毫升', '公升'], say: '可以倒滿 {x} 杯' },
        en: { text: 'There are {0} L of juice. Each cup holds {1} mL. How many cups can be filled?', ask: ['The number of cups', 'The juice in one cup', 'The litres of juice'], first: ['{0} L in millilitres', '{0} L plus {1} mL', 'One cup in kilograms'], unit: ['cups', 'mL', 'L'], say: '{x} cups can be filled' },
    },
    {
        id: 'sugar', level: 4, useful: [0, 1], make: (r) => [int(r, 2, 5), int(r, 11, 38) * 25],
        solve: ([k, g]) => ({ answer: k * 1000 - g, expressions: [`1000 × ${k} − ${g}`, `${g} + ${k}`, `1000 × ${k} + ${g}`, `${g} − ${k}`] }),
        zh: { text: '一袋糖重 {0} 公斤，做蛋糕用掉 {1} 公克，還剩下幾公克？', ask: ['剩下的糖有幾公克', '用掉幾公克', '一袋糖有幾公斤'], first: ['{0} 公斤是幾公克', '{0} 公斤加 {1} 公克', '用掉的是幾公噸'], unit: ['公克', '公斤', '袋'], say: '還剩下 {x} 公克' },
        en: { text: 'A bag holds {0} kg of sugar. {1} g are used for a cake. How many grams are left?', ask: ['The grams of sugar left', 'The grams used', 'The kilograms in the bag'], first: ['{0} kg in grams', '{0} kg plus {1} g', 'The used sugar in tonnes'], unit: ['g', 'kg', 'bags'], say: '{x} g are left' },
    },
    {
        id: 'cartoon', level: 4, useful: [0, 1], make: (r) => [int(r, 2, 5), [15, 20, 30][int(r, 0, 2)]],
        solve: ([h, m]) => ({ answer: (h * 60) / m, expressions: [`60 × ${h} ÷ ${m}`, `60 × ${h} × ${m}`, `${m} × ${h}`, `60 × ${h} + ${m}`] }),
        zh: { text: '卡通每集 {1} 分鐘，連續播了 {0} 小時，一共播了幾集？', ask: ['播了幾集', '一集有幾分鐘', '播了幾小時'], first: ['{0} 小時是幾分鐘', '{0} 小時加 {1} 分鐘', '一集是幾秒'], unit: ['集', '分鐘', '小時'], say: '一共播了 {x} 集' },
        en: { text: 'One episode lasts {1} minutes. Episodes are shown one after another for {0} hours. How many episodes is that?', ask: ['The number of episodes', 'The minutes of one episode', 'The number of hours'], first: ['{0} hours in minutes', '{0} hours plus {1} minutes', 'One episode in seconds'], unit: ['episodes', 'minutes', 'hours'], say: 'That is {x} episodes' },
    },
    {
        id: 'milk', level: 4, useful: [0, 1], make: (r) => { const a = [250, 500][int(r, 0, 1)]; return [a, (1000 / a) * int(r, 2, 6)]; },
        solve: ([a, b]) => ({ answer: (a * b) / 1000, expressions: [`${a} × ${b} ÷ 1000`, `${a} × ${b}`, `${a} × ${b} ÷ 100`, `${a} + ${b} × 1000`] }),
        zh: { text: '一瓶牛奶 {0} 毫升，買了 {1} 瓶，一共是幾公升？', ask: ['全部的牛奶有幾公升', '一瓶牛奶有幾毫升', '買了幾瓶'], first: ['{1} 瓶一共幾毫升', '一瓶加上瓶數', '{1} 瓶一共幾公斤'], unit: ['公升', '毫升', '瓶'], say: '一共是 {x} 公升' },
        en: { text: 'A bottle holds {0} mL of milk. We buy {1} bottles. How many litres is that altogether?', ask: ['The litres of milk in all', 'The milk in one bottle', 'The number of bottles'], first: ['{1} bottles in millilitres', 'One bottle plus the number of bottles', '{1} bottles in kilograms'], unit: ['L', 'mL', 'bottles'], say: 'That is {x} L of milk' },
    },
    {
        id: 'shelf', level: 4, useful: [0, 1], make: (r) => [int(r, 2, 3), int(r, 118, 168)],
        solve: ([m, p]) => ({ answer: 100 * m - p, expressions: [`100 × ${m} − ${p}`, `1000 × ${m} − ${p}`, `100 × ${m} + ${p}`, `${p} − ${m}`] }),
        zh: { text: '書櫃高 {0} 公尺，{A}身高 {1} 公分，書櫃比{A}高幾公分？', ask: ['書櫃和{A}相差幾公分', '書櫃有幾公尺', '{A}有多高'], first: ['{0} 公尺是幾公分', '{0} 公尺加 {1} 公分', '{1} 公分是幾公里'], unit: ['公分', '公尺', '公斤'], say: '書櫃比{A}高 {x} 公分' },
        en: { text: 'A bookcase is {0} m tall. {A} is {1} cm tall. How many centimetres taller is the bookcase?', ask: ['The difference in height', 'The height of the bookcase in metres', "{A}'s height"], first: ['{0} m in centimetres', '{0} m plus {1} cm', '{1} cm in kilometres'], unit: ['cm', 'm', 'kg'], say: 'The bookcase is {x} cm taller' },
    },
    {
        id: 'giftwrap', level: 4, useful: [0, 1, 2], make: (r) => [int(r, 2, 6), int(r, 15, 85), int(r, 35, 95)],
        solve: ([a, b, c]) => ({ answer: 100 * a + b - c, expressions: [`100 × ${a} + ${b} − ${c}`, `100 × ${a} − ${b} − ${c}`, `100 × ${a} + ${b} + ${c}`, `1000 × ${a} + ${b} − ${c}`] }),
        zh: { text: '一條緞帶長 {0} 公尺 {1} 公分，包禮物用掉 {2} 公分，還剩下幾公分？', ask: ['剩下的緞帶有幾公分', '用掉幾公分', '原來有幾公尺'], first: ['{0} 公尺 {1} 公分是幾公分', '用掉的加上 {1} 公分', '用掉的是幾公里'], unit: ['公分', '公尺', '條'], say: '還剩下 {x} 公分' },
        en: { text: 'A ribbon is {0} m {1} cm long. {2} cm are used to wrap a present. How many centimetres are left?', ask: ['The centimetres left', 'The centimetres used', 'The metres at the start'], first: ['{0} m {1} cm in centimetres', 'The used part plus {1} cm', 'The used part in kilometres'], unit: ['cm', 'm', 'ribbons'], say: '{x} cm are left' },
    },
    {
        id: 'movie', level: 4, useful: [0, 1, 2], make: (r) => [2, int(r, 5, 45), int(r, 48, 70)],
        solve: ([h, m, p]) => ({ answer: 60 * h + m - p, expressions: [`60 × ${h} + ${m} − ${p}`, `100 × ${h} + ${m} − ${p}`, `60 × ${h} + ${m} + ${p}`, `60 × ${h} − ${m} + ${p}`] }),
        zh: { text: '一部電影長 {0} 小時 {1} 分鐘，已經播了 {2} 分鐘，還要播幾分鐘？', ask: ['還沒播的有幾分鐘', '已經播了幾分鐘', '電影有幾小時'], first: ['{0} 小時 {1} 分鐘是幾分鐘', '播過的加上 {1} 分鐘', '播過的是幾秒'], unit: ['分鐘', '小時', '部'], say: '還要播 {x} 分鐘' },
        en: { text: 'A film lasts {0} hours {1} minutes. {2} minutes have been shown. How many minutes are left?', ask: ['The minutes not shown yet', 'The minutes shown so far', 'The hours of the film'], first: ['{0} hours {1} minutes in minutes', 'The shown part plus {1} minutes', 'The shown part in seconds'], unit: ['minutes', 'hours', 'films'], say: '{x} minutes are left' },
    },
    {
        id: 'piano', level: 4, useful: [0, 1], make: (r) => { const m = [20, 30, 40][int(r, 0, 2)]; return [m, (m === 30 ? 2 : 3) * int(r, 2, 5)]; },
        solve: ([m, d]) => ({ answer: (m * d) / 60, expressions: [`${m} × ${d} ÷ 60`, `${m} × ${d} × 60`, `${m} × ${d}`, `${m} + ${d} × 60`] }),
        zh: { text: '{A}每天練琴 {0} 分鐘，練了 {1} 天，一共練了幾小時？', ask: ['全部練了幾小時', '一天練幾分鐘', '練了幾天'], first: ['{1} 天一共練幾分鐘', '一天的分鐘數加上天數', '一天練幾秒'], unit: ['小時', '分鐘', '天'], say: '一共練了 {x} 小時' },
        en: { text: '{A} practises the piano {0} minutes a day for {1} days. How many hours is that altogether?', ask: ['The hours of practice in all', 'The minutes in one day', 'The number of days'], first: ['The minutes in {1} days', 'The minutes of one day plus the days', 'The seconds in one day'], unit: ['hours', 'minutes', 'days'], say: 'That is {x} hours' },
    },
];
