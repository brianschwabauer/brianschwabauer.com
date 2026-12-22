/**
 * Plays the art and timelines of the old Flash movies on a canvas.
 *
 * scripts/flash/swf-export.mjs turns a .swf into the JSON read here: shapes as
 * paths, movie clips as per-frame lists of display-list changes. This file
 * draws them and moves them the way the Flash player did (gotoAndStop, play,
 * a clip per frame, buttons with up/over/down), and nothing more. What the
 * ActionScript did is written out by hand in each game.
 *
 * Coordinates in the data are twips, 1/20 px. Everything a game touches (x, y,
 * bounds, hit tests) is in pixels.
 */
import type { AlphaVideo } from './alpha-video.ts';
import type { StagePointer } from './engine.ts';

type Matrix = [a: number, b: number, c: number, d: number, tx: number, ty: number];
/** Multipliers r g b a, then optional offsets r g b a. */
type ColorTransform = number[];

type Filter = {
	type: string;
	color?: string;
	bx?: number;
	by?: number;
	angle?: number;
	distance?: number;
	strength?: number;
};

type Layer = {
	d: string;
	/** Solid color, for a fill or a line. */
	c?: string;
	/** Linear or radial gradient, with its matrix and stops. */
	g?: 'l' | 'r';
	m?: Matrix;
	s?: [number, string][];
	/** Bitmap character. */
	b?: number;
	rep?: 1;
	/** Line width in twips; its presence makes the layer a line. */
	w?: number;
	cap?: number;
	join?: number;
	fill?: Omit<Layer, 'd'>;
};

type Op = {
	d: number;
	c?: number;
	mv?: 1;
	rm?: 1;
	m?: Matrix;
	x?: ColorTransform;
	n?: string;
	clip?: number;
	ratio?: number;
	fx?: Filter[];
	hide?: 1;
	sound?: number;
	stop?: boolean;
};

type ShapeChar = { t: 'shape'; r: number[]; l: Layer[] };
type SpriteChar = { t: 'sprite'; n: number; f: Op[][]; labels?: Record<string, number> };
type ButtonChar = {
	t: 'button';
	recs: {
		s: number;
		c: number;
		d: number;
		m: Matrix;
		x?: ColorTransform;
		fx?: Filter[];
	}[];
};
type TextChar = {
	t: 'text';
	r: number[];
	m: Matrix;
	runs: { font: number; color: string; h: number; y: number; g: [number, number][] }[];
};
type FieldChar = {
	t: 'field';
	r: number[];
	font?: number;
	/** The name of a font the movie didn't carry: Flash used the computer's own. */
	face?: string;
	h?: number;
	c?: string;
	align?: number;
	leading?: number;
	text?: string;
	/** Lines break at the field's edge. */
	wrap?: 1;
};
type BitmapChar = { t: 'bitmap'; w: number; h: number };
type VideoChar = { t: 'video'; n: number; w: number; h: number };
type Char =
	| ShapeChar
	| SpriteChar
	| ButtonChar
	| TextChar
	| FieldChar
	| BitmapChar
	| VideoChar
	| { t: 'sound' };

type Font = {
	em: number;
	g: Record<string, string>;
	ascent?: number;
	descent?: number;
	leading?: number;
	codes?: Record<string, [glyph: number, advance: number]>;
};

export type MovieData = {
	w: number;
	h: number;
	fps: number;
	classes: Record<string, number>;
	chars: Record<string, Char>;
	fonts: Record<string, Font>;
	root?: SpriteChar;
};

type Placed = {
	c: number;
	/** Frame the character was placed on: a later placement is a new instance. */
	at: number;
	m: Matrix;
	x?: ColorTransform;
	n?: string;
	clip?: number;
	ratio?: number;
	fx?: Filter[];
};

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

function multiply(p: Matrix, q: Matrix): Matrix {
	return [
		p[0] * q[0] + p[2] * q[1],
		p[1] * q[0] + p[3] * q[1],
		p[0] * q[2] + p[2] * q[3],
		p[1] * q[2] + p[3] * q[3],
		p[0] * q[4] + p[2] * q[5] + p[4],
		p[1] * q[4] + p[3] * q[5] + p[5],
	];
}

function invert(m: Matrix): Matrix | null {
	const det = m[0] * m[3] - m[1] * m[2];
	if (Math.abs(det) < 1e-9) return null;
	return [
		m[3] / det,
		-m[1] / det,
		-m[2] / det,
		m[0] / det,
		(m[2] * m[5] - m[3] * m[4]) / det,
		(m[1] * m[4] - m[0] * m[5]) / det,
	];
}

function apply(m: Matrix, x: number, y: number): [number, number] {
	return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

export type Bounds = { left: number; top: number; right: number; bottom: number };

function transformBounds(m: Matrix, r: readonly number[]): Bounds {
	const points = [
		apply(m, r[0], r[1]),
		apply(m, r[2], r[1]),
		apply(m, r[0], r[3]),
		apply(m, r[2], r[3]),
	];
	const xs = points.map((p) => p[0]);
	const ys = points.map((p) => p[1]);
	return {
		left: Math.min(...xs),
		top: Math.min(...ys),
		right: Math.max(...xs),
		bottom: Math.max(...ys),
	};
}

function union(a: Bounds | null, b: Bounds | null): Bounds | null {
	if (!a || !b) return a ?? b;
	return {
		left: Math.min(a.left, b.left),
		top: Math.min(a.top, b.top),
		right: Math.max(a.right, b.right),
		bottom: Math.max(a.bottom, b.bottom),
	};
}

export function overlaps(a: Bounds | null, b: Bounds | null) {
	return (
		!!a &&
		!!b &&
		a.left < b.right &&
		a.right > b.left &&
		a.top < b.bottom &&
		a.bottom > b.top
	);
}

function makeCanvas(w: number, h: number) {
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.ceil(w));
	canvas.height = Math.max(1, Math.ceil(h));
	return canvas;
}

/** An empty canvas of this size: `reuse` if given, or a new one. */
function blankCanvas(reuse: HTMLCanvasElement | undefined, w: number, h: number) {
	const canvas = reuse ?? makeCanvas(w, h);
	const width = Math.ceil(w);
	const height = Math.ceil(h);
	if (canvas.width === width && canvas.height === height) {
		if (reuse) canvas.getContext('2d')?.reset();
	} else {
		canvas.width = width;
		canvas.height = height;
	}
	return canvas;
}

/** A 1×1 canvas only used to ask whether a point is inside a path. */
let probe: CanvasRenderingContext2D | null = null;

type Raster = { canvas: HTMLCanvasElement; x: number; y: number; scale: number };

export class Movie {
	readonly data: MovieData;
	readonly images = new Map<number, HTMLImageElement>();
	readonly videos = new Map<number, AlphaVideo>();
	/** Called when a timeline starts (or stops) one of the movie's sounds. */
	onsound: (id: number, stop: boolean) => void = () => {};
	/**
	 * Frame scripts by class name or character id: `stop()` on a frame, or
	 * whatever else the original ran there. Runs when a clip arrives on it.
	 */
	readonly scripts = new Map<string | number, Record<number, (clip: Clip) => void>>();

	#paths = new Map<string, Path2D>();
	#states = new WeakMap<SpriteChar, Map<number, Placed>[]>();
	#rasters = new Map<string, Raster>();

	constructor(data: MovieData) {
		this.data = data;
	}

	/** The scripts for a character, whichever way they were registered. */
	scriptsFor(id: number) {
		const by_id = this.scripts.get(id);
		if (by_id) return by_id;
		for (const [name, scripts] of this.scripts)
			if (typeof name === 'string' && this.data.classes[name] === id) return scripts;
		return undefined;
	}

	create(name: string | number): Clip {
		const id = typeof name === 'number' ? name : this.data.classes[name];
		const char = this.data.chars[id];
		if (!char) throw new Error(`No symbol ${name}`);
		return new Clip(this, id, char);
	}

	createRoot(): Clip {
		if (!this.data.root) throw new Error('Exported without its main timeline');
		return new Clip(this, 0, this.data.root);
	}

	path(d: string) {
		let path = this.#paths.get(d);
		if (!path) this.#paths.set(d, (path = new Path2D(d)));
		return path;
	}

	/** What is on each depth on a frame (1-based), worked out once per frame. */
	stateAt(char: SpriteChar, frame: number): Map<number, Placed> {
		let states = this.#states.get(char);
		if (!states) this.#states.set(char, (states = []));
		for (let i = states.length; i < frame; i++) {
			const next = new Map(states[i - 1] ?? []);
			for (const op of char.f[i] ?? []) {
				if (op.sound !== undefined) continue;
				if (op.rm) {
					next.delete(op.d);
					continue;
				}
				const was = op.mv ? next.get(op.d) : undefined;
				const c = op.c ?? was?.c;
				if (c === undefined) continue;
				next.set(op.d, {
					c,
					at: was && (op.c === undefined || op.c === was.c) ? was.at : i,
					m: op.m ?? was?.m ?? IDENTITY,
					x: op.x ?? was?.x,
					n: op.n ?? was?.n,
					clip: op.clip ?? was?.clip,
					ratio: op.ratio ?? was?.ratio,
					fx: op.fx ?? was?.fx,
				});
			}
			states[i] = next;
		}
		return states[frame - 1];
	}

	/** A drawing kept as pixels, for art that is redrawn every frame. */
	raster(key: string, make: () => Raster) {
		let raster = this.#rasters.get(key);
		if (!raster) {
			raster = make();
			this.#rasters.set(key, raster);
			// The browser can lose every canvas at once (a graphics driver reset) and
			// gives them back blank. Some are made from others, so all are redone.
			raster.canvas.addEventListener('contextrestored', () => this.#rasters.clear());
		}
		return raster;
	}

	destroy() {
		for (const video of this.videos.values()) video.destroy();
		this.videos.clear();
		this.images.clear();
		this.#rasters.clear();
		this.#paths.clear();
	}
}

/**
 * Anything on the stage. Flash had a class per kind (MovieClip, Shape,
 * SimpleButton, TextField); the games only ever need the one set of handles.
 */
export class Clip {
	readonly movie: Movie;
	readonly id: number;
	readonly char: Char;
	parent: Clip | null = null;
	name = '';
	visible = true;
	/** Multiplied into the timeline's own alpha. */
	alpha = 1;
	/** Text a script has put in a field. */
	text: string | null = null;
	/** Buttons: which face is showing. */
	face: 'up' | 'over' | 'down' = 'up';
	/** Clips a script added on top of the timeline's own children. */
	readonly added: Clip[] = [];
	children: { depth: number; at: number; node: Clip; placed: Placed }[] = [];

	currentFrame = 1;
	playing = true;

	#matrix: Matrix = [...IDENTITY];
	/** Once a script has moved a clip, its timeline no longer does. */
	#scripted = false;
	#color: ColorTransform | undefined;
	#filters: Filter[] | undefined;
	/** Where changing content is painted for its filters and tint, every frame. */
	#scratch: HTMLCanvasElement | undefined;
	#tint_scratch: HTMLCanvasElement | undefined;
	/** Fresh from being placed: it shows its first frame before it moves on. */
	#fresh = true;

	constructor(movie: Movie, id: number, char: Char) {
		this.movie = movie;
		this.id = id;
		this.char = char;
		if (char.t === 'sprite') this.#build();
	}

	get totalFrames() {
		return this.char.t === 'sprite' ? this.char.n : 1;
	}
	get x() {
		return this.#matrix[4] / 20;
	}
	set x(v: number) {
		this.#scripted = true;
		this.#matrix[4] = v * 20;
	}
	get y() {
		return this.#matrix[5] / 20;
	}
	set y(v: number) {
		this.#scripted = true;
		this.#matrix[5] = v * 20;
	}
	get scaleX() {
		return Math.hypot(this.#matrix[0], this.#matrix[1]);
	}
	set scaleX(v: number) {
		this.#scripted = true;
		const was = this.scaleX;
		if (was < 1e-6) {
			this.#matrix[0] = v;
			this.#matrix[1] = 0;
			return;
		}
		this.#matrix[0] *= v / was;
		this.#matrix[1] *= v / was;
	}
	get scaleY() {
		return Math.hypot(this.#matrix[2], this.#matrix[3]);
	}
	set scaleY(v: number) {
		this.#scripted = true;
		const was = this.scaleY;
		if (was < 1e-6) {
			this.#matrix[2] = 0;
			this.#matrix[3] = v;
			return;
		}
		this.#matrix[2] *= v / was;
		this.#matrix[3] *= v / was;
	}

	/** Sets position and scale in one go. */
	place(x: number, y: number, scale_x = 1, scale_y = scale_x) {
		this.#scripted = true;
		this.#matrix = [scale_x, 0, 0, scale_y, x * 20, y * 20];
		return this;
	}

	/** A named child on the current frame, or a dotted path to one further in. */
	get(path: string): Clip {
		return path.split('.').reduce<Clip>((node, name) => {
			const child = node.children.find((c) => c.node.name === name)?.node;
			if (!child) throw new Error(`No clip ${name} in ${path}`);
			return child;
		}, this);
	}
	find(path: string): Clip | null {
		try {
			return this.get(path);
		} catch {
			return null;
		}
	}

	add(node: Clip) {
		node.remove();
		node.parent = this;
		this.added.push(node);
		return node;
	}
	remove() {
		const list = this.parent?.added;
		const i = list?.indexOf(this) ?? -1;
		if (list && i !== -1) list.splice(i, 1);
		this.parent = null;
	}

	stop() {
		this.playing = false;
	}
	play() {
		this.playing = true;
	}
	#frameOf(frame: number | string) {
		if (typeof frame === 'number')
			return Math.max(1, Math.min(this.totalFrames, Math.round(frame)));
		const label = this.char.t === 'sprite' ? this.char.labels?.[frame] : undefined;
		if (!label) throw new Error(`No frame ${frame}`);
		return label;
	}
	gotoAndStop(frame: number | string) {
		this.playing = false;
		this.#goto(this.#frameOf(frame));
	}
	gotoAndPlay(frame: number | string) {
		this.playing = true;
		this.#goto(this.#frameOf(frame));
	}
	/** The label at or before the current frame, as Flash's `currentLabel`. */
	get currentLabel() {
		if (this.char.t !== 'sprite') return null;
		let [name, at]: [string | null, number] = [null, 0];
		for (const [label, frame] of Object.entries(this.char.labels ?? {}))
			if (frame <= this.currentFrame && frame > at) [name, at] = [label, frame];
		return name;
	}

	#goto(frame: number) {
		if (frame === this.currentFrame) return;
		this.currentFrame = frame;
		this.#build();
		this.#arrive();
	}

	/** Sounds and scripts that belong to the frame just reached. */
	#arrive() {
		if (this.char.t !== 'sprite') return;
		for (const op of this.char.f[this.currentFrame - 1] ?? [])
			if (op.sound !== undefined) this.movie.onsound(op.sound, !!op.stop);
		this.movie.scriptsFor(this.id)?.[this.currentFrame]?.(this);
	}

	/** Brings the children in line with the current frame, keeping those that stay. */
	#build() {
		if (this.char.t !== 'sprite') return;
		const state = this.movie.stateAt(this.char, this.currentFrame);
		const before = new Map(this.children.map((c) => [c.depth, c]));
		this.children = [];
		if (!state) return;
		for (const [depth, placed] of [...state].sort((a, b) => a[0] - b[0])) {
			const char = this.movie.data.chars[placed.c];
			if (!char) continue;
			const was = before.get(depth);
			let node = was?.node;
			if (!was || !node || node.id !== placed.c || was.at !== placed.at) {
				node = new Clip(this.movie, placed.c, char);
				node.parent = this;
				node.name = placed.n ?? '';
			}
			if (!node.#scripted) node.#matrix = [...placed.m];
			node.#color = placed.x;
			node.#filters = placed.fx;
			this.children.push({ depth, at: placed.at, node, placed });
		}
	}

	/** One frame of the player: this clip, then everything in it. */
	advance() {
		if (this.char.t === 'sprite') {
			if (this.#fresh) {
				this.#fresh = false;
				this.#arrive();
			} else if (this.playing && this.char.n > 1) {
				this.#goto(this.currentFrame >= this.char.n ? 1 : this.currentFrame + 1);
			}
		}
		// Copies: a frame script can add or remove clips on the way.
		for (const child of this.children.slice()) child.node.advance();
		for (const node of this.added.slice()) node.advance();
	}

	/** This clip's place on the stage, in twips. */
	#world(): Matrix {
		return this.parent ? multiply(this.parent.#world(), this.#matrix) : this.#matrix;
	}

	#localBounds(): Bounds | null {
		const char = this.char;
		if (char.t === 'shape' || char.t === 'field' || char.t === 'text')
			return transformBounds(IDENTITY, char.r);
		if (char.t === 'video')
			return { left: 0, top: 0, right: char.w * 20, bottom: char.h * 20 };
		let out: Bounds | null = null;
		const include = (node: Clip, m: Matrix) => {
			const b = node.#localBounds();
			if (b) out = union(out, transformBounds(m, [b.left, b.top, b.right, b.bottom]));
		};
		if (char.t === 'button') {
			for (const { node, m } of this.#buttonParts('up')) include(node, m);
			return out;
		}
		for (const { node } of this.children) include(node, node.#matrix);
		for (const node of this.added) include(node, node.#matrix);
		return out;
	}

	/** Bounds on the stage, in pixels. */
	bounds(): Bounds | null {
		const b = this.#localBounds();
		if (!b) return null;
		const m = this.#world();
		const t = transformBounds(m, [b.left, b.top, b.right, b.bottom]);
		return {
			left: t.left / 20,
			top: t.top / 20,
			right: t.right / 20,
			bottom: t.bottom / 20,
		};
	}
	get width() {
		const b = this.#localBounds();
		if (!b) return 0;
		const t = transformBounds(this.#matrix, [b.left, b.top, b.right, b.bottom]);
		return (t.right - t.left) / 20;
	}
	get height() {
		const b = this.#localBounds();
		if (!b) return 0;
		const t = transformBounds(this.#matrix, [b.left, b.top, b.right, b.bottom]);
		return (t.bottom - t.top) / 20;
	}

	/** Whether a stage point is on the drawing itself: Flash's hitTestPoint(x, y, true). */
	hits(x: number, y: number) {
		return this.#hits(x * 20, y * 20, this.#world());
	}
	#hits(x: number, y: number, m: Matrix): boolean {
		const char = this.char;
		if (char.t === 'sprite') {
			/** Depth up to which a mask the point is outside of hides things. */
			let hidden_to = 0;
			for (const { depth, node, placed } of this.children) {
				if (placed.clip) {
					const inside = node.#hits(x, y, multiply(m, node.#matrix));
					hidden_to = inside ? 0 : placed.clip;
				} else if (depth > hidden_to && node.#hits(x, y, multiply(m, node.#matrix)))
					return true;
			}
			for (const node of this.added)
				if (node.#hits(x, y, multiply(m, node.#matrix))) return true;
			return false;
		}
		if (char.t === 'button') {
			for (const part of this.#buttonParts('hit'))
				if (part.node.#hits(x, y, multiply(m, part.m))) return true;
			return false;
		}
		const back = invert(m);
		if (!back) return false;
		const [lx, ly] = apply(back, x, y);
		if (char.t === 'shape') {
			const r = char.r;
			if (lx < r[0] || lx > r[2] || ly < r[1] || ly > r[3]) return false;
			probe ??= makeCanvas(1, 1).getContext('2d');
			if (!probe) return false;
			for (const layer of char.l)
				if (
					layer.w === undefined &&
					probe.isPointInPath(this.movie.path(layer.d), lx, ly, 'evenodd')
				)
					return true;
			return false;
		}
		const b = this.#localBounds();
		return !!b && lx >= b.left && lx <= b.right && ly >= b.top && ly <= b.bottom;
	}

	/** The topmost button under a stage point. */
	buttonAt(x: number, y: number): Clip | null {
		if (!this.visible) return null;
		if (this.char.t === 'button') return this.hits(x, y) ? this : null;
		for (const node of this.added.toReversed()) {
			const found = node.buttonAt(x, y);
			if (found) return found;
		}
		for (const { node } of this.children.toReversed()) {
			const found = node.buttonAt(x, y);
			if (found) return found;
		}
		return null;
	}

	#parts = new Map<string, { node: Clip; m: Matrix }[]>();
	#buttonParts(face: 'up' | 'over' | 'down' | 'hit') {
		let parts = this.#parts.get(face);
		if (parts || this.char.t !== 'button') return parts ?? [];
		const bit = { up: 1, over: 2, down: 4, hit: 8 }[face];
		parts = this.char.recs
			.filter((rec) => rec.s & bit)
			.sort((a, b) => a.d - b.d)
			.flatMap((rec) => {
				const char = this.movie.data.chars[rec.c];
				if (!char) return [];
				const node = new Clip(this.movie, rec.c, char);
				node.#matrix = [...rec.m];
				node.#color = rec.x;
				node.#filters = rec.fx;
				return [{ node, m: rec.m }];
			});
		this.#parts.set(face, parts);
		return parts;
	}

	/** Draws the clip and everything in it. The context is in stage pixels. */
	draw(ctx: CanvasRenderingContext2D) {
		ctx.save();
		ctx.scale(1 / 20, 1 / 20);
		this.#draw(ctx);
		ctx.restore();
	}

	#draw(ctx: CanvasRenderingContext2D) {
		if (!this.visible) return;
		const alpha = this.alpha * (this.#color?.[3] ?? 1);
		if (alpha <= 0) return;
		ctx.save();
		ctx.transform(...this.#matrix);
		ctx.globalAlpha *= Math.min(1, alpha);
		const tint = this.#color && tintOf(this.#color);
		if (this.#filters?.length || tint) this.#drawFiltered(ctx, tint || null);
		else this.#drawContent(ctx);
		ctx.restore();
	}

	/** Whether the clip can never look different, so its pixels can be kept. */
	get isStatic(): boolean {
		if (this.char.t === 'field' || this.char.t === 'video' || this.char.t === 'button')
			return false;
		if (this.char.t !== 'sprite') return true;
		return (
			this.char.n === 1 &&
			!this.added.length &&
			this.children.every(({ node }) => node.isStatic && !node.#scripted)
		);
	}

	/**
	 * The clip's content as pixels at about the size it is being drawn. Sizes
	 * are rounded up to steps so a growing sprite doesn't redraw every frame.
	 */
	#rasterize(ctx: CanvasRenderingContext2D, key: string | null): Raster | null {
		const b = this.#localBounds();
		if (!b) return null;
		const t = ctx.getTransform();
		const size = Math.max(Math.hypot(t.a, t.b), Math.hypot(t.c, t.d));
		const largest = MAX_RASTER / Math.max(b.right - b.left, b.bottom - b.top, 1);
		const scale = Math.min(largest, 2 ** (Math.ceil(Math.log2(size) * 2) / 2));
		if (!Number.isFinite(scale) || scale <= 0) return null;
		const make = () => {
			const canvas = blankCanvas(
				key ? undefined : (this.#scratch ??= makeCanvas(1, 1)),
				(b.right - b.left) * scale + 4,
				(b.bottom - b.top) * scale + 4,
			);
			const c = canvas.getContext('2d');
			const out = { canvas, x: b.left - 2 / scale, y: b.top - 2 / scale, scale };
			if (!c) return out;
			c.scale(scale, scale);
			c.translate(-out.x, -out.y);
			this.#drawContent(c);
			return out;
		};
		return key ? this.movie.raster(`${key}@${scale}`, make) : make();
	}

	/**
	 * Draws a still clip from kept pixels: the art, already rendered at about
	 * this size. For the many sprites a game moves and scales every frame.
	 */
	drawCached(ctx: CanvasRenderingContext2D, key: string) {
		if (!this.visible) return;
		ctx.save();
		ctx.scale(1 / 20, 1 / 20);
		ctx.transform(...this.#matrix);
		ctx.globalAlpha *= this.alpha;
		const raster = this.#rasterize(ctx, key);
		if (raster) {
			ctx.drawImage(
				raster.canvas,
				raster.x,
				raster.y,
				raster.canvas.width / raster.scale,
				raster.canvas.height / raster.scale,
			);
		}
		ctx.restore();
	}

	#drawFiltered(ctx: CanvasRenderingContext2D, tint: Tint | null) {
		const still = this.isStatic;
		const key = still ? `${this.id}${tint ? JSON.stringify(tint) : ''}` : null;
		let raster = this.#rasterize(ctx, key);
		if (!raster) return;
		if (tint) {
			const flat = raster;
			const onto = key ? undefined : (this.#tint_scratch ??= makeCanvas(1, 1));
			const paint = () => ({ ...flat, canvas: tinted(flat.canvas, tint, onto) });
			raster = key ? this.movie.raster(`${key}@${flat.scale}:tint`, paint) : paint();
		}
		const { canvas, x, y, scale } = raster;
		const paint = () =>
			ctx.drawImage(canvas, x, y, canvas.width / scale, canvas.height / scale);
		// Canvas shadows ignore the transform, so their sizes are set in device px.
		const t = ctx.getTransform();
		const px = Math.hypot(t.a, t.b) * 20;
		for (const f of this.#filters ?? []) {
			if (f.type !== 'shadow' && f.type !== 'glow') continue;
			ctx.shadowColor = f.color ?? '#000';
			ctx.shadowBlur = Math.max(f.bx ?? 0, f.by ?? 0) * px;
			const angle = f.angle ?? 0;
			ctx.shadowOffsetX = Math.cos(angle) * (f.distance ?? 0) * px;
			ctx.shadowOffsetY = Math.sin(angle) * (f.distance ?? 0) * px;
			// A filter's strength over 1 thickens the shadow: painted again.
			for (let i = 1; i < Math.min(4, f.strength ?? 1); i++) paint();
			paint();
		}
		ctx.shadowColor = 'transparent';
		paint();
	}

	#drawContent(ctx: CanvasRenderingContext2D) {
		const char = this.char;
		switch (char.t) {
			case 'shape':
				for (const layer of char.l) this.#drawLayer(ctx, layer);
				return;
			case 'text':
				ctx.transform(...char.m);
				for (const run of char.runs) this.#drawRun(ctx, run);
				return;
			case 'field':
				this.#drawField(ctx, char);
				return;
			case 'video': {
				const video = this.movie.videos.get(this.id);
				video?.draw(ctx, 0, 0, char.w * 20, char.h * 20);
				return;
			}
			case 'button':
				for (const { node } of this.#buttonParts(this.face)) node.#draw(ctx);
				return;
			case 'sprite':
				this.#drawChildren(ctx);
		}
	}

	#drawChildren(ctx: CanvasRenderingContext2D) {
		/** Depth up to which the current mask applies. */
		let masked_to = 0;
		for (const { depth, node, placed } of this.children) {
			if (masked_to && depth > masked_to) {
				ctx.restore();
				masked_to = 0;
			}
			if (placed.clip) {
				if (masked_to) ctx.restore();
				ctx.save();
				const outline = new Path2D();
				node.#outline(outline, node.#matrix);
				ctx.clip(outline);
				masked_to = placed.clip;
				continue;
			}
			node.#draw(ctx);
		}
		if (masked_to) ctx.restore();
		for (const node of this.added) node.#draw(ctx);
	}

	#outline(into: Path2D, m: Matrix) {
		if (this.char.t === 'shape') {
			for (const layer of this.char.l)
				if (layer.w === undefined)
					into.addPath(this.movie.path(layer.d), new DOMMatrix(m));
		}
		for (const { node } of this.children) node.#outline(into, multiply(m, node.#matrix));
	}

	#paint(ctx: CanvasRenderingContext2D, fill: Omit<Layer, 'd'>) {
		if (!fill.g || !fill.m || !fill.s) return fill.c ?? '#000';
		// Flash draws gradients in a square 32768 twips wide, then transforms it.
		// Canvas gradients take the transform's effect on their end points.
		const m = fill.m;
		let gradient: CanvasGradient;
		if (fill.g === 'l') {
			// The gradient line has to stay square to its color bands under skew.
			const [x0, y0] = apply(m, -16384, 0);
			const [x1, y1] = apply(m, 16384, 0);
			gradient = ctx.createLinearGradient(x0, y0, x1, y1);
		} else {
			const radius = 16384 * Math.max(Math.hypot(m[0], m[1]), Math.hypot(m[2], m[3]));
			gradient = ctx.createRadialGradient(m[4], m[5], 0, m[4], m[5], radius);
		}
		for (const [at, color] of fill.s) gradient.addColorStop(at, color);
		return gradient;
	}

	#drawLayer(ctx: CanvasRenderingContext2D, layer: Layer) {
		const path = this.movie.path(layer.d);
		if (layer.w !== undefined) {
			ctx.strokeStyle = this.#paint(ctx, layer.fill ?? layer);
			// Flash never draws a line thinner than a pixel.
			const t = ctx.getTransform();
			ctx.lineWidth = Math.max(layer.w, 1 / Math.max(1e-6, Math.hypot(t.a, t.b)));
			ctx.lineCap = layer.cap === 1 ? 'butt' : layer.cap === 2 ? 'square' : 'round';
			ctx.lineJoin = layer.join === 1 ? 'bevel' : layer.join === 2 ? 'miter' : 'round';
			ctx.stroke(path);
			return;
		}
		if (layer.b !== undefined) {
			const image = this.movie.images.get(layer.b);
			const bitmap = this.movie.data.chars[layer.b];
			if (!image || bitmap?.t !== 'bitmap' || !layer.m) return;
			ctx.save();
			ctx.clip(path, 'evenodd');
			ctx.transform(...layer.m);
			if (layer.rep) {
				const pattern = ctx.createPattern(image, 'repeat');
				if (pattern) {
					pattern.setTransform(
						new DOMMatrix().scale(
							bitmap.w / image.naturalWidth,
							bitmap.h / image.naturalHeight,
						),
					);
					ctx.fillStyle = pattern;
					ctx.fillRect(-bitmap.w * 8, -bitmap.h * 8, bitmap.w * 17, bitmap.h * 17);
				}
			} else ctx.drawImage(image, 0, 0, bitmap.w, bitmap.h);
			ctx.restore();
			return;
		}
		// An elliptical radial gradient: drawn as a circle in its own space.
		if (layer.g === 'r' && layer.m && layer.s) {
			ctx.save();
			ctx.clip(path, 'evenodd');
			ctx.transform(...layer.m);
			const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 16384);
			for (const [at, color] of layer.s) gradient.addColorStop(at, color);
			ctx.fillStyle = gradient;
			ctx.fillRect(-16384 * 8, -16384 * 8, 16384 * 16, 16384 * 16);
			ctx.restore();
			return;
		}
		ctx.fillStyle = this.#paint(ctx, layer);
		ctx.fill(path, 'evenodd');
	}

	#drawRun(ctx: CanvasRenderingContext2D, run: TextChar['runs'][number]) {
		const font = this.movie.data.fonts[run.font];
		if (!font) return;
		const scale = run.h / font.em;
		ctx.fillStyle = run.color;
		for (const [glyph, x] of run.g) {
			const d = font.g[glyph];
			if (!d) continue;
			ctx.save();
			ctx.translate(x, run.y);
			ctx.scale(scale, scale);
			ctx.fill(this.movie.path(d));
			ctx.restore();
		}
	}

	#drawField(ctx: CanvasRenderingContext2D, char: FieldChar) {
		const text =
			this.text ??
			(char.text ?? '').replace(/<\/p>(?=.)|<br ?\/?>/gs, '\n').replace(/<[^>]*>/g, '');
		if (!text || !char.font) return;
		if (char.face) {
			const size = char.h ?? 240;
			const [face, ascent, line] = /times/i.test(char.face)
				? ['"Times New Roman", Tinos, serif', 0.891, 1.107]
				: ['Arial, Arimo, Helvetica, sans-serif', 0.905, 1.117];
			ctx.font = `${size}px ${face}`;
			ctx.fillStyle = char.c ?? '#000';
			ctx.textBaseline = 'alphabetic';
			// These letters followed the field's height only: a stretched field
			// didn't stretch them.
			const t = ctx.getTransform();
			const squeeze = Math.hypot(t.c, t.d) / (Math.hypot(t.a, t.b) || 1);
			const width = (char.r[2] - char.r[0] - 80) / squeeze;
			const lines = text
				.split('\n')
				.flatMap((words) => (char.wrap ? wrapped(ctx, words, width) : words));
			ctx.translate(char.r[0] + 40, char.r[1] + 40);
			ctx.scale(squeeze, 1);
			for (const [i, words] of lines.entries())
				ctx.fillText(words, 0, size * (ascent + i * line));
			return;
		}
		// 40 twips: the 2px gutter Flash puts around a field's text.
		drawText(ctx, this.movie, text, {
			font: char.font,
			size: (char.h ?? 240) / 20,
			color: char.c ?? '#000',
			x: (char.r[0] + 40) / 20,
			y: (char.r[1] + 40) / 20,
			width: (char.r[2] - char.r[0] - 80) / 20,
			align: char.align === 2 ? 'center' : char.align === 1 ? 'right' : 'left',
			unit: 20,
		});
	}
}

/** Breaks a line at spaces, and inside a word that doesn't fit on its own. */
function wrapped(ctx: CanvasRenderingContext2D, text: string, width: number) {
	const lines = [''];
	const fits = (line: string) => ctx.measureText(line.trimEnd()).width <= width;
	for (const word of text.match(/\S+\s*|\s+/g) ?? []) {
		if (fits(lines[lines.length - 1] + word)) lines[lines.length - 1] += word;
		else if (fits(word)) lines.push(word);
		else
			for (const letter of word)
				if (fits(lines[lines.length - 1] + letter)) lines[lines.length - 1] += letter;
				else lines.push(letter);
	}
	return lines;
}

/**
 * The mouse over a clip's buttons: which one shows its over or down face, and
 * which was clicked (pressed and let go on the same one, as Flash had it).
 */
export class Buttons {
	over: Clip | null = null;
	#down: Clip | null = null;

	/** Returns the button this event clicked, if it did. */
	handle(root: Clip, event: StagePointer): Clip | null {
		const under = event.type === 'leave' ? null : root.buttonAt(event.x, event.y);
		if (this.over && this.over !== under) this.over.face = 'up';
		this.over = under;
		let clicked: Clip | null = null;
		if (event.type === 'down') this.#down = under;
		if (event.type === 'up' || event.type === 'leave') {
			if (event.type === 'up' && under && under === this.#down) clicked = under;
			this.#down = null;
		}
		if (under) under.face = this.#down === under ? 'down' : 'over';
		return clicked;
	}

	/** Forgets the mouse, for when the screen changes under it. */
	reset() {
		if (this.over) this.over.face = 'up';
		this.over = null;
		this.#down = null;
	}
}

/** Longest side of a kept drawing, in pixels. */
const MAX_RASTER = 1600;

type Tint = { mult: number[]; add: number[] };

function tintOf(x: ColorTransform): Tint | null {
	const mult = x.slice(0, 3);
	const add = x.slice(4, 7);
	const plain = mult.every((v) => v === 1) && add.every((v) => !v);
	return plain ? null : { mult, add: add.length ? add : [0, 0, 0] };
}

/**
 * A color transform on kept pixels: the color multiplied, then added to, inside
 * the drawing's own outline.
 */
function tinted(source: HTMLCanvasElement, tint: Tint, onto?: HTMLCanvasElement) {
	const canvas = blankCanvas(onto, source.width, source.height);
	const c = canvas.getContext('2d');
	if (!c) return canvas;
	const rgb = (v: number[]) =>
		`rgb(${v.map((n) => Math.round(Math.max(0, Math.min(255, n)))).join(' ')})`;
	c.drawImage(source, 0, 0);
	if (tint.mult.some((v) => v !== 1)) {
		c.globalCompositeOperation = 'multiply';
		c.fillStyle = rgb(tint.mult.map((v) => v * 255));
		c.fillRect(0, 0, canvas.width, canvas.height);
	}
	if (tint.add.some((v) => v > 0)) {
		c.globalCompositeOperation = 'lighter';
		c.fillStyle = rgb(tint.add);
		c.fillRect(0, 0, canvas.width, canvas.height);
	}
	c.globalCompositeOperation = 'destination-in';
	c.drawImage(source, 0, 0);
	return canvas;
}

export type TextOptions = {
	font: number;
	/** Pixels. */
	size: number;
	color: string;
	x: number;
	/** Top of the first line. */
	y: number;
	width?: number;
	align?: 'left' | 'center' | 'right';
	/** Tab stops, in pixels from x. */
	tabs?: number[];
	/** Context units per pixel: 20 inside a clip, 1 on the stage. */
	unit?: number;
	shadow?: { color: string; blur: number; x: number; y: number };
};

/** Text set in one of the movie's own fonts, for what the code writes. */
export function drawText(
	ctx: CanvasRenderingContext2D,
	movie: Movie,
	text: string,
	options: TextOptions,
) {
	const font = movie.data.fonts[options.font];
	if (!font?.codes) return;
	const unit = options.unit ?? 1;
	const scale = (options.size * unit) / font.em;
	// The font's own leading isn't added: Flash text fields leave it out.
	const line_height = ((font.ascent ?? 0) + (font.descent ?? 0)) * scale;
	const advanceOf = (char: string) =>
		(font.codes?.[char.charCodeAt(0)]?.[1] ?? 0) * scale;
	const widthOf = (line: string) => [...line].reduce((sum, c) => sum + advanceOf(c), 0);

	ctx.save();
	ctx.fillStyle = options.color;
	if (options.shadow) {
		const t = ctx.getTransform();
		const px = Math.hypot(t.a, t.b) * unit;
		ctx.shadowColor = options.shadow.color;
		ctx.shadowBlur = options.shadow.blur * px;
		ctx.shadowOffsetX = options.shadow.x * px;
		ctx.shadowOffsetY = options.shadow.y * px;
	}
	let y = options.y * unit + (font.ascent ?? 0) * scale;
	for (const line of text.split('\n')) {
		let x = options.x * unit;
		const spare = (options.width ?? 0) * unit - widthOf(line);
		if (options.align === 'center') x += spare / 2;
		if (options.align === 'right') x += spare;
		let tab = 0;
		for (const char of line) {
			if (char === '\t') {
				x = Math.max(x, (options.x + (options.tabs?.[tab++] ?? 0)) * unit);
				continue;
			}
			const entry = font.codes[char.charCodeAt(0)];
			if (!entry) continue;
			const d = font.g[entry[0]];
			if (d) {
				ctx.save();
				ctx.translate(x, y);
				ctx.scale(scale, scale);
				ctx.fill(movie.path(d));
				ctx.restore();
			}
			x += entry[1] * scale;
		}
		y += line_height;
	}
	ctx.restore();
}

/**
 * Loads a movie: its JSON, the bitmaps it uses (`<base>/<id>.avif`), and
 * nothing else. Videos and sounds are the game's to load.
 */
export async function loadMovie(base: string): Promise<Movie> {
	const response = await fetch(`${base}/movie.json`);
	if (!response.ok) throw new Error(`${base}/movie.json: ${response.status}`);
	const movie = new Movie(await response.json());
	await Promise.all(
		Object.entries(movie.data.chars)
			.filter(([, char]) => char.t === 'bitmap')
			.map(async ([id]) => {
				const image = new Image();
				image.src = `${base}/${id}.avif`;
				await image.decode();
				movie.images.set(Number(id), image);
			}),
	);
	return movie;
}
