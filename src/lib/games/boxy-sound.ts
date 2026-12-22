/**
 * Every sound in Boxy McSquares, made on the spot with the Web Audio API: no
 * files to download, and a rescue can rise in pitch with your streak.
 */

/** A major pentatonic scale, in semitones: any two notes of it sound fine together. */
const SCALE = [0, 2, 4, 7, 9];
const BASE_HZ = 392;

function noteHz(step: number) {
	const octave = Math.floor(step / SCALE.length);
	return BASE_HZ * 2 ** (octave + SCALE[step % SCALE.length] / 12);
}

interface Tone {
	type?: OscillatorType;
	from: number;
	/** Glides here by the end. Defaults to `from`. */
	to?: number;
	seconds: number;
	volume?: number;
	/** Seconds from now. */
	delay?: number;
}

export class Sound {
	muted = false;
	#context: AudioContext | null = null;
	#out: GainNode | null = null;

	/** Call from a tap or click: browsers won't start audio without one. */
	unlock() {
		if (this.muted) return;
		if (!this.#context) {
			this.#context = new AudioContext({ latencyHint: 'interactive' });
			// A blast is many sounds at once: keep the sum from clipping.
			const limiter = this.#context.createDynamicsCompressor();
			this.#out = this.#context.createGain();
			this.#out.gain.value = 0.5;
			this.#out.connect(limiter).connect(this.#context.destination);
		}
		if (this.#context.state !== 'running') this.#context.resume().catch(() => {});
	}

	destroy() {
		this.#context?.close().catch(() => {});
		this.#context = null;
	}

	#tone({ type = 'sine', from, to = from, seconds, volume = 0.3, delay = 0 }: Tone) {
		const context = this.#context;
		if (!context || !this.#out || this.muted || context.state !== 'running') return;
		const start = context.currentTime + delay;
		const oscillator = context.createOscillator();
		const gain = context.createGain();
		oscillator.type = type;
		oscillator.frequency.setValueAtTime(from, start);
		oscillator.frequency.exponentialRampToValueAtTime(to, start + seconds);
		// A few milliseconds of attack, or every note starts with a click.
		gain.gain.setValueAtTime(0.0001, start);
		gain.gain.exponentialRampToValueAtTime(volume, start + 0.006);
		gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
		oscillator.connect(gain).connect(this.#out);
		oscillator.start(start);
		oscillator.stop(start + seconds + 0.02);
	}

	/** Climbs the scale with the streak, then stays near the top of it. */
	rescue(streak: number, delay = 0) {
		const step = streak <= 15 ? streak - 1 : 10 + ((streak - 1) % 5);
		const hz = noteHz(step);
		this.#tone({ from: hz * 0.6, to: hz, seconds: 0.09, volume: 0.35, delay });
		this.#tone({
			type: 'triangle',
			from: hz,
			seconds: 0.2,
			volume: 0.28,
			delay: delay + 0.03,
		});
	}

	split() {
		this.#tone({ type: 'triangle', from: 300, to: 900, seconds: 0.12, volume: 0.25 });
		this.#tone({
			type: 'triangle',
			from: 380,
			to: 1150,
			seconds: 0.12,
			volume: 0.25,
			delay: 0.07,
		});
	}

	climb() {
		this.#tone({ type: 'triangle', from: 220, to: 520, seconds: 0.16, volume: 0.16 });
	}

	miss() {
		this.#tone({ type: 'square', from: 170, to: 80, seconds: 0.22, volume: 0.13 });
		this.#tone({ type: 'sine', from: 130, to: 55, seconds: 0.28, volume: 0.4 });
	}

	/** Dr. Curvy enjoys being tapped. */
	laugh() {
		for (let i = 0; i < 4; i++) {
			this.#tone({
				type: 'sawtooth',
				from: 210 - i * 18,
				to: 150 - i * 14,
				seconds: 0.11,
				volume: 0.12,
				delay: i * 0.12,
			});
		}
	}

	late() {
		this.#tone({ from: 240, to: 180, seconds: 0.12, volume: 0.28 });
	}

	blast() {
		this.#tone({ type: 'sawtooth', from: 120, to: 1400, seconds: 0.22, volume: 0.12 });
		this.#tone({ from: 160, to: 40, seconds: 0.5, volume: 0.6 });
	}

	cleared(perfect: boolean) {
		const steps = perfect ? [0, 2, 4, 5, 7] : [0, 2, 5];
		steps.forEach((step, i) =>
			this.#tone({
				type: 'triangle',
				from: noteHz(step),
				seconds: 0.3,
				volume: 0.26,
				delay: 0.1 + i * 0.075,
			}),
		);
	}

	boss() {
		[0, 0.22, 0.44].forEach((delay, i) =>
			this.#tone({
				type: 'sawtooth',
				from: [110, 104, 82][i],
				to: [106, 100, 60][i],
				seconds: i === 2 ? 0.7 : 0.2,
				volume: 0.16,
				delay,
			}),
		);
	}

	bossBeaten() {
		this.#tone({ type: 'sawtooth', from: 500, to: 50, seconds: 0.6, volume: 0.14 });
		[0, 2, 4, 5, 7, 9, 10].forEach((step, i) =>
			this.#tone({
				type: 'triangle',
				from: noteHz(step),
				seconds: 0.35,
				volume: 0.28,
				delay: 0.25 + i * 0.08,
			}),
		);
	}

	over() {
		[4, 2, 1, 0].forEach((step, i) =>
			this.#tone({
				type: 'triangle',
				from: noteHz(step) / 2,
				to: (noteHz(step) / 2) * (i === 3 ? 0.75 : 1),
				seconds: i === 3 ? 0.8 : 0.22,
				volume: 0.3,
				delay: i * 0.17,
			}),
		);
	}
}
