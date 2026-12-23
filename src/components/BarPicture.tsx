import React from 'react';
import type { Picture } from '../data/wordTemplates';
import { t, tp, type Language } from '../utils/i18n';

interface Props {
    kind: Picture;
    a: number;
    b: number;
    labels: [string, string] | null;
    lang: Language;
}

const KNOWN = '#bae6fd';
const ASKED = '#fde68a';
const LINE = '#451a03';
const MAX_CELLS = 9;

/** Bar model of a one-step story. The yellow part with "?" is what the question asks for. */
export const BarPicture: React.FC<Props> = ({ kind, a, b, labels, lang }) => {
    const fmt = (n: number) => n.toLocaleString('en-US');
    const box = (x: number, y: number, w: number, text: string, fill = KNOWN, dashed = false) => (
        <g key={`${x}-${y}`}>
            <rect x={x} y={y} width={w} height={26} rx={4} fill={fill} stroke={LINE} strokeWidth={2} strokeDasharray={dashed ? '5 4' : undefined} />
            <text x={x + w / 2} y={y + 19} textAnchor="middle" fontSize={16} fontWeight={800} fill={LINE}>{text}</text>
        </g>
    );
    /** A bracket over or under a bar with its value. */
    const span = (x: number, w: number, y: number, text: string, asked = false) => (
        <g>
            <path d={`M${x} ${y + 5}V${y}H${x + w}V${y + 5}`} fill="none" stroke={LINE} strokeWidth={2} />
            {asked && <rect x={x + w / 2 - 14} y={y - 20} width={28} height={18} rx={5} fill={ASKED} stroke={LINE} strokeWidth={1.5} />}
            <text x={x + w / 2} y={y - 5} textAnchor="middle" fontSize={16} fontWeight={800} fill={LINE}>{text}</text>
        </g>
    );
    const name = (i: 0 | 1, y: number) => <text x={4} y={y + 19} fontSize={15} fontWeight={800} fill={LINE}>{labels?.[i] ?? ''}</text>;
    const cells = (y: number, count: number, text: (i: number) => string, fill: (i: number) => string) => {
        const n = count <= MAX_CELLS ? count : 5;
        const w = 232 / n;
        return Array.from({ length: n }, (_, i) => box(64 + i * w, y, w, count > MAX_CELLS && i === 3 ? '…' : text(i), fill(i)));
    };

    let body: React.ReactNode;
    if (kind === 'join') body = <>{span(30, 240, 26, '?', true)}{box(30, 38, 135, fmt(a))}{box(165, 38, 105, fmt(b))}</>;
    if (kind === 'part') body = <>{span(30, 240, 26, fmt(a))}{box(30, 38, 105, fmt(b))}{box(135, 38, 135, '?', ASKED)}</>;
    if (kind === 'compare') body = <>{name(0, 8)}{box(64, 8, 220, fmt(a))}{name(1, 44)}{box(64, 44, 140, fmt(b))}{box(204, 44, 80, '?', ASKED, true)}</>;
    if (kind === 'more') body = <>{name(0, 8)}{box(64, 8, 140, fmt(a))}{name(1, 48)}{box(64, 48, 140, '')}{box(204, 48, 80, `+${fmt(b)}`)}<rect x={64} y={48} width={220} height={26} rx={4} fill={ASKED} opacity={0.55} /><text x={134} y={67} textAnchor="middle" fontSize={17} fontWeight={900} fill={LINE}>?</text></>;
    if (kind === 'less') body = <>{name(0, 8)}{box(64, 8, 220, fmt(a))}{name(1, 44)}{box(64, 44, 140, '?', ASKED)}{box(204, 44, 80, fmt(b), 'white', true)}</>;
    if (kind === 'times')
        body = (
            <>
                <text x={4} y={22} fontSize={14} fontWeight={800} fill={LINE}>{t('pictureUnit', lang)}</text>
                {box(64, 4, Math.max(58, 232 / Math.min(b, MAX_CELLS)), fmt(a))}
                <text x={4} y={65} fontSize={14} fontWeight={800} fill={LINE}>{tp('pictureParts', lang, { n: fmt(b) })}</text>
                {cells(52, b, () => '', () => KNOWN)}
                <rect x={64} y={52} width={232} height={26} rx={4} fill={ASKED} opacity={0.55} />
                <text x={180} y={71} textAnchor="middle" fontSize={17} fontWeight={900} fill={LINE}>?</text>
            </>
        );
    if (kind === 'share')
        body = (
            <>
                {span(64, 232, 26, fmt(a))}
                <text x={4} y={57} fontSize={14} fontWeight={800} fill={LINE}>{tp('pictureParts', lang, { n: fmt(b) })}</text>
                {cells(38, b, (i) => (i === 0 ? '?' : ''), (i) => (i === 0 ? ASKED : KNOWN))}
            </>
        );
    return <svg viewBox="0 0 300 80" className="h-full max-h-[96px] w-full" aria-hidden="true" data-picture={kind}>{body}</svg>;
};
