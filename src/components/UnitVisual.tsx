import React from 'react';
import type { Visual } from '../utils/units';

const INK = '#451a03';
const FILL = '#38bdf8';
const EMPTY = '#ffffff';

const Grid: React.FC<{ hundredths: number }> = ({ hundredths }) => {
    const squares = Math.max(1, Math.ceil(hundredths / 100));
    return (
        <svg viewBox={`0 0 ${squares * 112 - 8} 104`} className="h-full max-h-[clamp(96px,15.5dvh,170px)] w-full" aria-hidden="true">
            {Array.from({ length: squares }, (_, s) => (
                <g key={s} transform={`translate(${s * 112 + 2} 2)`}>
                    {/* Filled column by column: a full column is 0.1. */}
                    {Array.from({ length: 100 }, (_, i) => (
                        <rect key={i} x={Math.floor(i / 10) * 10} y={(i % 10) * 10} width={10} height={10} fill={s * 100 + i < hundredths ? FILL : EMPTY} stroke="#94a3b8" strokeWidth={0.5} />
                    ))}
                    {Array.from({ length: 11 }, (_, i) => <path key={i} d={`M${i * 10} 0V100`} stroke={INK} strokeWidth={i % 10 === 0 ? 2 : 1} />)}
                    <path d="M0 0H100M0 100H100" stroke={INK} strokeWidth={2} />
                </g>
            ))}
        </svg>
    );
};

const Pies: React.FC<{ num: number; den: number }> = ({ num, den }) => {
    const count = Math.max(1, Math.ceil(num / den));
    const point = (i: number) => {
        const a = (i / den) * Math.PI * 2 - Math.PI / 2;
        return `${(28 * Math.cos(a)).toFixed(2)} ${(28 * Math.sin(a)).toFixed(2)}`;
    };
    return (
        <svg viewBox={`0 0 ${count * 64} 60`} className="h-full max-h-[clamp(56px,9.5dvh,96px)] w-full" aria-hidden="true">
            {Array.from({ length: count }, (_, p) => (
                <g key={p} transform={`translate(${p * 64 + 32} 30)`} stroke={INK} strokeWidth={1.5}>
                    {Array.from({ length: den }, (_, i) => (
                        <path key={i} d={`M0 0L${point(i)}A28 28 0 0 1 ${point(i + 1)}Z`} fill={p * den + i < num ? FILL : EMPTY} />
                    ))}
                </g>
            ))}
        </svg>
    );
};

/** Fraction bars on one scale: every row has the same whole. */
const Bars: React.FC<{ rows: { num: number; den: number }[] }> = ({ rows }) => {
    const wholes = Math.max(1, ...rows.map((r) => Math.ceil(r.num / r.den)));
    const h = rows.length > 3 ? 14 : 24;
    const w = 300 / wholes;
    return (
        <svg viewBox={`-2 -2 304 ${rows.length * (h + 6)}`} className="h-full max-h-[clamp(48px,9.5dvh,96px)] w-full" aria-hidden="true">
            {rows.map((r, y) => (
                <g key={y} transform={`translate(0 ${y * (h + 6)})`} stroke={INK}>
                    {Array.from({ length: wholes * r.den }, (_, i) => <rect key={i} x={(i * w) / r.den} y={0} width={w / r.den} height={h} fill={i < r.num ? FILL : EMPTY} strokeWidth={1} />)}
                    {Array.from({ length: wholes }, (_, i) => <rect key={`w${i}`} x={i * w} y={0} width={w} height={h} fill="none" strokeWidth={2.5} />)}
                </g>
            ))}
        </svg>
    );
};

const TICK = '#94a3b8';
const NumberLine: React.FC<{ visual: Extract<Visual, { kind: 'line' }> }> = ({ visual: { ticks, every, labels, marks } }) => {
    const x = (i: number) => 22 + (i * 276) / ticks;
    return (
        <svg viewBox="0 0 320 84" className="h-full max-h-[clamp(68px,10.6dvh,110px)] w-full" aria-hidden="true">
            <path d="M6 48H312M306 42L313 48L306 54" stroke={INK} strokeWidth={2.5} fill="none" />
            {Array.from({ length: ticks + 1 }, (_, i) => <path key={i} d={i % every === 0 ? `M${x(i)} 38V58` : `M${x(i)} 42V54`} stroke={i % every === 0 ? INK : TICK} strokeWidth={i % every === 0 ? 3 : 2} />)}
            {labels.map((label, i) => <text key={i} x={x(i * every)} y={77} textAnchor="middle" fontSize={19} fontWeight={900} fill={INK}>{label}</text>)}
            {marks.map((m) => (
                <g key={m.at} fill="#be185d">
                    <path d={`M${x(m.at)} 38l-6 -10h12z`} />
                    {m.name ? <text x={x(m.at)} y={24} textAnchor="middle" fontSize={19} fontWeight={900}>{m.name}</text> : <path d={`M${x(m.at) - 2} 10h4v19h-4z`} />}
                </g>
            ))}
        </svg>
    );
};

/** Picture for a question: number line, conversion step, hundred square, pies, fraction bars or numbers lined up by the point. */
export const UnitVisual: React.FC<{ visual: Visual }> = ({ visual }) => {
    if (visual.kind === 'grid') return <Grid hundredths={visual.hundredths} />;
    if (visual.kind === 'pies') return <Pies num={visual.num} den={visual.den} />;
    if (visual.kind === 'bars') return <Bars rows={visual.rows} />;
    if (visual.kind === 'line') return <NumberLine visual={visual} />;
    if (visual.kind === 'column')
        return (
            <div className="mx-auto w-fit font-mono text-xl font-black leading-tight text-amber-950">
                {visual.rows.map((row, i) => (
                    <div key={i} className={`flex justify-end gap-2 ${visual.op && i === visual.rows.length - 1 ? 'border-b-[3px] border-amber-950' : ''}`}>
                        {visual.op && i === visual.rows.length - 1 && <span className="mr-auto">{visual.op}</span>}
                        <span>{row}</span>
                    </div>
                ))}
            </div>
        );
    return (
        <div className="flex items-center justify-center gap-2 text-base font-black text-amber-950">
            <span className="rounded-xl border-2 border-sky-700 bg-sky-100 px-3 py-1.5 text-lg">1 {visual.big}</span>
            <span className="flex flex-col whitespace-nowrap text-center leading-tight">
                <span>× {visual.factor} →</span>
                <span>← ÷ {visual.factor}</span>
            </span>
            <span className="rounded-xl border-2 border-sky-700 bg-sky-100 px-3 py-1.5 text-lg">{visual.factor} {visual.small}</span>
        </div>
    );
};
