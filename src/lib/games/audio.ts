/**
 * Sound for the games that had it: one looping song at a time, and short
 * effects that can overlap. Everything holds while the game is paused.
 */
export class GameAudio {
	#base: string;
	#context: AudioContext | null = null;
	#effects = new Map<string, Promise<AudioBuffer | null>>();
	#song: HTMLAudioElement | null = null;
	#song_name: string | null = null;
	#running = false;
	#muted = false;

	/** @param base Folder the mp3s are in, e.g. `/games/bear-bus-bash`. */
	constructor(base: string) {
		this.#base = base;
	}

	/** Fetches effects ahead of time, so the first one isn't late. */
	prepare(...names: string[]) {
		for (const name of names) this.#buffer(name);
	}

	#buffer(name: string) {
		let buffer = this.#effects.get(name);
		if (!buffer) {
			this.#context ??= new AudioContext();
			const context = this.#context;
			buffer = fetch(`${this.#base}/${name}.mp3`)
				.then((r) => r.arrayBuffer())
				.then((data) => context.decodeAudioData(data))
				// A missing sound is no reason to stop the game.
				.catch(() => null);
			this.#effects.set(name, buffer);
		}
		return buffer;
	}

	async play(name: string, volume = 1) {
		if (this.#muted) return;
		const buffer = await this.#buffer(name);
		const context = this.#context;
		if (!buffer || !context || !this.#running) return;
		const source = context.createBufferSource();
		const gain = context.createGain();
		gain.gain.value = volume;
		source.buffer = buffer;
		source.connect(gain).connect(context.destination);
		source.start();
	}

	/** Changes the song. The same one again keeps playing where it was. */
	song(name: string | null, { restart = false, volume = 1, loop = true } = {}) {
		if (name === this.#song_name && !restart) return;
		this.#song?.pause();
		this.#song_name = name;
		this.#song = null;
		if (!name) return;
		const el = new Audio(`${this.#base}/${name}.mp3`);
		el.loop = loop;
		el.volume = volume;
		el.muted = this.#muted;
		this.#song = el;
		if (this.#running) el.play().catch(() => {});
	}

	get muted() {
		return this.#muted;
	}
	set muted(muted: boolean) {
		this.#muted = muted;
		if (this.#song) this.#song.muted = muted;
	}

	setRunning(running: boolean) {
		this.#running = running;
		if (running) {
			this.#context?.resume().catch(() => {});
			if (this.#song && !this.#song.ended) this.#song.play().catch(() => {});
		} else {
			this.#context?.suspend().catch(() => {});
			this.#song?.pause();
		}
	}

	destroy() {
		this.song(null);
		this.#context?.close().catch(() => {});
		this.#context = null;
		this.#effects.clear();
	}
}
