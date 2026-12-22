/**
 * The small runtime the Flash rebuilds share: a fixed-timestep loop at
 * the original frame rate, and an input model that turns keys and touch into
 * the "is this held" / "did this just fire" questions Flash code asked.
 *
 * Game logic only ever runs in whole frames (`step`), so a 120 Hz screen and a
 * 60 Hz screen play at the same speed; drawing happens after a step, never in
 * between, the way Flash only repainted once per frame.
 */

export type Direction = 'left' | 'right' | 'up' | 'down';
export type NumberKey = `key${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}`;
export type Action = Direction | NumberKey | 'confirm' | 'fire' | 'boost' | 'pause';

export type StagePointer = {
	type: 'move' | 'down' | 'up' | 'leave';
	/** Stage coordinates, in the original movie's pixels. */
	x: number;
	y: number;
};

export interface Game {
	readonly width: number;
	readonly height: number;
	/** The original SWF's frame rate. */
	readonly fps: number;
	/** Fetch and decode the art. Resolves once a first frame can be drawn. */
	load(): Promise<void>;
	/** Back to the state the movie opened in. */
	reset(): void;
	/** One frame of logic. */
	step(input: Input): void;
	/** Paint the current state, in stage coordinates. */
	draw(ctx: CanvasRenderingContext2D): void;
	/** Mouse and touch on the stage itself (menus, buttons). */
	pointer?(event: StagePointer): void;
	/** CSS cursor for the stage at the last pointer position. */
	cursor?(): string;
	/** Told when the loop starts and stops, for anything with its own clock (video). */
	setRunning?(running: boolean): void;
	/** Games with sound. A game's own mute button may change it too. */
	muted?: boolean;
	destroy(): void;
}

/**
 * Held actions, counted in frames. A tap shorter than one frame still lands:
 * the press is remembered until the next step has seen it.
 */
export class Input {
	#held = new Map<Action, number>();
	#sources = new Map<Action, Set<string>>();
	#taps = new Set<Action>();
	#releases = new Set<Action>();

	press(action: Action, source: string) {
		let sources = this.#sources.get(action);
		if (!sources) this.#sources.set(action, (sources = new Set()));
		if (sources.has(source)) return;
		sources.add(source);
		if (!this.#held.has(action)) {
			this.#held.set(action, 0);
			this.#taps.add(action);
		}
	}

	release(action: Action, source: string) {
		const sources = this.#sources.get(action);
		if (!sources?.delete(source) || sources.size > 0) return;
		this.#held.delete(action);
		this.#releases.add(action);
	}

	/** Drop every source that starts with `prefix` (one touch, or the keyboard). */
	releaseSource(prefix: string) {
		for (const [action, sources] of this.#sources) {
			for (const source of sources) {
				if (source.startsWith(prefix)) this.release(action, source);
			}
		}
	}

	releaseAll() {
		for (const [action, sources] of this.#sources) {
			for (const source of sources) this.release(action, source);
		}
	}

	/** Flash's `Key.isDown`: held now, or tapped since the last frame. */
	isDown(action: Action) {
		return this.#held.has(action) || this.#taps.has(action);
	}

	/** True on the frame an action was first pressed. */
	pressed(action: Action) {
		return this.#taps.has(action);
	}

	/** True on the frame an action was let go. */
	released(action: Action) {
		return this.#releases.has(action) && !this.#held.has(action);
	}

	/**
	 * The keyboard's auto-repeat, which the KEY_DOWN-driven games relied on: one
	 * event on press, then after `delay` frames one every `interval` frames.
	 * Emulated here so it doesn't depend on the visitor's OS repeat settings.
	 */
	repeat(action: Action, delay: number, interval: number) {
		if (this.#taps.has(action)) return true;
		const frames = this.#held.get(action);
		if (frames === undefined || frames < delay) return false;
		return (frames - delay) % interval === 0;
	}

	/** Called by the loop after each step. */
	endFrame() {
		for (const [action, frames] of this.#held) this.#held.set(action, frames + 1);
		this.#taps.clear();
		this.#releases.clear();
	}
}

/** Most frames the loop will run to catch up after a stall (a slow frame, a GC). */
const MAX_CATCH_UP = 4;

export class Loop {
	#game: Game;
	#input: Input;
	#paint: () => void;
	#raf = 0;
	#last = 0;
	#acc = 0;
	/** Frames stepped since creation, for the dev-mode speed check. */
	steps = 0;

	constructor(game: Game, input: Input, paint: () => void) {
		this.#game = game;
		this.#input = input;
		this.#paint = paint;
	}

	get running() {
		return this.#raf !== 0;
	}

	start() {
		if (this.#raf) return;
		this.#last = performance.now();
		this.#acc = 0;
		this.#raf = requestAnimationFrame(this.#tick);
	}

	stop() {
		if (this.#raf) cancelAnimationFrame(this.#raf);
		this.#raf = 0;
	}

	#tick = (now: number) => {
		const frame_ms = 1000 / this.#game.fps;
		this.#acc += now - this.#last;
		this.#last = now;
		if (this.#acc > frame_ms * MAX_CATCH_UP) this.#acc = frame_ms * MAX_CATCH_UP;
		let stepped = false;
		while (this.#acc >= frame_ms) {
			this.#acc -= frame_ms;
			this.#game.step(this.#input);
			this.#input.endFrame();
			this.steps++;
			stepped = true;
		}
		if (stepped) this.#paint();
		this.#raf = requestAnimationFrame(this.#tick);
	};
}

export function loadImage(src: string): Promise<HTMLImageElement> {
	const img = new Image();
	img.decoding = 'async';
	img.src = src;
	return img.decode().then(() => img);
}
