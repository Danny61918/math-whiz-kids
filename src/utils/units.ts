import type { Language } from './i18n';
import type { Rng } from './mathEngine';

/**
 * Questions for unit conversion, decimals, fractions and easy ways to calculate.
 * Text may hold fractions "{3/4}" or "{1 3/4}" and answer boxes "[0]", "[1]"..., also inside a fraction: "{[0] [1]/[2]}".
 */
export type Visual =
    | { kind: 'swap'; big: string; small: string; factor: number }
    | { kind: 'grid'; hundredths: number }
    | { kind: 'pies'; num: number; den: number }
    | { kind: 'bars'; rows: { num: number; den: number }[] }
    | { kind: 'column'; rows: string[]; op: string }
    /** Number line with `ticks` equal steps; a label at every `every`-th tick; arrows at tick positions, named when there are several. */
    | { kind: 'line'; ticks: number; every: number; labels: string[]; marks: { at: number; name?: string }[] };

export interface UnitPart {
    ask: string;
    line: string;
    options?: string[]; // choice instead of boxes
    right?: string;
    answers?: number[]; // one per box
    /** Boxes are whole/numerator/denominator and any equal fraction is right; an empty whole counts as 0. */
    anyForm?: boolean;
    decimal?: boolean; // keypad with a decimal point
    hint: string;
    explain: string;
    visual?: Visual;
    /** Shown from the start instead of only after a mistake. */
    visualFirst?: boolean;
}

export interface UnitQuestion {
    parts: UnitPart[];
}

type Maker = (r: Rng, zh: boolean) => UnitQuestion;

const int = (r: Rng, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const pick = <T>(r: Rng, list: readonly T[]): T => list[Math.floor(r() * list.length)];
function mix<T>(r: Rng, items: T[]): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}
const one = (part: UnitPart): UnitQuestion => ({ parts: [part] });

// ---------- units ----------

interface Pair {
    zh: [string, string];
    en: [string, string];
    factor: number;
}
const LENGTH: Pair[] = [
    { zh: ['公里', '公尺'], en: ['km', 'm'], factor: 1000 },
    { zh: ['公尺', '公分'], en: ['m', 'cm'], factor: 100 },
    { zh: ['公分', '毫米'], en: ['cm', 'mm'], factor: 10 },
];
const MASS: Pair[] = [
    { zh: ['公斤', '公克'], en: ['kg', 'g'], factor: 1000 },
    { zh: ['公升', '毫升'], en: ['L', 'mL'], factor: 1000 },
];
const TIME: Pair[] = [
    { zh: ['日', '小時'], en: ['days', 'h'], factor: 24 },
    { zh: ['小時', '分鐘'], en: ['h', 'min'], factor: 60 },
    { zh: ['分鐘', '秒'], en: ['min', 's'], factor: 60 },
];

const FILL = (zh: boolean) => (zh ? '填入正確的數字' : 'Fill in the number');
const FILL2 = (zh: boolean) => (zh ? '填入正確的數字' : 'Fill in the numbers');
const single = (unit: string) => (unit === 'days' ? 'day' : unit);
const swapOf = (p: Pair, zh: boolean): Visual => ({ kind: 'swap', big: single((zh ? p.zh : p.en)[0]), small: (zh ? p.zh : p.en)[1], factor: p.factor });
/** The small part: sometimes tiny, because "3 km 50 m = 350 m" is the classic mistake. */
const smallPart = (r: Rng, factor: number) => (factor >= 100 && r() < 0.4 ? int(r, 1, factor / 10 - 1) : int(r, 1, factor - 1));

function conversions(pairs: Pair[]): Maker[] {
    return [
        (r, zh) => {
            const p = pick(r, pairs);
            const [B, S] = zh ? p.zh : p.en;
            const a = int(r, 2, 9);
            return one({ ask: FILL(zh), line: `${a} ${B} = [0] ${S}`, answers: [a * p.factor], visual: swapOf(p, zh), hint: zh ? `1 ${B}是幾${S}？` : `How many ${S} are in 1 ${single(B)}?`, explain: `${p.factor} × ${a} = ${a * p.factor}` });
        },
        (r, zh) => {
            const p = pick(r, pairs);
            const [B, S] = zh ? p.zh : p.en;
            const a = int(r, 2, 9);
            const b = smallPart(r, p.factor);
            return one({ ask: FILL(zh), line: `${a} ${B} ${b} ${S} = [0] ${S}`, answers: [a * p.factor + b], visual: swapOf(p, zh), hint: zh ? `先把 ${a} ${B}換成${S}，再加 ${b}` : `Change ${a} ${B} into ${S} first, then add ${b}`, explain: `${p.factor * a} + ${b} = ${a * p.factor + b}` });
        },
        (r, zh) => {
            const p = pick(r, pairs);
            const [B, S] = zh ? p.zh : p.en;
            const a = int(r, 2, 9);
            const b = smallPart(r, p.factor);
            const n = a * p.factor + b;
            return one({ ask: FILL2(zh), line: `${n} ${S} = [0] ${B} [1] ${S}`, answers: [a, b], visual: swapOf(p, zh), hint: zh ? `${n} 裡面有幾個 ${p.factor}？剩下多少？` : `How many times does ${p.factor} fit into ${n}? What is left?`, explain: `${n} = ${p.factor} × ${a} + ${b}` });
        },
        (r, zh) => {
            const p = pick(r, pairs);
            const [B, S] = zh ? p.zh : p.en;
            const a = int(r, 2, 9);
            return one({ ask: FILL(zh), line: `${a * p.factor} ${S} = [0] ${B}`, answers: [a], visual: swapOf(p, zh), hint: zh ? `${p.factor} ${S}是 1 ${B}` : `${p.factor} ${S} make 1 ${single(B)}`, explain: `${a * p.factor} ÷ ${p.factor} = ${a}` });
        },
    ];
}

const KM_CM: Pair = { zh: ['公里', '公分'], en: ['km', 'cm'], factor: 100000 };
/** km and cm: whole kilometres only, both ways. */
const [toCm, , , toKm] = conversions([KM_CM]);

const compoundSums = (pairs: Pair[]): Maker[] => [
    (r, zh) => {
        const p = pick(r, pairs);
        const [B, S] = zh ? p.zh : p.en;
        const f = p.factor;
        const b1 = int(r, Math.ceil(f * 0.4), f - 1);
        const b2 = int(r, f - b1, f - 1); // always one carry
        const [a1, a2] = [int(r, 1, 6), int(r, 1, 6)];
        const rest = b1 + b2 - f;
        return one({
            ask: FILL2(zh), line: `${a1} ${B} ${b1} ${S} + ${a2} ${B} ${b2} ${S} = [0] ${B} [1] ${S}`, answers: [a1 + a2 + 1, rest], visual: swapOf(p, zh),
            hint: zh ? `先加${S}，滿 ${f} 就換成 1 ${B}` : `Add the ${S} first; ${f} ${S} become 1 ${single(B)}`, explain: zh ? `${b1} + ${b2} = ${b1 + b2}，就是 1 ${B} ${rest} ${S}` : `${b1} + ${b2} = ${b1 + b2}, which is 1 ${B} ${rest} ${S}`,
        });
    },
    (r, zh) => {
        const p = pick(r, pairs);
        const [B, S] = zh ? p.zh : p.en;
        const f = p.factor;
        const b1 = int(r, 1, Math.floor(f * 0.6));
        const b2 = int(r, b1 + 1, f - 1); // always one borrow
        const a2 = int(r, 1, 5);
        const a1 = a2 + int(r, 2, 5);
        return one({
            ask: FILL2(zh), line: `${a1} ${B} ${b1} ${S} − ${a2} ${B} ${b2} ${S} = [0] ${B} [1] ${S}`, answers: [a1 - a2 - 1, f + b1 - b2], visual: swapOf(p, zh),
            hint: zh ? `${S}不夠減，拿 1 ${B}換成 ${f} ${S}` : `Not enough ${S}: change 1 ${B} into ${f} ${S}`, explain: `${f} + ${b1} − ${b2} = ${f + b1 - b2}${zh ? '，' : ', '}${a1} − 1 − ${a2} = ${a1 - 1 - a2}`,
        });
    },
];

/** From a time in the morning to a later one the same day, often across noon. */
const elapsed: Maker = (r, zh) => {
    const from = int(r, 7, 11) * 60 + 5 * int(r, 2, 11);
    const minutes = 60 * int(r, 1, 7) + 5 * int(r, 1, 11);
    const to = from + minutes;
    const clock = (m: number) => {
        const [h, min] = [Math.floor(m / 60), m % 60];
        const h12 = h > 12 ? h - 12 : h;
        const pad = String(min).padStart(2, '0');
        return zh ? `${h < 12 ? '上午' : h === 12 ? '中午' : '下午'} ${h12} 時${min ? ` ${min} 分` : ''}` : `${h12}:${pad} ${h < 12 ? 'am' : 'pm'}`;
    };
    const day = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
    const [h, min] = [Math.floor(minutes / 60), minutes % 60];
    return one({
        ask: zh ? `從${clock(from)}到${clock(to)}，經過多久？` : `How long is it from ${clock(from)} to ${clock(to)}?`, line: zh ? '[0] 小時 [1] 分鐘' : '[0] h [1] min', answers: [h, min],
        hint: zh ? `換成 24 小時制再減：${day(to)} − ${day(from)}。分不夠減，拿 1 小時換 60 分` : `Use the 24-hour clock: ${day(to)} − ${day(from)}. Not enough minutes? Change 1 h into 60 min`,
        explain: zh ? `${day(from)} 到 ${day(to)} 是 ${h} 小時 ${min} 分鐘` : `${day(from)} to ${day(to)} is ${h} h ${min} min`,
    });
};

// ---------- decimals (calculated in hundredths, so nothing is ever rounded) ----------

export const dec = (hundredths: number): string => String(Number((hundredths / 100).toFixed(2)));
const padded = (hundredths: number) => (hundredths / 100).toFixed(2);
const notTen = (r: Rng, lo: number, hi: number) => { const v = int(r, lo, hi); return v % 10 === 0 ? v + 1 : v; };

const placeValue: Maker[] = [
    (r, zh) => {
        const h = pick(r, [int(r, 1, 9) * 10, notTen(r, 11, 98), int(r, 1, 9), 100 + notTen(r, 1, 98)]);
        return one({ ask: zh ? '一大格是 1，塗色部分是多少？' : 'One big square is 1. How much is blue?', line: '[0]', answers: [h / 100], decimal: true, visual: { kind: 'grid', hundredths: h }, visualFirst: true, hint: zh ? '一整條是 0.1，一小格是 0.01' : 'A full strip is 0.1, a small square is 0.01', explain: zh ? `${h} 個 0.01 是 ${dec(h)}` : `${h} hundredths are ${dec(h)}` });
    },
    (r, zh) => {
        const [a, b, c] = [int(r, 1, 9), int(r, 0, 9), int(r, 1, 9)];
        const h = a * 100 + b * 10 + c;
        return one({ ask: zh ? '合起來是多少？' : 'How much is it together?', line: zh ? `${a} 個 1、${b} 個 0.1、${c} 個 0.01 = [0]` : `${a} ones, ${b} tenths, ${c} hundredths = [0]`, answers: [h / 100], decimal: true, hint: zh ? '小數點後第一位是 0.1，第二位是 0.01' : 'First place after the point: tenths. Second: hundredths', explain: `${a} + ${dec(b * 10)} + ${dec(c)} = ${dec(h)}` });
    },
    (r, zh) => {
        const h = notTen(r, 101, 998);
        return one({ ask: FILL(zh), line: zh ? `${dec(h)} 是 [0] 個 0.01` : `${dec(h)} is [0] hundredths`, answers: [h], hint: zh ? '1 是 100 個 0.01' : '1 is 100 hundredths', explain: zh ? `${dec(h)} 是 ${h} 個 0.01` : `${dec(h)} is ${h} hundredths` });
    },
    (r, zh) => {
        const d = mix(r, [1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 3);
        const names = zh ? ['個位', '十分位', '百分位'] : ['ones', 'tenths', 'hundredths'];
        const at = int(r, 0, 2);
        const text = `${d[0]}.${d[1]}${d[2]}`;
        return one({ ask: zh ? `「${d[at]}」在哪一位？` : `Which place is the ${d[at]} in?`, line: text, options: names, right: names[at], hint: zh ? '小數點左邊第一位是個位，右邊依序是十分位、百分位' : 'Just left of the point: ones. To the right: tenths, then hundredths', explain: zh ? `${text} 的 ${d[at]} 在${names[at]}` : `In ${text} the ${d[at]} is in the ${names[at]}` });
    },
];

const compareDecimals: Maker[] = [
    ...[
        (r: Rng): [string, string] => { const a = int(r, 0, 9); const t = int(r, 2, 9); return [`${a}.${t}`, `${a}.${int(r, 1, t - 1)}${int(r, 1, 9)}`]; }, // longer is not larger
        (r: Rng): [string, string] => { const a = int(r, 0, 9); const t = int(r, 1, 9); return [`${a}.0${t}`, `${a}.${t}`]; },
        (r: Rng): [string, string] => { const a = int(r, 0, 9); const t = int(r, 1, 9); return [`${a}.${t}0`, `${a}.${t}`]; },
        (r: Rng): [string, string] => { const a = int(r, 1, 8); return [`${a}.${int(r, 5, 9)}${int(r, 1, 9)}`, `${a + 1}.${int(r, 1, 4)}`]; },
    ].map((numbers): Maker => (r, zh) => {
        const [x, y] = r() < 0.5 ? numbers(r) : (numbers(r).reverse() as [string, string]);
        const [a, b] = [Number(x), Number(y)];
        const right = a > b ? '＞' : a < b ? '＜' : '＝';
        return one({ ask: zh ? '哪一個符號才對？' : 'Which sign is right?', line: `${x} ◯ ${y}`, options: ['＞', '＜', '＝'], right, visual: { kind: 'column', rows: [a.toFixed(2), b.toFixed(2)], op: '' }, hint: zh ? '小數點對齊，補上 0，從最左邊開始比' : 'Line up the points, fill with 0, compare from the left', explain: `${x} ${right} ${y}` });
    }),
    (r, zh) => {
        const a = int(r, 0, 8);
        const list = mix(r, [`${a}.${int(r, 6, 9)}`, `${a}.${int(r, 3, 5)}${int(r, 1, 9)}`, `${a}.0${int(r, 1, 9)}`]);
        const right = [...list].sort((x, y) => Number(y) - Number(x))[0];
        return one({ ask: zh ? '哪一個最大？' : 'Which is the largest?', line: '', options: list, right, visual: { kind: 'column', rows: list.map((x) => Number(x).toFixed(2)), op: '' }, hint: zh ? '位數比較多，不一定比較大。先比十分位' : 'More digits do not always mean a larger number. Compare the tenths first', explain: zh ? `${right} 最大` : `${right} is the largest` });
    },
];

const decimalSums: Maker[] = ([[10, 1], [1, 10], [1, 1], [10, 10]] as const).flatMap(([u1, u2]) => (['+', '−'] as const).map((op): Maker => (r, zh) => {
    let a = notTen(r, 15, 95) * (u1 === 10 ? 10 : 1) + (u1 === 1 ? 100 * int(r, 1, 8) : 0);
    let b = notTen(r, 11, 89) * (u2 === 10 ? 10 : 1) + (u2 === 1 ? 100 * int(r, 0, 3) : 0);
    if (a === b) a += 100;
    if (op === '−' && a < b) [a, b] = [b, a];
    const v = op === '+' ? a + b : a - b;
    return one({ ask: zh ? '算出答案' : 'Work it out', line: `${dec(a)} ${op} ${dec(b)} = [0]`, answers: [v / 100], decimal: true, visual: { kind: 'column', rows: [padded(a), padded(b)], op }, hint: zh ? '小數點要對齊，不夠的位數補 0' : 'Line up the points and fill gaps with 0', explain: `${padded(a)} ${op} ${padded(b)} = ${padded(v)}` });
}));

const decimalTimes: Maker[] = [1, 10].map((unit): Maker => (r, zh) => {
    const whole = unit === 10 ? int(r, 3, 89) : notTen(r, 103, 498);
    const n = int(r, 3, 9);
    const h = whole * unit;
    const places = whole * unit % 10 === 0 ? 1 : 2;
    const [shown, digits] = [dec(h), places === 1 ? h / 10 : h];
    return one({ ask: zh ? '算出答案' : 'Work it out', line: `${shown} × ${n} = [0]`, answers: [(h * n) / 100], decimal: true, hint: zh ? `先算 ${digits} × ${n}，再點上小數點（${places} 位小數）` : `Do ${digits} × ${n} first, then put the point back (${places} ${places === 1 ? 'place' : 'places'})`, explain: `${digits} × ${n} = ${digits * n} → ${dec(h * n)}` });
});

const tenDecimalTimes: Maker = (r, zh) => {
    const [tenths, n] = [notTen(r, 12, 89), notTen(r, 11, 39)];
    return one({ ask: zh ? '用紙筆算直式，再填答案' : 'Work it out on paper, then type the answer', line: `${dec(tenths * 10)} × ${n} = [0]`, answers: [(tenths * n) / 10], decimal: true, hint: zh ? `先算 ${tenths} × ${n}，再點上小數點（1 位小數）` : `Do ${tenths} × ${n} first, then put the point back (1 place)`, explain: `${tenths} × ${n} = ${tenths * n} → ${dec(tenths * n * 10)}` });
};

// ---------- number lines ----------

const NAMES = ['A', 'B', 'C'];
/** The right tick and two others, named from left to right. */
function threeTicks(r: Rng, right: number, ticks: number): { at: number; name: string }[] {
    const free = mix(r, Array.from({ length: ticks - 1 }, (_, i) => i + 1).filter((i) => i !== right));
    const apart = (list: number[]) => free.filter((i) => list.every((k) => Math.abs(i - k) > 1)); // room for the letters
    const second = apart([right])[0];
    const third = apart([right, second])[0] ?? free.find((i) => i !== second);
    return [right, second, third as number].sort((a, b) => a - b).map((at, i) => ({ at, name: NAMES[i] }));
}
const ARROW = (zh: boolean) => (zh ? '箭頭指的是多少？' : 'Which number does the arrow show?');
const WHERE = (zh: boolean) => (zh ? '這個數在數線的哪裡？' : 'Where is this number on the line?');

/** Ten steps between two neighbours: 2 and 3 (steps of 0.1) or 2.3 and 2.4 (steps of 0.01). */
const decimalLine: Maker[] = [10, 1].flatMap((step): Maker[] => {
    const scene = (r: Rng) => {
        const start = step === 10 ? 100 * int(r, 0, 9) : 10 * notTen(r, 1, 98);
        return { start, at: int(r, 1, 9), labels: [dec(start), dec(start + step * 10)] };
    };
    const hint = (labels: string[], zh: boolean) => (zh ? `${labels[0]} 到 ${labels[1]} 分成 10 格，一格是 ${dec(step)}` : `${labels[0]} to ${labels[1]} has 10 steps; one step is ${dec(step)}`);
    return [
        (r, zh) => {
            const { start, at, labels } = scene(r);
            const v = start + at * step;
            return one({ ask: ARROW(zh), line: '[0]', answers: [v / 100], decimal: true, visual: { kind: 'line', ticks: 10, every: 10, labels, marks: [{ at }] }, visualFirst: true, hint: hint(labels, zh), explain: zh ? `從 ${labels[0]} 往右 ${at} 格是 ${dec(v)}` : `${at} steps to the right of ${labels[0]} is ${dec(v)}` });
        },
        (r, zh) => {
            const { start, at, labels } = scene(r);
            const v = dec(start + at * step);
            const marks = threeTicks(r, at, 10);
            const right = marks.find((m) => m.at === at)?.name;
            return one({ ask: WHERE(zh), line: v, options: marks.map((m) => m.name), right, visual: { kind: 'line', ticks: 10, every: 10, labels, marks }, visualFirst: true, hint: hint(labels, zh), explain: zh ? `${v} 在 ${labels[0]} 右邊第 ${at} 格` : `${v} is ${at} steps to the right of ${labels[0]}` });
        },
    ];
});

// ---------- fractions ----------

const frac = (n: number, d: number) => `{${n}/${d}}`;
const mixed = (n: number, d: number) => (n >= d ? (n % d === 0 ? String(n / d) : `{${Math.floor(n / d)} ${n % d}/${d}}`) : frac(n, d));
const ANY = '{[0] [1]/[2]}';
const EMPTY = (zh: boolean) => (zh ? '算出答案（用不到的格子空著）' : 'Work it out (leave boxes you do not need empty)');

const fractionForms: Maker[] = [
    (r, zh) => {
        const d = int(r, 3, 8);
        const [w, n] = [int(r, 1, 3), int(r, 1, d - 1)];
        const top = w * d + n;
        return one({ ask: zh ? '換成帶分數' : 'Change into a mixed number', line: `${frac(top, d)} = ${ANY}`, answers: [w, n, d], visual: { kind: 'pies', num: top, den: d }, visualFirst: true, hint: zh ? `${d} 個 {1/${d}} 是 1，${top} 個可以換幾個 1？` : `${d} pieces make 1. How many ones are in ${top} pieces?`, explain: `${top} ÷ ${d} = ${w} … ${n}` });
    },
    (r, zh) => {
        const d = int(r, 3, 8);
        const [w, n] = [int(r, 1, 3), int(r, 1, d - 1)];
        return one({ ask: zh ? '換成假分數' : 'Change into an improper fraction', line: `{${w} ${n}/${d}} = {[0]/[1]}`, answers: [w * d + n, d], visual: { kind: 'pies', num: w * d + n, den: d }, visualFirst: true, hint: zh ? `1 是 ${d} 個 {1/${d}}` : `1 is ${d} pieces of {1/${d}}`, explain: `${d} × ${w} + ${n} = ${w * d + n}` });
    },
    (r, zh) => {
        const d = int(r, 3, 9);
        const names = zh ? ['真分數', '假分數', '帶分數'] : ['proper fraction', 'improper fraction', 'mixed number'];
        const at = int(r, 0, 2);
        const text = at === 0 ? frac(int(r, 1, d - 1), d) : at === 1 ? frac(r() < 0.4 ? d : int(r, d + 1, 2 * d - 1), d) : `{${int(r, 1, 4)} ${int(r, 1, d - 1)}/${d}}`;
        return one({ ask: zh ? '這是哪一種分數？' : 'What kind of number is this?', line: text, options: names, right: names[at], hint: zh ? '比較分子和分母：分子和分母一樣大也算假分數' : 'Compare top and bottom; when they are equal it is improper too', explain: `${text} ${zh ? '是' : 'is a'}${zh ? '' : names[at] === 'improper fraction' ? 'n ' : ' '}${names[at]}` });
    },
];

/** The number line from 0 to 2 or 3, each whole cut into d steps. */
const fractionLine: Maker[] = [2, 3].flatMap((wholes): Maker[] => {
    const scene = (r: Rng) => {
        const d = int(r, 3, wholes === 2 ? 8 : 5);
        const ticks = wholes * d;
        const at = pick(r, Array.from({ length: ticks - 1 }, (_, i) => i + 1).filter((i) => i % d !== 0));
        return { d, ticks, at, labels: Array.from({ length: wholes + 1 }, (_, i) => String(i)) };
    };
    const hint = (d: number, zh: boolean) => (zh ? `0 到 1 分成 ${d} 格，一格是 {1/${d}}。從 0 開始數幾格？` : `One step is {1/${d}}. Count from 0`);
    const same = (at: number, d: number) => (at > d ? `${frac(at, d)} = ${mixed(at, d)}` : frac(at, d));
    return [
        (r, zh) => {
            const { d, ticks, at, labels } = scene(r);
            return one({ ask: zh ? '箭頭指多少？（用不到的格子空著）' : 'Arrow = ? (Boxes may stay empty)', line: ANY, answers: [0, at, d], anyForm: true, visual: { kind: 'line', ticks, every: d, labels, marks: [{ at }] }, visualFirst: true, hint: hint(d, zh), explain: zh ? `從 0 往右 ${at} 格：${same(at, d)}` : `${at} steps from 0: ${same(at, d)}` });
        },
        (r, zh) => {
            const { d, ticks, at, labels } = scene(r);
            const marks = threeTicks(r, at, ticks);
            const right = marks.find((m) => m.at === at)?.name;
            return one({ ask: WHERE(zh), line: r() < 0.5 ? mixed(at, d) : frac(at, d), options: marks.map((m) => m.name), right, visual: { kind: 'line', ticks, every: d, labels, marks }, visualFirst: true, hint: hint(d, zh), explain: zh ? `從 0 往右 ${at} 格：${same(at, d)}` : `${at} steps from 0: ${same(at, d)}` });
        },
    ];
});

const sameDenominator: Maker[] = [
    (r, zh) => {
        const d = int(r, 4, 10);
        const [a, b] = [int(r, 1, d - 1), int(r, 1, d - 1)];
        return one({ ask: EMPTY(zh), line: `${frac(a, d)} + ${frac(b, d)} = ${ANY}`, answers: [0, a + b, d], anyForm: true, visual: { kind: 'bars', rows: [{ num: a, den: d }, { num: b, den: d }] }, hint: zh ? `分母不變，把分子加起來。{${d}/${d}} 就是 1` : `Keep the bottom number and add the top numbers. {${d}/${d}} is 1`, explain: `${a} + ${b} = ${a + b} → ${mixed(a + b, d)}` });
    },
    (r, zh) => {
        const d = int(r, 4, 10);
        const b = int(r, 2, d - 1);
        const a = d + int(r, 1, b - 1); // a borrow is needed
        return one({ ask: EMPTY(zh), line: `${mixed(a, d)} − ${frac(b, d)} = ${ANY}`, answers: [0, a - b, d], anyForm: true, visual: { kind: 'bars', rows: [{ num: a, den: d }, { num: b, den: d }] }, hint: zh ? `分子不夠減，先把 1 換成 {${d}/${d}}` : `Not enough on top: change 1 into {${d}/${d}} first`, explain: `${frac(a, d)} − ${frac(b, d)} = ${mixed(a - b, d)}` });
    },
    (r, zh) => {
        const d = int(r, 4, 10);
        const a = int(r, 1, 2 * d - 1);
        let b = int(r, 1, 2 * d - 1);
        if (a === b) b = b > 1 ? b - 1 : b + 1;
        const right = a > b ? '＞' : '＜';
        const text = (n: number) => (n > d && r() < 0.5 ? mixed(n, d) : frac(n, d));
        const [x, y] = [text(a), text(b)];
        return one({ ask: zh ? '哪一個符號才對？' : 'Which sign is right?', line: `${x} ◯ ${y}`, options: ['＞', '＜', '＝'], right, visual: { kind: 'bars', rows: [{ num: a, den: d }, { num: b, den: d }] }, hint: zh ? `1 是 ${d} 個 {1/${d}}。全部換成 {1/${d}}，哪一個比較多份？` : `1 is ${d} pieces of {1/${d}}. Count all the pieces: which number has more?`, explain: `${x} ${right} ${y}` });
    },
];

const fractionTimes: Maker[] = [
    (r, zh) => {
        const d = int(r, 3, 9);
        const [a, n] = [int(r, 1, d - 1), int(r, 2, 6)];
        return one({ ask: EMPTY(zh), line: `${frac(a, d)} × ${n} = ${ANY}`, answers: [0, a * n, d], anyForm: true, visual: { kind: 'bars', rows: Array.from({ length: n }, () => ({ num: a, den: d })) }, hint: zh ? `分子乘 ${n}，分母不變；{${d}/${d}} 就是 1` : `Multiply only the top by ${n}. {${d}/${d}} is 1`, explain: `${a} × ${n} = ${a * n} → ${mixed(a * n, d)}` });
    },
    (r, zh) => {
        const d = int(r, 3, 7);
        const [w, a, n] = [int(r, 1, 2), int(r, 1, d - 1), int(r, 2, 4)];
        const top = (w * d + a) * n;
        return one({ ask: EMPTY(zh), line: `{${w} ${a}/${d}} × ${n} = ${ANY}`, answers: [0, top, d], anyForm: true, visual: { kind: 'pies', num: w * d + a, den: d }, hint: zh ? '整數和分數分開乘，再合起來；分數滿 1 就換成整數' : 'Multiply the whole number and the fraction, then add them', explain: `${w} × ${n} + ${frac(a * n, d)} = ${mixed(top, d)}` });
    },
];

const equalFractions: Maker[] = [
    (r, zh) => {
        const d = int(r, 2, 6);
        const [n, k] = [int(r, 1, d - 1), int(r, 2, d > 4 ? 2 : 4)];
        return one({ ask: zh ? '填入數字，讓兩個分數一樣大' : 'Make the fractions equal', line: `${frac(n, d)} = {[0]/${d * k}}`, answers: [n * k], visual: { kind: 'bars', rows: [{ num: n, den: d }, { num: 0, den: d * k }] }, visualFirst: true, hint: zh ? `看圖：上面塗的一格，下面切成 ${k} 小格。塗一樣長要幾格？` : `Look at the bars: each part above is ${k} parts below. How many make the same length?`, explain: `${n} × ${k} = ${n * k}` });
    },
    (r, zh) => {
        const d = int(r, 2, 6);
        const [n, k] = [int(r, 1, d - 1), int(r, 2, d > 4 ? 2 : 4)];
        return one({ ask: zh ? '填入數字，讓兩個分數一樣大' : 'Make the fractions equal', line: `${frac(n * k, d * k)} = {[0]/${d}}`, answers: [n], visual: { kind: 'bars', rows: [{ num: n * k, den: d * k }, { num: 0, den: d }] }, visualFirst: true, hint: zh ? `看圖：上面 ${k} 小格和下面一格一樣長。塗一樣長要幾格？` : `Look at the bars: ${k} parts above are as long as one part below. How many make the same length?`, explain: `${n * k} ÷ ${k} = ${n}` });
    },
    (r, zh) => {
        const d = int(r, 2, 5);
        const [n, k] = [int(r, 1, d - 1), int(r, 2, 3)];
        const right = frac(n * k, d * k);
        const wrong = [frac(n + k, d + k), frac(n * k, d), frac(n, d * k)];
        const options = mix(r, [right, wrong[0], wrong[1 + int(r, 0, 1)]]);
        const row = (text: string) => { const [num, den] = text.slice(1, -1).split('/').map(Number); return { num, den }; };
        return one({ ask: zh ? `哪一個和 ${frac(n, d)} 一樣大？` : `Which one equals ${frac(n, d)}?`, line: '', options, right, visual: { kind: 'bars', rows: [{ num: n, den: d }, ...options.map(row)] }, visualFirst: true, hint: zh ? '最上面是題目，下面依序是三個選項。哪一條塗得和它一樣長？' : 'The top bar is the question, the others are the three choices. Which one is coloured just as far?', explain: `${frac(n, d)} = ${right}` });
    },
];

// ---------- easy ways to calculate ----------

function easy(line: string, options: [string, string, string], answer: number, hint: [string, string]): (r: Rng, zh: boolean) => UnitQuestion {
    return (r, zh) => ({
        parts: [
            { ask: zh ? '哪一個算式的答案和它一樣，而且比較好算？' : 'Which one has the same answer but is easier to work out?', line, options: mix(r, [...options]), right: options[0], hint: zh ? hint[0] : hint[1], explain: `${line} = ${options[0]}` },
            { ask: zh ? '用好算的方法算出答案' : 'Now use the easy way', line: `${options[0]} = [0]`, answers: [answer], hint: zh ? '先算會變成整十、整百的部分，再算剩下的' : 'Start with the part that gives a round number, then do the rest', explain: `${options[0]} = ${answer}` },
        ],
    });
}
const easyWays: Maker[] = [
    (r, zh) => { const [a, b] = pick(r, [[25, 4], [125, 8], [50, 2]]); const n = int(r, 13, 39); return easy(`${a} × ${n} × ${b}`, [`${a} × ${b} × ${n}`, `${a} + ${b} × ${n}`, `(${a} + ${b}) × ${n}`], a * b * n, [`先找好朋友：${a} × ${b} = ${a * b}`, `Look for friends: ${a} × ${b} = ${a * b}`])(r, zh); },
    (r, zh) => { const n = int(r, 12, 48); return easy(`99 × ${n}`, [`100 × ${n} − ${n}`, `100 × ${n} − 1`, `100 × ${n} + ${n}`], 99 * n, [`99 個 ${n} 和 100 個 ${n} 差多少？`, `99 groups of ${n}: how far is that from 100 groups?`])(r, zh); },
    (r, zh) => { const n = int(r, 12, 48); return easy(`101 × ${n}`, [`100 × ${n} + ${n}`, `100 × ${n} + 1`, `100 × ${n} − ${n}`], 101 * n, [`101 個 ${n} 和 100 個 ${n} 差多少？`, `101 groups of ${n}: how far is that from 100 groups?`])(r, zh); },
    (r, zh) => { const b = notTen(r, 21, 78); const c = 100 - b; const a = 100 + notTen(r, 130, 480); return easy(`${a} − ${b} − ${c}`, [`${a} − (${b} + ${c})`, `${a} − ${b} + ${c}`, `${a} + (${b} + ${c})`], a - 100, [`一共要減掉多少？${b} + ${c} = 100`, `How much is taken away in all? ${b} + ${c} = 100`])(r, zh); },
    (r, zh) => { const a = notTen(r, 21, 78); const b = int(r, 123, 389); return easy(`${a} + ${b} + ${100 - a}`, [`${a} + ${100 - a} + ${b}`, `${a} × ${100 - a} + ${b}`, `${b} − ${a} − ${100 - a}`], 100 + b, [`先找加起來是 100 的兩個數`, `First find the two numbers that make 100`])(r, zh); },
    (r, zh) => { const a = notTen(r, 21, 78); const n = int(r, 6, 19); /* below 100 − a, or a wrong option would be equal */ return easy(`${n} × ${a} + ${n} × ${100 - a}`, [`${n} × (${a} + ${100 - a})`, `${n} × ${a} × ${100 - a}`, `(${n} + ${a}) × ${100 - a}`], n * 100, [`${a} 個 ${n} 加上 ${100 - a} 個 ${n}，一共幾個 ${n}？`, `${a} groups of ${n} and ${100 - a} groups of ${n}: how many groups in all?`])(r, zh); },
];

const MAKERS: Record<string, Maker[]> = {
    g_o4: easyWays,
    g_u1: [...conversions(LENGTH), toCm, toKm], g_u2: conversions(MASS), g_u3: conversions(TIME),
    g_u4: compoundSums([LENGTH[0], LENGTH[0], LENGTH[1], ...MASS]), g_u5: [...compoundSums([TIME[1], TIME[2]]), elapsed],
    g_dc1: placeValue, g_dc2: compareDecimals, g_dc3: decimalSums, g_dc4: [...decimalTimes, tenDecimalTimes], g_dc5: decimalLine,
    g_f1: fractionForms, g_f2: sameDenominator, g_f3: fractionTimes, g_f4: equalFractions, g_f5: fractionLine,
};

/** Two-step questions come in shorter sessions. */
export const unitCount = (skillId: string): number => (skillId === 'g_o4' ? 6 : 10);

/** A mix of all forms of the skill without repeating a question. */
export function buildUnitSession(skillId: string, lang: Language, rng: Rng): UnitQuestion[] {
    const makers = MAKERS[skillId];
    const total = unitCount(skillId);
    const out: UnitQuestion[] = [];
    const seen = new Set<string>();
    for (let round = 0; out.length < total && round < 60; round++) {
        for (const make of mix(rng, makers)) {
            if (out.length >= total) break;
            const q = make(rng, lang !== 'en');
            const id = q.parts[0].ask + q.parts[0].line + (q.parts[0].visual?.kind === 'grid' || q.parts[0].visual?.kind === 'line' ? JSON.stringify(q.parts[0].visual) : '') + (q.parts[0].line === '' ? [...(q.parts[0].options ?? [])].sort().join() : '');
            if (seen.has(id)) continue;
            seen.add(id);
            out.push(q);
        }
    }
    return mix(rng, out);
}

/** Fractions as plain text for screen readers. */
export const plainMath = (text: string): string => text.replace(/[{}]/g, '');

export const boxCount = (line: string): number => (line.match(/\[\d\]/g) ?? []).length;

/** Checks typed boxes. A free-form fraction may be a whole number alone or have no whole number. */
export function checkBoxes(part: UnitPart, typed: string[]): boolean {
    const want = part.answers ?? [];
    if (part.anyForm) {
        const value = (w: number, n: number, d: number) => ({ top: w * d + n, d });
        const wholeOnly = !!typed[0] && !typed[1] && !typed[2];
        const got = wholeOnly ? value(Number(typed[0]), 0, 1) : value(Number(typed[0] || 0), Number(typed[1] || NaN), Number(typed[2]));
        const goal = value(want[0], want[1], want[2]);
        return got.d > 0 && got.top * goal.d === goal.top * got.d;
    }
    return want.every((v, i) => (typed[i] ?? '') !== '' && Math.abs(Number(typed[i]) - v) < 1e-9);
}
