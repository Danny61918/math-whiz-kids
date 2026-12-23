export interface AudioService {
    playCorrect(): void;
    playIncorrect(): void;
    playGentleIncorrect(): void;
    playWin(): void;
    playStar(index: number): void;
    playReveal(rarity: number, gentle: boolean): void;
    playBlock(): void;
}

class WebAudioService implements AudioService {
    /** One shared context: browsers allow only a few, so one per sound would go silent after a while. */
    private ctx: AudioContext | null = null;

    private playTone(frequency: number, type: OscillatorType, duration: number) {
        const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;

        if (!this.ctx || this.ctx.state === 'closed') this.ctx = new Ctor();
        const ctx = this.ctx;
        if (ctx.state !== 'running') void ctx.resume().catch(() => undefined);
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(frequency, ctx.currentTime);

        gain.gain.setValueAtTime(0.1, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.00001, ctx.currentTime + duration);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start();
        osc.stop(ctx.currentTime + duration);
    }

    playCorrect() {
        this.playTone(660, 'sine', 0.1);
        setTimeout(() => this.playTone(880, 'sine', 0.2), 100);
    }

    playIncorrect() {
        this.playTone(330, 'sawtooth', 0.3);
        setTimeout(() => this.playTone(220, 'sawtooth', 0.4), 300);
    }

    playGentleIncorrect() {
        this.playTone(392, 'sine', 0.25);
    }

    playStar(index: number) {
        this.playTone(523.25 * 2 ** (index / 6), 'sine', 0.25);
    }

    playReveal(rarity: number, gentle: boolean) {
        this.playTone(440, 'sine', 0.15);
        setTimeout(() => this.playTone(660, 'sine', 0.2), 120);
        if (rarity >= 3 && !gentle) {
            [783.99, 987.77, 1174.66, 1567.98].forEach((freq, i) => {
                setTimeout(() => this.playTone(freq, 'triangle', 0.3), 300 + i * 130);
            });
        } else if (rarity >= 3) {
            setTimeout(() => this.playTone(880, 'sine', 0.4), 300);
        }
    }

    /** Soft wooden knock when a block is put down. */
    playBlock() {
        this.playTone(294, 'triangle', 0.09);
        setTimeout(() => this.playTone(440, 'sine', 0.07), 45);
    }

    playWin() {
        // Simple arpeggio
        [523.25, 659.25, 783.99, 1046.50].forEach((freq, i) => {
            setTimeout(() => this.playTone(freq, 'square', 0.2), i * 150);
        });
    }
}

export const audioService = new WebAudioService();
