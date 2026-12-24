import type { Line, VoiceLang } from '../data/kinderPlay';

const KEY = 'math-whiz-kids-voice';

/** The spoken language is separate from the language of the buttons: a child may read English words but listen in Chinese. */
export function savedVoice(): VoiceLang {
    try {
        return localStorage.getItem(KEY) === 'en' ? 'en' : 'zh';
    } catch {
        return 'zh';
    }
}
export function saveVoice(lang: VoiceLang): void {
    try {
        localStorage.setItem(KEY, lang);
    } catch {
        // Private browsing: the choice lasts until the page is closed.
    }
}

const url = (line: Line, lang: VoiceLang) => `${import.meta.env.BASE_URL}voice/${lang}/${line.id}.mp3`;

/** One element for everything: tablets only let a page speak through an element that was started by a tap. */
let player: HTMLAudioElement | null = null;
let queue: string[] = [];

function next(): void {
    const src = queue.shift();
    if (!player || !src) return;
    player.src = src;
    // Blocked or missing sound must never stop the game: the picture and the 🔊 button are still there.
    player.play().catch(() => undefined);
}

export const voice = {
    /** Says the sentences one after another, instead of whatever is being said now. */
    say(lines: Line[], lang: VoiceLang): void {
        if (!player) {
            player = new Audio();
            player.addEventListener('ended', next);
            player.addEventListener('error', next);
        }
        queue = lines.map((l) => url(l, lang));
        next();
    },
    stop(): void {
        queue = [];
        player?.pause();
    },
    preload(lines: Line[], lang: VoiceLang): void {
        for (const line of lines) void fetch(url(line, lang)).catch(() => undefined);
    },
};
