import React from 'react';
import type { StoryPuzzle, TenPuzzle } from '../utils/kinderPlay';
import { t, type Language } from '../utils/i18n';

const CELL = 'flex size-[clamp(24px,min(6.8vw,4.6dvh),42px)] items-center justify-center rounded-full border-2';
const FRAME = 'grid grid-cols-5 gap-1 rounded-2xl border-[3px] p-1.5';
const cells = (n: number) => Array.from({ length: n }, (_, i) => i);

interface TenProps {
    puzzle: TenPuzzle;
    moved: number;
    onMove?: () => void; // one ball or one passenger; absent when the picture is only for looking
    lang: Language;
}

/** A ten-frame (or a bus with ten seats) that the child fills one tap at a time. */
export const TenPicture: React.FC<TenProps> = ({ puzzle, moved, onMove, lang }) => {
    const { a, b, type } = puzzle;
    const bus = type === 'friend';
    const frame = cells(10).map((i) => (
        <span key={i} className={`${CELL} ${i < a ? 'border-amber-700 bg-amber-400' : i < a + moved ? 'animate-star-pop border-sky-900 bg-sky-500' : 'border-dashed border-slate-500 bg-white'}`}>
            {bus && i < a + moved && <span className="text-[clamp(16px,min(5vw,3.4dvh),32px)] leading-none">{i < a ? '😀' : '🐻'}</span>}
        </span>
    ));
    if (bus) {
        return (
            <button onClick={onMove} disabled={!onMove} aria-label={t('playSeat', lang)} data-testid="mover" className="relative mb-3 rounded-[28px] border-b-[6px] border-red-900 bg-red-500 p-3 pb-6 transition active:translate-y-0.5 disabled:active:translate-y-0">
                <span className={`${FRAME} border-red-900 bg-red-100`}>{frame}</span>
                <span aria-hidden="true" className="absolute -bottom-3 left-8 size-8 rounded-full border-[6px] border-slate-900 bg-slate-300" />
                <span aria-hidden="true" className="absolute -bottom-3 right-8 size-8 rounded-full border-[6px] border-slate-900 bg-slate-300" />
            </button>
        );
    }
    return (
        <div className="flex items-center justify-center gap-2">
            <div className={`${FRAME} ${a + moved === 10 ? 'border-green-700 bg-green-100' : 'border-amber-700 bg-amber-50'}`}>{frame}</div>
            <button onClick={onMove} disabled={!onMove} aria-label={t('playMove', lang)} data-testid="mover" className={`${FRAME} border-sky-700 bg-sky-50 transition active:scale-95 disabled:active:scale-100`}>
                {cells(10).map((i) => <span key={i} className={`${CELL} ${i < b - moved ? 'border-sky-800 bg-sky-400' : 'border-transparent'}`} />)}
            </button>
        </div>
    );
};

const ITEM = 'flex items-center justify-center leading-none';
const BIG = 'text-[clamp(24px,min(7.4vw,5dvh),48px)]';
/** Nine in a row have to fit a phone. */
const ROW = 'text-[clamp(16px,min(5.6vw,4.2dvh),28px)]';

/** What happens in a story: more arrive, some leave, or two rows are matched one to one. */
export const StoryPicture: React.FC<{ puzzle: StoryPuzzle; showRest: boolean }> = ({ puzzle, showRest }) => {
    const { story, a, b } = puzzle;
    if (story.kind === 'compare') {
        return (
            <div className="grid gap-1 rounded-3xl border-4 border-green-700/40 bg-white px-2 py-1.5">
                {[a, b].map((n, row) => (
                    <div key={row} className="flex items-center gap-2">
                        <span className="shrink-0 text-[clamp(28px,min(8vw,6dvh),52px)] leading-none">{story.owners?.[row]}</span>
                        <div className="grid" style={{ gridTemplateColumns: `repeat(${a}, 1fr)` }}>
                            {cells(n).map((i) => <span key={i} className={`${ITEM} ${ROW} rounded-lg border-2 ${row === 0 && i >= b && showRest ? 'border-pink-600 bg-pink-100' : 'border-transparent'}`}>{story.item}</span>)}
                        </div>
                    </div>
                ))}
            </div>
        );
    }
    const total = story.kind === 'join' ? a + b : a;
    const late = story.kind === 'join' ? a : a - b; // from this one on something happens
    return (
        <div className="grid grid-cols-5 gap-x-2 gap-y-1 overflow-hidden rounded-3xl border-4 border-green-700/40 bg-gradient-to-b from-sky-50 to-green-100 px-4 py-2">
            {cells(total).map((i) => (
                <span key={i} className={`${ITEM} ${BIG} ${i >= late ? (story.kind === 'join' ? 'animate-story-come' : 'animate-story-go') : ''}`} style={i >= late ? { animationDelay: `${1.8 + (i - late) * 0.35}s` } : undefined}>
                    {story.item}
                </span>
            ))}
        </div>
    );
};
