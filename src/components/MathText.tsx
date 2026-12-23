import React from 'react';

const TOKEN = /(\{[^}]*\}|\[\d\])/;

/** Text with real fractions: "{3/4}", "{1 3/4}", and answer boxes "[0]" drawn by `box`. */
export const MathText: React.FC<{ text: string; box?: (index: number) => React.ReactNode }> = ({ text, box }) => {
    const piece = (part: string, key: React.Key): React.ReactNode => {
        const b = /^\[(\d)\]$/.exec(part);
        if (b) return <React.Fragment key={key}>{box?.(Number(b[1]))}</React.Fragment>;
        const f = /^\{(?:(\S+) )?([^/\s]+)\/([^}]+)\}$/.exec(part);
        if (!f) return <React.Fragment key={key}>{part}</React.Fragment>;
        const plain = !part.includes('[');
        return (
            <span key={key} role={plain ? 'math' : undefined} aria-label={plain ? part.slice(1, -1) : undefined} className="mx-0.5 inline-flex items-center gap-1 whitespace-nowrap align-middle">
                {f[1] && <span>{piece(f[1], 'w')}</span>}
                <span className="inline-flex flex-col items-center leading-none">
                    <span className="px-1 pb-0.5">{piece(f[2], 'n')}</span>
                    <span className="w-full border-t-[3px] border-current px-1 pt-0.5 text-center">{piece(f[3], 'd')}</span>
                </span>
            </span>
        );
    };
    const parts = (s: string) => s.split(TOKEN).filter((x) => x !== '').map(piece);
    // The answer side never breaks apart, so a box stays next to its unit.
    const at = text.lastIndexOf(' = ');
    if (at < 0 || !box) return <>{parts(text)}</>;
    return (
        <>
            {parts(text.slice(0, at))} <span className="inline-block whitespace-nowrap">{parts(text.slice(at + 1))}</span>
        </>
    );
};
