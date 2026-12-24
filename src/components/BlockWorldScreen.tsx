import React, { useEffect, useRef, useState } from 'react';
import { BLOCK_COLORS, BLOCK_COLOR_NAMES, blockPieces, getBlockPiece, type BlockPiece } from '../data/blocks';
import { NIGHT_SKY, getIslandTheme, islandThemes } from '../data/islands';
import { newlyFinished } from '../data/missions';
import { useCurrentUser, useGameStore, type UserProfile } from '../store/useGameStore';
import { audioService } from '../services/audioService';
import { WORLD_SIZE, availableCount, buildOccupancy, fits, rotatedSize, type PlacedBlock, type Rotation, type Vec3 } from '../utils/blockWorld';
import { t, tp } from '../utils/i18n';
import { useModal } from '../utils/useModal';
import { WorldEngine, type EngineCallbacks, type HeldPiece } from '../world3d/engine';
import { petThumbnails, pieceThumbnails } from '../world3d/models';
import { BlockShop } from './BlockShop';
import { MissionDialog, PhotoDialog } from './IslandDialogs';
import { PetDialog } from './PetDialog';
import { TopBar } from './TopBar';
import { petKinds, type PetId } from '../data/pets';
import { isAwake, petStage } from '../utils/pets';
import { dayKey } from '../utils/streak';

interface Props {
    startInShop: boolean;
    onBack: () => void;
}

const UNDO_LIMIT = 30;
const toolBtn = 'flex min-h-14 min-w-14 shrink-0 flex-col items-center justify-center rounded-2xl px-2 font-black leading-tight shadow-md transition active:scale-95';
const nextTurn = (r: Rotation) => ((r + 1) % 4) as Rotation;

function loadThumbnails(): Map<string, string> | null {
    try {
        petThumbnails(petKinds.map((p) => p.id));
        return pieceThumbnails(blockPieces.map((p) => p.id)); // one shared map
    } catch {
        return null; // no WebGL
    }
}

export default function BlockWorldScreen({ startInShop, onBack }: Props) {
    const user = useCurrentUser();
    const [thumbs] = useState(loadThumbnails);
    if (!user) return null;
    if (!thumbs) {
        return (
            <div className="flex min-h-dvh flex-col gap-6 bg-sky-300 p-4">
                <TopBar lang={user.language} isKinder={user.mode === 'kinder'} onBack={onBack} title={t('worldTitle', user.language)} />
                <p role="alert" className="rounded-2xl bg-white p-5 text-xl font-black text-amber-950">{t('worldNoWebgl', user.language)}</p>
            </div>
        );
    }
    return <Island user={user} thumbs={thumbs} startInShop={startInShop} onBack={onBack} />;
}

const Swatches: React.FC<{ value: number; user: UserProfile; onPick: (c: number) => void }> = ({ value, user, onPick }) => (
    <div className="flex min-w-0 gap-1 overflow-x-auto px-1 py-1">
        {BLOCK_COLORS.map((hex, i) => (
            <button
                key={hex}
                onClick={() => onPick(i)}
                aria-pressed={value === i}
                aria-label={tp('colorLabel', user.language, { name: BLOCK_COLOR_NAMES[i][user.language === 'en' ? 'en' : 'zh'] })}
                className={`h-12 w-12 shrink-0 rounded-full border-4 ${value === i ? 'border-slate-900' : 'border-slate-300'}`}
                style={{ backgroundColor: hex }}
            />
        ))}
    </div>
);

const Island: React.FC<{ user: UserProfile; thumbs: Map<string, string> } & Props> = ({ user, thumbs, startInShop, onBack }) => {
    const setWorld = useGameStore((s) => s.setWorld);
    const setTheme = useGameStore((s) => s.setTheme);
    const finishMissions = useGameStore((s) => s.finishMissions);
    const holder = useRef<HTMLDivElement>(null);
    const engine = useRef<WorldEngine | null>(null);
    const callbacks = useRef<EngineCallbacks | null>(null);
    const toastTimer = useRef<number | undefined>(undefined);
    const [held, setHeld] = useState<HeldPiece | null>(null);
    const [selectedId, setSelectedId] = useState<number | null>(null);
    const [shopOpen, setShopOpen] = useState(startInShop);
    const [askCollect, setAskCollect] = useState(false);
    const [undoStack, setUndoStack] = useState<PlacedBlock[][]>([]);
    const [toast, setToast] = useState<string | null>(null);
    const [walking, setWalking] = useState(false);
    const [night, setNight] = useState(false);
    const [missionsOpen, setMissionsOpen] = useState(false);
    const [petsOpen, setPetsOpen] = useState(false);
    const joys = useRef(new Map<PetId, string>()); // shown when the pet dialog closes
    const [photo, setPhoto] = useState<Blob | null>(null);
    const theme = getIslandTheme(user.theme, user.missions.length);

    const lang = user.language;
    const world = user.world;
    const selected = world.find((b) => b.id === selectedId) ?? null;
    const nameOf = (p: BlockPiece) => (lang === 'en' ? p.nameEn : p.nameZh);
    const tray = blockPieces.map((piece) => ({ piece, left: availableCount(user.blocks, world, piece.id) })).filter((e) => e.left > 0);

    const say = (text: string, ms = 1800) => {
        setToast(text);
        window.clearTimeout(toastTimer.current);
        toastTimer.current = window.setTimeout(() => setToast(null), ms);
    };

    const checkMissions = (blocks: PlacedBlock[]) => {
        const done = newlyFinished(blocks, user.missions);
        if (done.length === 0) return;
        finishMissions(done.map((m) => m.id));
        const before = user.missions.length;
        const opened = islandThemes.filter((x) => x.needs > before && x.needs <= before + done.length).at(-1);
        const last = done[done.length - 1];
        const name = lang === 'en' ? last.titleEn : last.titleZh;
        say(opened ? tp('themeToast', lang, { name, theme: `${opened.icon} ${lang === 'en' ? opened.nameEn : opened.nameZh}` }) : tp('missionToast', lang, { name }), 4500);
        audioService.playWin();
    };

    const commit = (next: PlacedBlock[]) => {
        setUndoStack((s) => [...s, world].slice(-UNDO_LIMIT));
        setWorld(next);
        audioService.playBlock();
        checkMissions(next);
    };

    const toggleWalking = () => {
        if (walking) {
            engine.current?.stopWalking();
            setWalking(false);
            return;
        }
        setHeld(null);
        setSelectedId(null);
        if (engine.current?.startWalking(user.avatar, user.mode === 'kinder' ? '#ec4899' : '#2563eb')) {
            setWalking(true);
            say(t('walkHint', lang), 4000);
        } else say(t('walkNoRoom', lang));
    };

    const takePhoto = async () => {
        const picture = await engine.current?.photo(tp('photoCaption', lang, { name: user.name, day: dayKey(new Date()) }));
        if (picture) setPhoto(picture);
    };

    const today = dayKey(new Date());
    const hungry = user.pets.some((p) => !isAwake(p, today));
    const newcomer = petKinds.some((k) => k.free && user.missions.includes(k.mission) && !user.pets.some((p) => p.id === k.id));

    const petTapped = (id: PetId) => {
        const pet = user.pets.find((p) => p.id === id);
        if (!pet) return;
        if (!isAwake(pet, dayKey(new Date()))) return setPetsOpen(true);
        engine.current?.petJoy(id);
        say(tp('petHappy', lang, { name: pet.name }));
        audioService.playStar(3);
    };

    const closePets = () => {
        setPetsOpen(false);
        const news = [...joys.current];
        joys.current.clear();
        for (const [id] of news) engine.current?.petJoy(id);
        const last = news.at(-1);
        if (last) say(last[1], 3000);
    };

    const select = (id: number | null) => setSelectedId(id);

    const undo = () => {
        const previous = undoStack.at(-1);
        if (!previous) return;
        setUndoStack(undoStack.slice(0, -1));
        setHeld(null);
        setSelectedId(null);
        setWorld(previous);
        audioService.playBlock();
    };

    const hold = (piece: BlockPiece) => {
        setSelectedId(null);
        setHeld(held?.piece === piece.id && held.movingId === undefined ? null : { piece: piece.id, color: piece.color, r: held?.r ?? 0 });
    };

    const place = ([x, y, z]: Vec3) => {
        if (!held) return;
        const { movingId } = held;
        if (movingId !== undefined) {
            commit(world.map((b) => (b.id === movingId ? { ...b, x, y, z, r: held.r, c: held.color } : b)));
            setHeld(null);
            setSelectedId(movingId);
            return;
        }
        const left = availableCount(user.blocks, world, held.piece);
        if (left < 1) return;
        const id = world.reduce((m, b) => Math.max(m, b.id), 0) + 1;
        commit([...world, { id, piece: held.piece, x, y, z, r: held.r, c: held.color }]);
        if (left === 1) setHeld(null);
    };

    const turnSelected = () => {
        const piece = selected && getBlockPiece(selected.piece);
        if (!selected || !piece) return;
        const r = nextTurn(selected.r);
        const [w, , d] = rotatedSize(piece, selected.r);
        const [w2, , d2] = rotatedSize(piece, r);
        const spot = (at: number, size: number, size2: number) => Math.min(WORLD_SIZE - size2, Math.max(0, Math.floor(at + (size - size2) / 2)));
        const x = spot(selected.x, w, w2);
        const z = spot(selected.z, d, d2);
        if (fits(buildOccupancy(world, selected.id), piece, r, [x, selected.y, z])) commit(world.map((b) => (b.id === selected.id ? { ...b, x, z, r } : b)));
        else say(t('worldNoTurn', lang));
    };

    const putBack = () => {
        commit(world.filter((b) => b.id !== selectedId));
        setSelectedId(null);
    };

    useEffect(() => {
        callbacks.current = { onPlace: place, onBlocked: () => say(t('worldFull', lang)), onSelect: select, onWalk: (arrived) => !arrived && say(t('walkBlocked', lang), 2500), onPet: petTapped };
    });

    useEffect(() => {
        if (!holder.current) return;
        const created = new WorldEngine(holder.current, {
            onPlace: (spot) => callbacks.current?.onPlace(spot),
            onBlocked: () => callbacks.current?.onBlocked(),
            onSelect: (id) => callbacks.current?.onSelect(id),
            onWalk: (arrived) => callbacks.current?.onWalk(arrived),
            onPet: (id) => callbacks.current?.onPet(id),
        });
        created.setBlocks(useGameStore.getState().users[user.id]?.world ?? [], false);
        engine.current = created;
        return () => {
            engine.current = null;
            created.dispose();
        };
    }, [user.id]);

    useEffect(() => engine.current?.setBlocks(world), [world]);
    useEffect(() => engine.current?.setPets(user.pets.map((p) => ({ id: p.id, stage: petStage(p.meals), awake: isAwake(p, today) }))), [user.pets, today]);
    useEffect(() => engine.current?.setTheme(theme), [theme]);
    useEffect(() => engine.current?.setNight(night), [night]);
    useEffect(() => engine.current?.setHeld(held), [held]);
    useEffect(() => engine.current?.setSelected(selectedId), [selectedId]);
    useEffect(() => () => window.clearTimeout(toastTimer.current), []);

    const heldPiece = held && getBlockPiece(held.piece);
    const selectedPiece = selected && getBlockPiece(selected.piece);
    const hint = toast ?? (held ? t('worldHintPlace', lang) : world.length === 0 ? t('worldHintPick', lang) : null);

    return (
        <div className="relative h-dvh select-none overflow-hidden font-sans text-amber-950" style={{ background: `linear-gradient(${(night ? NIGHT_SKY : theme.sky).join(',')})` }}>
            {(night || theme.stars) && <div aria-hidden="true" className="island-stars absolute inset-0" />}
            <div ref={holder} data-testid="island" className="absolute inset-0" />

            <div className={`pointer-events-none absolute inset-x-0 top-0 p-3 [&_button]:pointer-events-auto max-[480px]:[&_h1]:text-xl ${night || theme.stars ? '[&_h1]:text-white' : ''}`}>
                <TopBar
                    lang={lang}
                    isKinder={user.mode === 'kinder'}
                    onBack={onBack}
                    title={t('worldTitle', lang)}
                    right={
                        <button onClick={() => setShopOpen(true)} className="flex min-h-14 items-center gap-2 rounded-2xl border-b-[5px] border-pink-900 bg-pink-700 px-4 text-lg font-black text-white active:translate-y-1 active:border-b-0">
                            🧱 <span className="hidden sm:inline">{t('blockShop', lang)}</span> 🪙 {user.coins}
                        </button>
                    }
                />
                {hint && (
                    <p role="status" className="mx-auto mt-2 w-fit max-w-full rounded-full bg-white/90 px-4 py-2 text-center text-base font-black shadow">{hint}</p>
                )}
            </div>

            <div className="absolute right-3 top-1/2 flex -translate-y-1/2 flex-col gap-2 short:top-20 short:translate-y-0 short:flex-row">
                <button onClick={() => engine.current?.zoom(0.8)} aria-label={t('zoomIn', lang)} className={`${toolBtn} bg-white text-3xl`}>＋</button>
                <button onClick={() => engine.current?.zoom(1.25)} aria-label={t('zoomOut', lang)} className={`${toolBtn} bg-white text-3xl`}>－</button>
                <button onClick={() => engine.current?.resetView()} aria-label={t('resetView', lang)} className={`${toolBtn} bg-white text-3xl`}>🏝️</button>
                {world.length > 0 && !walking && <button onClick={() => setAskCollect(true)} aria-label={t('collectAll', lang)} className={`${toolBtn} bg-white text-3xl`}>📦</button>}
            </div>

            <div className="absolute left-3 top-[44%] flex -translate-y-1/2 flex-col gap-2 short:top-20 short:translate-y-0 short:flex-row">
                <button onClick={toggleWalking} className={`${toolBtn} min-w-16 text-sm text-white ${walking ? 'bg-pink-700' : 'bg-green-700'}`}>
                    <span aria-hidden="true" className="text-2xl leading-none">{walking ? '🧱' : '🚶'}</span>{t(walking ? 'buildMode' : 'walkMode', lang)}
                </button>
                <button
                    onClick={() => {
                        checkMissions(world);
                        setMissionsOpen(true);
                    }}
                    className={`${toolBtn} min-w-16 bg-white text-sm`}
                >
                    <span aria-hidden="true" className="text-2xl leading-none">🏆</span>{t('missionsShort', lang)}
                </button>
                <button onClick={() => setPetsOpen(true)} className={`${toolBtn} relative min-w-16 bg-white text-sm`}>
                    <span aria-hidden="true" className="text-2xl leading-none">🐾</span>{t('petsButton', lang)}
                    {(hungry || newcomer) && <span aria-hidden="true" className="absolute -right-2 -top-2 text-xl leading-none">{newcomer ? '🎁' : '🍚'}</span>}
                </button>
                <button onClick={() => setNight(!night)} className={`${toolBtn} min-w-16 bg-white text-sm`}>
                    <span aria-hidden="true" className="text-2xl leading-none">{night ? '☀️' : '🌙'}</span>{t(night ? 'nightOff' : 'nightOn', lang)}
                </button>
                <button onClick={() => void takePhoto()} className={`${toolBtn} min-w-16 bg-white text-sm`}>
                    <span aria-hidden="true" className="text-2xl leading-none">📷</span>{t('photoButton', lang)}
                </button>
            </div>

            {!walking && <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2 p-2 short:flex-row short:items-center">
                {held && heldPiece && (
                    <div className="mx-auto flex max-w-full items-center gap-2 rounded-3xl short:order-2 short:mx-0 short:max-w-[56%] bg-white/95 p-2 shadow-lg">
                        <button onClick={() => setHeld({ ...held, r: nextTurn(held.r) })} className={`${toolBtn} text-sm bg-sky-700 text-white`}><span className="text-2xl leading-none">🔄</span>{t('turnBlock', lang)}</button>
                        {heldPiece.tint && <Swatches user={user} value={held.color} onPick={(color) => setHeld({ ...held, color })} />}
                        <button onClick={() => setHeld(null)} className={`${toolBtn} text-sm bg-slate-700 text-white`}><span className="text-2xl leading-none">✕</span>{t('dropHeld', lang)}</button>
                    </div>
                )}
                {!held && selected && selectedPiece && (
                    <div className="mx-auto flex max-w-full items-center gap-2 rounded-3xl short:order-2 short:mx-0 short:max-w-[56%] bg-white/95 p-2 shadow-lg">
                        <button
                            onClick={() => {
                                setHeld({ piece: selected.piece, color: selected.c, r: selected.r, movingId: selected.id });
                                setSelectedId(null);
                            }}
                            className={`${toolBtn} text-sm bg-sky-700 text-white`}
                        >
                            <span className="text-2xl leading-none">✋</span>{t('moveBlock', lang)}
                        </button>
                        <button onClick={turnSelected} className={`${toolBtn} text-sm bg-sky-700 text-white`}><span className="text-2xl leading-none">🔄</span>{t('turnBlock', lang)}</button>
                        {selectedPiece.tint && <Swatches user={user} value={selected.c} onPick={(c) => commit(world.map((b) => (b.id === selected.id ? { ...b, c } : b)))} />}
                        <button onClick={putBack} className={`${toolBtn} text-sm bg-amber-800 text-white`}><span className="text-2xl leading-none">📦</span>{t('putBack', lang)}</button>
                    </div>
                )}
                <div className="mx-auto flex w-full min-w-0 max-w-[900px] items-center short:flex-1 gap-2 rounded-3xl bg-white/95 p-2 shadow-lg">
                    <button onClick={undo} disabled={undoStack.length === 0} className={`${toolBtn} text-sm bg-amber-200 disabled:opacity-50`}><span className="text-2xl leading-none">↩</span>{t('undo', lang)}</button>
                    <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto py-1 pr-1">
                        {tray.length === 0 && <p className="self-center px-2 text-base font-black">{t('worldEmptyTray', lang)}</p>}
                        {tray.map(({ piece, left }) => {
                            const active = held?.piece === piece.id && held.movingId === undefined;
                            return (
                                <button
                                    key={piece.id}
                                    onClick={() => hold(piece)}
                                    aria-pressed={active}
                                    aria-label={tp('blockLeft', lang, { name: nameOf(piece), n: left })}
                                    className={`relative h-[72px] w-[72px] shrink-0 rounded-2xl border-4 transition active:scale-95 ${active ? 'border-pink-600 bg-pink-100' : 'border-transparent bg-sky-100'}`}
                                >
                                    <img src={thumbs.get(piece.id)} alt="" draggable={false} className="h-full w-full" />
                                    <span className="absolute bottom-0 right-0 min-w-6 rounded-full bg-slate-900 px-1.5 text-sm font-black text-white">{left}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>}

            {missionsOpen && <MissionDialog user={user} onTheme={setTheme} onClose={() => setMissionsOpen(false)} />}
            {petsOpen && <PetDialog user={user} pictures={thumbs} onClose={closePets} onPractice={onBack} onJoy={(id, message) => joys.current.set(id, message)} />}
            {photo && <PhotoDialog user={user} photo={photo} fileName={`island-${dayKey(new Date())}.png`} onClose={() => setPhoto(null)} />}
            {shopOpen && (
                <BlockShop
                    user={user}
                    thumbs={thumbs}
                    onClose={() => setShopOpen(false)}
                    onPractice={onBack}
                    onBought={(piece) => {
                        setShopOpen(false);
                        engine.current?.stopWalking();
                        setWalking(false);
                        setSelectedId(null);
                        setHeld({ piece: piece.id, color: piece.color, r: 0 });
                    }}
                />
            )}
            {askCollect && (
                <CollectDialog
                    user={user}
                    onClose={() => setAskCollect(false)}
                    onYes={() => {
                        setAskCollect(false);
                        setHeld(null);
                        setSelectedId(null);
                        commit([]);
                    }}
                />
            )}
        </div>
    );
};

const CollectDialog: React.FC<{ user: UserProfile; onClose: () => void; onYes: () => void }> = ({ user, onClose, onYes }) => {
    const ref = useRef<HTMLDivElement>(null);
    useModal(ref, onClose);
    return (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-sky-950/50 p-4">
            <div ref={ref} role="alertdialog" aria-modal="true" aria-label={t('collectAll', user.language)} className="w-full max-w-sm rounded-3xl bg-white p-5 text-center shadow-2xl">
                <p className="text-xl font-black">📦 {t('collectAllAsk', user.language)}</p>
                <div className="mt-4 grid grid-cols-2 gap-3">
                    <button data-autofocus onClick={onClose} className="min-h-14 rounded-2xl border-2 border-slate-300 bg-slate-100 text-lg font-black">{t('cancel', user.language)}</button>
                    <button onClick={onYes} className="min-h-14 rounded-2xl bg-amber-800 text-lg font-black text-white">{t('collectAllYes', user.language)}</button>
                </div>
            </div>
        </div>
    );
};
