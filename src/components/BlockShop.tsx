import React, { useId, useRef, useState } from 'react';
import { BLOCK_PRICE, blockPieces, type BlockGroup, type BlockPiece } from '../data/blocks';
import { useGameStore, type UserProfile } from '../store/useGameStore';
import { audioService } from '../services/audioService';
import { t, tp, type TranslationKey } from '../utils/i18n';
import { useModal } from '../utils/useModal';

interface Props {
    user: UserProfile;
    thumbs: Map<string, string>;
    onClose: () => void;
    onBought: (piece: BlockPiece) => void;
    onPractice: () => void;
}

const GROUPS: { id: BlockGroup; label: TranslationKey; icon: string }[] = [
    { id: 'build', label: 'blockGroupBuild', icon: '🏠' },
    { id: 'nature', label: 'blockGroupNature', icon: '🌳' },
    { id: 'friends', label: 'blockGroupFriends', icon: '🚀' },
];

/** Two steps on purpose: tap a piece to look at it, then the big button spends the coins. */
export const BlockShop: React.FC<Props> = ({ user, thumbs, onClose, onBought, onPractice }) => {
    const ref = useRef<HTMLDivElement>(null);
    const titleId = useId();
    const buyBlock = useGameStore((s) => s.buyBlock);
    const [group, setGroup] = useState<BlockGroup>('build');
    const [chosen, setChosen] = useState<BlockPiece | null>(null);
    useModal(ref, onClose);

    const lang = user.language;
    const price = BLOCK_PRICE[user.mode];
    const missing = price - user.coins;
    const nameOf = (p: BlockPiece) => (lang === 'en' ? p.nameEn : p.nameZh);

    const buy = () => {
        if (!chosen || !buyBlock(chosen.id)) return;
        audioService.playStar(3);
        onBought(chosen);
    };

    return (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-sky-950/50 sm:items-center sm:p-4" onClick={onClose}>
            <div
                ref={ref}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                onClick={(e) => e.stopPropagation()}
                className="flex max-h-[94dvh] w-full max-w-[720px] flex-col overflow-hidden rounded-t-3xl bg-amber-50 text-amber-950 shadow-2xl sm:rounded-3xl"
            >
                <div className="flex items-center gap-3 px-4 pt-3">
                    <h2 id={titleId} className="min-w-0 flex-1 truncate text-2xl font-black">🧱 {t('blockShop', lang)}</h2>
                    <span className="rounded-full bg-white px-4 py-2 text-lg font-black">🪙 {user.coins}</span>
                    <button onClick={onClose} aria-label={t('close', lang)} className="min-h-12 min-w-12 rounded-2xl border-2 border-amber-200 bg-white text-xl font-black">✕</button>
                </div>
                <p className="px-4 pt-1 text-base font-bold short:hidden">{t('blockShopHint', lang)}</p>
                <div className="grid grid-cols-3 gap-2 px-4 py-2">
                    {GROUPS.map((g) => (
                        <button
                            key={g.id}
                            aria-pressed={group === g.id}
                            onClick={() => { setGroup(g.id); setChosen(null); }}
                            className={`min-h-12 rounded-2xl px-1 text-base font-black ${group === g.id ? 'bg-pink-700 text-white' : 'border-2 border-amber-200 bg-white'}`}
                        >
                            {g.icon} {t(g.label, lang)}
                        </button>
                    ))}
                </div>
                <div className="grid min-h-0 flex-1 auto-rows-max grid-cols-3 gap-2 overflow-y-auto px-4 py-1 sm:grid-cols-5">
                    {blockPieces.filter((p) => p.group === group).map((p) => (
                        <button
                            key={p.id}
                            aria-pressed={chosen?.id === p.id}
                            onClick={() => setChosen(p)}
                            className={`flex flex-col items-center rounded-2xl border-4 bg-white px-1 pb-2 ${chosen?.id === p.id ? 'border-pink-600' : 'border-transparent'}`}
                        >
                            <img src={thumbs.get(p.id)} alt="" className="aspect-square w-full max-w-28" />
                            <span className="text-base font-black leading-tight">{nameOf(p)}</span>
                            <span className="text-sm font-bold text-slate-700">{tp('ownedCount', lang, { n: user.blocks[p.id] ?? 0 })}</span>
                        </button>
                    ))}
                </div>
                <div className="border-t-2 border-amber-200 bg-white p-3">
                    {missing > 0 ? (
                        <button onClick={onPractice} className="min-h-14 w-full rounded-2xl border-b-[6px] border-green-900 bg-green-700 px-3 text-lg font-black text-white active:translate-y-1 active:border-b-0">
                            {tp('needCoins', lang, { n: missing })} · {t('goPractice', lang)} ▶
                        </button>
                    ) : (
                        <button
                            onClick={buy}
                            disabled={!chosen}
                            className="min-h-14 w-full rounded-2xl border-b-[6px] border-pink-900 bg-pink-700 px-3 text-xl font-black text-white active:translate-y-1 active:border-b-0 disabled:border-slate-400 disabled:bg-slate-300 disabled:text-slate-700"
                        >
                            {chosen ? `${nameOf(chosen)} · ` : ''}{t('getBlock', lang)} 🪙 {price}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};
