import React, { useRef, useState } from 'react';
import { useGameStore, useLanguage, type UserProfile } from '../store/useGameStore';
import { storageService } from '../services/storageService';
import { BEFORE_IMPORT_KEY, makeBackup, readBackup, type SavedState } from '../utils/backup';
import { t, tp, type Language } from '../utils/i18n';
import type { Mistake } from '../utils/mistakes';
import { advise, lastDays, mistakeCounts, stepRates, weekSummary } from '../utils/report';
import { dayKey } from '../utils/streak';
import { useModal } from '../utils/useModal';
import { TopBar } from './TopBar';

const card = 'rounded-3xl bg-white p-4 text-amber-950 shadow';
const heading = 'mb-2 text-xl font-black leading-tight';
const bigBtn = 'min-h-14 rounded-2xl px-4 text-lg font-black transition active:translate-y-0.5 disabled:bg-slate-200 disabled:text-slate-600';

function newRiddle() {
    const a = 13 + Math.floor(Math.random() * 7);
    const b = 6 + Math.floor(Math.random() * 4);
    const c = 21 + Math.floor(Math.random() * 40);
    return { text: `${a} × ${b} + ${c}`, answer: a * b + c };
}

/** Everything a parent wants to know, plus the backup. A small sum keeps children from wandering in. */
export const ParentScreen: React.FC<{ onBack: () => void }> = ({ onBack }) => {
    const lang = useLanguage();
    const [riddle, setRiddle] = useState(newRiddle);
    const [text, setText] = useState('');
    const [wrong, setWrong] = useState(false);
    const [open, setOpen] = useState(false);

    const check = (e: React.FormEvent) => {
        e.preventDefault();
        if (Number(text) === riddle.answer) setOpen(true);
        else {
            setWrong(true);
            setText('');
            setRiddle(newRiddle());
        }
    };

    return (
        <div className="min-h-dvh bg-gradient-to-b from-sky-200 to-emerald-100 px-4 pb-10 pt-4 font-sans">
            <div className="mx-auto flex w-full max-w-[720px] flex-col gap-4">
                <TopBar lang={lang} isKinder={false} onBack={onBack} title={t('parentTitle', lang)} />
                {open ? (
                    <Report lang={lang} />
                ) : (
                    <form onSubmit={check} className={`${card} flex flex-col gap-3 text-center`}>
                        <p className="text-lg font-bold">{t('parentGate', lang)}</p>
                        <label className="text-3xl font-black">
                            {riddle.text} ={' '}
                            <input value={text} onChange={(e) => setText(e.target.value.replace(/\D/g, ''))} inputMode="numeric" autoComplete="off" maxLength={4} aria-label={riddle.text} className="h-14 w-28 rounded-xl border-4 border-sky-600 text-center" />
                        </label>
                        {wrong && <p role="alert" className="text-base font-bold">{t('parentGateWrong', lang)}</p>}
                        <button type="submit" disabled={text === ''} className={`${bigBtn} bg-green-700 text-white`}>{t('submit', lang)}</button>
                    </form>
                )}
            </div>
        </div>
    );
};

const Report: React.FC<{ lang: Language }> = ({ lang }) => {
    const users = useGameStore((s) => s.users);
    const currentUserId = useGameStore((s) => s.currentUserId);
    const [chosen, setChosen] = useState<string | null>(currentUserId);
    const list = Object.values(users);
    const user = (chosen && users[chosen]) || list[0];
    return (
        <>
            {list.length > 1 && (
                <div role="group" aria-label={t('whoIsPlaying', lang)} className="flex flex-wrap gap-2">
                    {list.map((u) => (
                        <button key={u.id} onClick={() => setChosen(u.id)} aria-pressed={u.id === user?.id} className={`min-h-14 rounded-2xl border-4 px-4 text-lg font-black text-amber-950 ${u.id === user?.id ? 'border-green-700 bg-green-100' : 'border-transparent bg-white'}`}>
                            {u.avatar} {u.name}
                        </button>
                    ))}
                </div>
            )}
            {user && <ChildReport key={user.id} user={user} lang={lang} />}
            <Backup lang={lang} />
        </>
    );
};

function mistakeText(m: Mistake): { sum: string; given: string; right: string } {
    const f = (n: number | null) => (n === null ? '?' : n.toLocaleString('en-US'));
    const rest = (r: number | undefined) => (r === undefined ? '' : ` … ${f(r)}`);
    return { sum: `${f(m.left)} ${m.operator} ${f(m.right)}${m.result === null ? '' : ` = ${f(m.result)}`}`, given: f(m.given) + rest(m.givenRemainder), right: f(m.answer) + rest(m.remainder) };
}

const ChildReport: React.FC<{ user: UserProfile; lang: Language }> = ({ user, lang }) => {
    const [today] = useState(() => new Date());
    const [all, setAll] = useState(false);
    const week = weekSummary(user.history, today);
    const firstDay = Object.keys(user.history).sort()[0];
    const monthAgo = lastDays(30, today)[0];
    const kinds = mistakeCounts(user.mistakes, monthAgo).slice(0, 4);
    const caught = user.mistakes.filter((m) => m.day >= monthAgo && m.outcome === 'fixed').length;
    const steps = stepRates(user.wordSteps);
    const advice = advise(user, today);
    const adviceText =
        advice.type === 'word' ? tp('advice_word', lang, { step: t(`wsn_${advice.step}`, lang) }) : advice.type === 'care' ? tp('advice_care', lang, { kind: t(`mk_${advice.kind}`, lang) }) : t(`advice_${advice.type}`, lang);
    const latest = [...user.mistakes].reverse().slice(0, all ? 50 : 8);
    const weekday = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(lang === 'en' ? 'en-US' : 'zh-TW', { weekday: 'short' });

    return (
        <>
            <section className={`${card} border-4 border-green-600`}>
                <h2 className={heading}>💡 {t('adviceTitle', lang)}</h2>
                <p className="text-lg font-bold">{adviceText}</p>
            </section>

            <section className={card}>
                <h2 className={heading}>{t('weekTitle', lang)}</h2>
                <div className="grid grid-cols-3 gap-2 text-center">
                    {[
                        [`${week.activeDays} / 7`, t('weekDays', lang)],
                        [String(week.answered), t('weekAnswered', lang)],
                        [week.answered > 0 ? `${Math.round((week.correct / week.answered) * 100)}%` : '–', t('weekRate', lang)],
                    ].map(([value, label]) => (
                        <div key={label} className="rounded-2xl bg-sky-50 px-1 py-2">
                            <div className="text-2xl font-black">{value}</div>
                            <div className="text-sm font-bold">{label}</div>
                        </div>
                    ))}
                </div>
                <div className="mt-3 grid grid-cols-7 gap-1 text-center text-sm font-bold">
                    {week.days.map((d) => (
                        <div key={d.day} className={`rounded-xl py-1 ${d.answered > 0 ? 'bg-green-200' : 'bg-slate-100'}`}>
                            <div>{weekday(d.day)}</div>
                            <div className="text-base font-black">{d.answered || '·'}</div>
                        </div>
                    ))}
                </div>
                <p className="mt-2 text-sm font-semibold">{firstDay ? tp('historySince', lang, { day: firstDay }) : t('historyNone', lang)}</p>
            </section>

            {steps.length > 0 && (
                <section className={card}>
                    <h2 className={heading}>{t('stepsTitle', lang)}</h2>
                    <ul className="flex flex-col gap-1 text-lg font-bold">
                        {steps.map((s) => (
                            <li key={s.step} className="flex justify-between gap-2 border-b border-slate-200 py-1">
                                <span>{t(`wsn_${s.step}`, lang)}</span>
                                <span>{tp('stepRate', lang, { n: s.right, total: s.total })}</span>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            <section className={card}>
                <h2 className={heading}>{t('mistakesTitle', lang)}</h2>
                {user.mistakes.length === 0 ? (
                    <p className="text-lg font-bold">{t('mistakesNone', lang)}</p>
                ) : (
                    <>
                        {kinds.length > 0 && (
                            <div className="mb-2 flex flex-wrap gap-2">
                                {kinds.map((k) => (
                                    <span key={k.kind} className="rounded-full bg-amber-100 px-3 py-1 text-base font-black">{t(`mk_${k.kind}`, lang)} × {k.count}</span>
                                ))}
                            </div>
                        )}
                        {caught > 0 && <p className="mb-2 text-base font-bold text-green-800">{tp('mistakesCaught', lang, { n: caught })}</p>}
                        <ul className="flex flex-col text-base font-bold">
                            {latest.map((m) => {
                                const x = mistakeText(m);
                                return (
                                    <li key={m.id} className="border-t border-slate-200 py-2">
                                        <div className="text-lg font-black">{x.sum}</div>
                                        <div>{tp('mistakeLine', lang, { given: x.given, right: x.right })}</div>
                                        <div className="text-sm font-semibold">{m.day} · {t(`mk_${m.kind}`, lang)}{m.outcome !== 'missed' && ` · ${t(m.outcome === 'fixed' ? 'mistakeFixed' : 'mistakeNudged', lang)}`}</div>
                                    </li>
                                );
                            })}
                        </ul>
                        {!all && user.mistakes.length > latest.length && <button onClick={() => setAll(true)} className={`${bigBtn} w-full bg-sky-100`}>{t('showMore', lang)}</button>}
                        <p className="mt-2 text-sm font-semibold">{t('mistakesGuess', lang)}</p>
                    </>
                )}
            </section>
        </>
    );
};

const Backup: React.FC<{ lang: Language }> = ({ lang }) => {
    const replaceAll = useGameStore((s) => s.replaceAll);
    const input = useRef<HTMLInputElement>(null);
    const [pending, setPending] = useState<SavedState | null>(null);
    const [message, setMessage] = useState<string | null>(null);
    const [canUndo, setCanUndo] = useState(() => storageService.getItem<string>(BEFORE_IMPORT_KEY) !== null);

    const save = () => {
        const url = URL.createObjectURL(new Blob([makeBackup(useGameStore.getState())], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `math-whiz-kids-${dayKey(new Date())}.json`;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
        setMessage(t('backupSaved', lang));
    };

    const load = async (file: File | undefined) => {
        if (!file) return;
        const result = readBackup(await file.text());
        if (result.ok) {
            setMessage(null);
            setPending(result.state);
        } else setMessage(t(result.reason === 'newer' ? 'backupNewer' : 'backupBad', lang));
    };

    const replace = (state: SavedState) => {
        // The progress of today goes to a second place first; without that nothing is replaced.
        const before = makeBackup(useGameStore.getState());
        storageService.setItem(BEFORE_IMPORT_KEY, before);
        setPending(null);
        if (storageService.getItem<string>(BEFORE_IMPORT_KEY) !== before) {
            setMessage(t('backupNoSpace', lang));
            return;
        }
        replaceAll(state);
        setCanUndo(true);
        setMessage(t('backupLoaded', lang));
    };

    const undo = () => {
        const result = readBackup(storageService.getItem<string>(BEFORE_IMPORT_KEY) ?? '');
        if (result.ok) replace(result.state);
        else setMessage(t('backupBad', lang));
    };

    return (
        <section className={card}>
            <h2 className={heading}>💾 {t('backupTitle', lang)}</h2>
            <p className="mb-3 text-base font-semibold">{t('backupWhy', lang)}</p>
            <div className="grid gap-2 sm:grid-cols-2">
                <button onClick={save} className={`${bigBtn} bg-sky-700 text-white`}>{t('backupSave', lang)}</button>
                <button onClick={() => input.current?.click()} className={`${bigBtn} border-2 border-sky-700 bg-white`}>{t('backupLoad', lang)}</button>
                {canUndo && <button onClick={undo} className={`${bigBtn} bg-amber-200 sm:col-span-2`}>↩ {t('backupUndo', lang)}</button>}
            </div>
            <input
                ref={input}
                type="file"
                accept="application/json,.json"
                className="hidden"
                data-testid="backup-file"
                onChange={(e) => {
                    void load(e.target.files?.[0]);
                    e.target.value = '';
                }}
            />
            {message && <p role="status" className="mt-3 rounded-xl bg-amber-100 px-3 py-2 text-base font-black">{message}</p>}
            {pending && <ConfirmImport lang={lang} state={pending} onClose={() => setPending(null)} onYes={() => replace(pending)} />}
        </section>
    );
};

const ConfirmImport: React.FC<{ lang: Language; state: SavedState; onClose: () => void; onYes: () => void }> = ({ lang, state, onClose, onYes }) => {
    const ref = useRef<HTMLDivElement>(null);
    useModal(ref, onClose);
    return (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-sky-950/50 p-4">
            <div ref={ref} role="alertdialog" aria-modal="true" aria-label={t('backupLoad', lang)} className="w-full max-w-sm rounded-3xl bg-white p-5 text-center shadow-2xl">
                <p className="text-xl font-black">{t('backupAsk', lang)}</p>
                <ul className="my-3 text-lg font-bold">
                    {Object.values(state.users).map((u) => <li key={u.id}>{u.avatar} {u.name} · 🪙 {u.coins}</li>)}
                </ul>
                <div className="grid grid-cols-2 gap-3">
                    <button data-autofocus onClick={onClose} className={`${bigBtn} border-2 border-slate-300 bg-slate-100`}>{t('cancel', lang)}</button>
                    <button onClick={onYes} className={`${bigBtn} bg-amber-800 text-white`}>{t('backupYes', lang)}</button>
                </div>
            </div>
        </div>
    );
};
