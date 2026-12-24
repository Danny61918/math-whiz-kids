import React, { useRef, useState } from 'react';
import { MEAL_PRICE, PET_NAME_MAX, petKinds, petPrice, type PetId, type PetKind } from '../data/pets';
import { buildMissions } from '../data/missions';
import { audioService } from '../services/audioService';
import { useGameStore, type UserProfile } from '../store/useGameStore';
import { t, tp } from '../utils/i18n';
import { cleanPetName, isAwake, mealsToGrow, type Pet } from '../utils/pets';
import { dayKey } from '../utils/streak';
import { useModal } from '../utils/useModal';
import { petPicture } from '../world3d/models';

interface Props {
    user: UserProfile;
    pictures: Map<string, string>;
    onClose: () => void;
    onPractice: () => void;
    /** Something nice happened: shown on the island once the dialog is closed. */
    onJoy: (id: PetId, message: string) => void;
}

const green = 'min-h-14 rounded-2xl border-b-[5px] border-green-900 bg-green-700 px-3 text-lg font-black leading-tight text-white transition active:translate-y-1 active:border-b-0';
const plain = 'min-h-12 rounded-2xl border-2 border-slate-300 bg-slate-100 px-3 text-base font-black';

/** Feeding, growing, naming and taking in animals. */
export const PetDialog: React.FC<Props> = ({ user, pictures, onClose, onPractice, onJoy }) => {
    const ref = useRef<HTMLDivElement>(null);
    const adoptPet = useGameStore((s) => s.adoptPet);
    const feedPet = useGameStore((s) => s.feedPet);
    const renamePet = useGameStore((s) => s.renamePet);
    const [naming, setNaming] = useState<PetKind | null>(null);
    const [draft, setDraft] = useState('');
    useModal(ref, () => (naming ? setNaming(null) : onClose()));

    const lang = user.language;
    const en = lang === 'en';
    const today = dayKey(new Date());
    const meal = MEAL_PRICE[user.mode];
    const kindName = (kind: PetKind) => (en ? kind.nameEn : kind.nameZh);
    const ownedPet = (kind: PetKind) => user.pets.find((p) => p.id === kind.id);

    const startNaming = (kind: PetKind) => {
        setDraft(ownedPet(kind)?.name ?? '');
        setNaming(kind);
    };

    const confirmName = () => {
        if (!naming) return;
        const name = cleanPetName(draft);
        if (ownedPet(naming)) renamePet(naming.id, name);
        else if (adoptPet(naming.id, name)) {
            audioService.playWin();
            onJoy(naming.id, tp('petHello', lang, { name }));
        }
        setNaming(null);
    };

    const feed = (pet: Pet) => {
        const result = feedPet(pet.id);
        if (!result) return;
        if (result === 'grew') audioService.playWin();
        else audioService.playCorrect();
        onJoy(pet.id, tp(result === 'grew' ? 'petGrew' : 'petHappy', lang, { name: pet.name }));
    };

    /** The button that spends coins, or the way to earn the missing ones. */
    const payButton = (price: number, label: string, pay: () => void) =>
        user.coins >= price ? (
            <button onClick={pay} className={green}>{label} {price > 0 ? `🪙 ${price}` : t('petFree', lang)}</button>
        ) : (
            <button onClick={onPractice} className="min-h-14 rounded-2xl border-2 border-green-800 bg-green-50 px-3 text-base font-black leading-tight text-green-950">{tp('petNeed', lang, { n: price - user.coins })} · {t('goPractice', lang)} ▶</button>
        );

    const card = (kind: PetKind) => {
        const pet = ownedPet(kind);
        const awake = pet ? isAwake(pet, today) : true;
        const open = user.missions.includes(kind.mission);
        const mission = buildMissions.find((m) => m.id === kind.mission);
        const left = pet ? mealsToGrow(pet.meals) : null;
        return (
            <li key={kind.id} data-pet={kind.id} className={`grid grid-cols-[88px_1fr] items-center gap-x-3 gap-y-2 rounded-2xl border-[3px] p-2 ${pet ? (awake ? 'border-green-500 bg-green-50' : 'border-indigo-200 bg-indigo-50') : 'border-slate-200 bg-white'}`}>
                <img src={pictures.get(petPicture(kind.id, awake))} alt="" className={`h-[88px] w-[88px] ${pet || open ? '' : 'opacity-50 grayscale'}`} />
                <div className="min-w-0">
                    <div className="flex items-center justify-between gap-2">
                        <h3 className="min-w-0 truncate text-xl font-black leading-tight">{pet?.name ?? kindName(kind)}</h3>
                        {pet && <button onClick={() => startNaming(kind)} aria-label={`${t('petRename', lang)}: ${pet.name}`} className="min-h-12 min-w-12 shrink-0 rounded-2xl border-2 border-slate-300 bg-white text-lg">✏️</button>}
                    </div>
                    {pet && <p className="text-base font-bold leading-snug">{left === null ? `⭐ ${t('petGrown', lang)}` : `🌱 ${tp('petGrowIn', lang, { n: left })}`}</p>}
                    {!pet && !open && mission && <p className="text-base font-bold leading-snug">🔒 {tp('petLocked', lang, { name: en ? mission.titleEn : mission.titleZh })}</p>}
                </div>
                {pet && awake && <p className="col-span-2 rounded-xl bg-white px-3 py-1.5 text-center text-base font-black text-green-900">😋 {t('petFull', lang)}</p>}
                {pet && !awake && (
                    <div className="col-span-2 grid gap-1.5">
                        <p className="text-center text-base font-bold leading-snug">{t('petAsleep', lang)}</p>
                        {payButton(meal, `🍚 ${t('petFeed', lang)}`, () => feed(pet))}
                    </div>
                )}
                {!pet && open && <div className="col-span-2 grid">{payButton(petPrice(kind, user.mode), `🏠 ${t('petAdopt', lang)}`, () => startNaming(kind))}</div>}
            </li>
        );
    };

    return (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-sky-950/50 p-3">
            <div ref={ref} role="dialog" aria-modal="true" aria-label={t('petsTitle', lang)} className="flex max-h-full w-full max-w-[720px] flex-col gap-2 rounded-3xl bg-white p-4 text-amber-950 shadow-2xl">
                <div className="flex shrink-0 items-center gap-2">
                    <h2 className="min-w-0 flex-1 text-2xl font-black">🐾 {t('petsTitle', lang)}</h2>
                    <span className="rounded-full bg-amber-100 px-3 py-2 text-lg font-black">🪙 {user.coins}</span>
                    <button data-autofocus onClick={naming ? () => setNaming(null) : onClose} aria-label={t('close', lang)} className="min-h-12 min-w-12 rounded-2xl border-2 border-slate-300 bg-slate-100 text-xl font-black">✕</button>
                </div>
                {naming ? (
                    <div className="flex min-h-0 flex-col gap-3 overflow-y-auto sm:mx-auto sm:w-[420px]">
                        <img src={pictures.get(petPicture(naming.id, true))} alt={kindName(naming)} className="mx-auto h-32 w-32 short:hidden" />
                        <p className="text-center text-xl font-black">{t('petNameAsk', lang)}</p>
                        <div className="grid grid-cols-3 gap-2">
                            {(en ? naming.ideasEn : naming.ideasZh).map((idea) => (
                                <button key={idea} aria-pressed={draft === idea} onClick={() => setDraft(idea)} className={`min-h-14 rounded-2xl border-4 text-lg font-black ${draft === idea ? 'border-pink-600 bg-pink-50' : 'border-sky-200 bg-sky-50'}`}>{idea}</button>
                            ))}
                        </div>
                        <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={PET_NAME_MAX * 2} aria-label={t('petNameType', lang)} placeholder={`✏️ ${t('petNameType', lang)}`} className="min-h-14 rounded-2xl border-[3px] border-slate-300 px-4 text-center text-xl font-black placeholder:text-slate-600" />
                        <div className="grid grid-cols-2 gap-2">
                            <button onClick={() => setNaming(null)} className={plain}>{t('cancel', lang)}</button>
                            <button onClick={confirmName} disabled={!cleanPetName(draft)} className={`${green} disabled:border-slate-400 disabled:bg-slate-300 disabled:text-slate-700`}>
                                {ownedPet(naming) ? `${t('petRename', lang)} ✅` : `${t('petAdopt', lang)} ${petPrice(naming, user.mode) > 0 ? `🪙 ${petPrice(naming, user.mode)}` : t('petFree', lang)}`}
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="flex min-h-0 flex-col gap-2 overflow-y-auto">
                        <p className="text-base font-semibold leading-snug">{t('petRule', lang)}</p>
                        <ul className="grid gap-2 sm:grid-cols-2">{petKinds.map(card)}</ul>
                    </div>
                )}
            </div>
        </div>
    );
};
