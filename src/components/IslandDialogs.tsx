import React, { useEffect, useRef, useState } from 'react';
import { islandThemes } from '../data/islands';
import { buildMissions } from '../data/missions';
import type { UserProfile } from '../store/useGameStore';
import { t, tp } from '../utils/i18n';
import { useModal } from '../utils/useModal';

const shell = 'fixed inset-0 z-40 flex items-center justify-center bg-sky-950/50 p-3';
const closeBtn = 'min-h-14 rounded-2xl border-2 border-slate-300 bg-slate-100 px-4 text-lg font-black';

/** Building ideas and the scenery they open. */
export const MissionDialog: React.FC<{ user: UserProfile; onTheme: (id: string) => void; onClose: () => void }> = ({ user, onTheme, onClose }) => {
    const ref = useRef<HTMLDivElement>(null);
    useModal(ref, onClose);
    const lang = user.language;
    const en = lang === 'en';
    const finished = user.missions.length;
    return (
        <div className={shell}>
            <div ref={ref} role="dialog" aria-modal="true" aria-label={t('missionsTitle', lang)} className="flex max-h-full w-full max-w-[640px] flex-col gap-3 rounded-3xl bg-white p-4 shadow-2xl">
                <div className="flex items-center justify-between gap-2">
                    <h2 className="text-2xl font-black">🏆 {t('missionsTitle', lang)} {finished} / {buildMissions.length}</h2>
                    <button data-autofocus onClick={onClose} className={closeBtn}>{t('close', lang)}</button>
                </div>
                <div className="flex min-h-0 flex-col gap-3 overflow-y-auto">
                    <div role="group" aria-label={t('themesTitle', lang)}>
                        <h3 className="mb-1 text-lg font-black">{t('themesTitle', lang)}</h3>
                        <div className="grid grid-cols-5 gap-1.5">
                            {islandThemes.map((theme) => {
                                const open = theme.needs <= finished;
                                return (
                                    <button
                                        key={theme.id}
                                        onClick={() => onTheme(theme.id)}
                                        disabled={!open}
                                        aria-pressed={user.theme === theme.id}
                                        className={`flex min-h-[76px] flex-col items-center justify-center rounded-2xl border-4 px-0.5 text-sm font-black leading-tight ${user.theme === theme.id ? 'border-pink-600 bg-pink-50' : open ? 'border-sky-200 bg-sky-50' : 'border-slate-200 bg-slate-100 text-slate-600'}`}
                                    >
                                        <span aria-hidden="true" className="text-3xl leading-none">{open ? theme.icon : '🔒'}</span>
                                        {en ? theme.nameEn : theme.nameZh}
                                        {!open && <span>🏆 {theme.needs}</span>}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                    <ul className="grid gap-2 sm:grid-cols-2">
                        {buildMissions.map((m) => {
                            const done = user.missions.includes(m.id);
                            return (
                                <li key={m.id} className={`flex items-center gap-3 rounded-2xl border-2 px-3 py-2 ${done ? 'border-green-600 bg-green-50' : 'border-slate-200 bg-white'}`}>
                                    <span aria-hidden="true" className="text-3xl">{m.icon}</span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-lg font-black leading-tight">{en ? m.titleEn : m.titleZh}</span>
                                        <span className="block text-base font-semibold leading-snug">{en ? m.hintEn : m.hintZh}</span>
                                    </span>
                                    {done && <span role="img" aria-label={t('missionDone', lang)} className="text-2xl">✅</span>}
                                </li>
                            );
                        })}
                    </ul>
                </div>
            </div>
        </div>
    );
};

/** Shows the picture first; it is only saved when the button is pressed. */
export const PhotoDialog: React.FC<{ user: UserProfile; photo: Blob; fileName: string; onClose: () => void }> = ({ user, photo, fileName, onClose }) => {
    const ref = useRef<HTMLDivElement>(null);
    useModal(ref, onClose);
    const lang = user.language;
    const [url, setUrl] = useState<string>();
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        const reader = new FileReader();
        reader.onload = () => setUrl(String(reader.result));
        reader.readAsDataURL(photo);
        return () => reader.abort();
    }, [photo]);

    const save = async () => {
        const file = new File([photo], fileName, { type: 'image/png' });
        const touch = window.matchMedia('(pointer: coarse)').matches;
        if (touch && navigator.canShare?.({ files: [file] })) {
            try {
                await navigator.share({ files: [file] });
            } catch (error) {
                // Closing the share sheet is not an error.
                if (!(error instanceof DOMException && error.name === 'AbortError')) setFailed(true);
            }
            return;
        }
        if (!url) return;
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        link.click();
    };

    return (
        <div className={shell}>
            <div ref={ref} role="dialog" aria-modal="true" aria-label={t('photoTitle', lang)} className="flex max-h-full w-full max-w-[640px] flex-col gap-3 rounded-3xl bg-white p-4 shadow-2xl">
                <img src={url} alt={t('photoTitle', lang)} className="min-h-0 flex-1 rounded-2xl object-contain" />
                {failed && <p role="alert" className="text-center text-base font-bold">{t('photoFailed', lang)}</p>}
                <div className="grid shrink-0 grid-cols-2 gap-3">
                    <button onClick={onClose} className={closeBtn}>{t('close', lang)}</button>
                    <button data-autofocus onClick={() => void save()} className="min-h-14 rounded-2xl bg-sky-700 text-lg font-black text-white">💾 {t('photoSave', lang)}</button>
                </div>
                <p className="text-center text-sm font-semibold">{tp('photoHint', lang, { name: fileName })}</p>
            </div>
        </div>
    );
};
