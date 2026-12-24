import type { Skill } from '../data/skills';
import { t, tp, type Language } from './i18n';

/** "四上第 9 單元", "複習" or "挑戰". */
export function bookLabel(book: NonNullable<Skill['book']>, lang: Language): string {
    if (book === 'review') return t('bookReview', lang);
    if (book === 'extra') return t('bookExtra', lang);
    return tp(book.startsWith('4A') ? 'bookFirst' : 'bookSecond', lang, { n: book.slice(3) });
}

/** Splits "Doubles (e.g. 3+3)" style names into a main label and a smaller example line. */
export function nameParts(name: string): { main: string; example: string } {
    const m = /^(.*?)\s*([（(].*[）)])$/.exec(name);
    return m ? { main: m[1], example: m[2] } : { main: name, example: '' };
}
