/**
 * Bear Bus Bash (2013), ported from the original ActionScript. Drive the
 * Missouri State shuttle down its real routes, stop for every passenger, and
 * don't hit anything. The art, timelines, video and music are the game's own.
 */
import { AlphaVideo } from './alpha-video.ts';
import { GameAudio } from './audio.ts';
import type { Game, Input, StagePointer } from './engine.ts';
import { Buttons, drawText, loadMovie, type Clip, type Movie } from './swf.ts';

const BASE = '/games/bear-bus-bash';
const WIDTH = 960;
const HEIGHT = 540;
/** Flash's default 3D camera for a stage this wide (55° across). */
const FOCAL = WIDTH / 2 / Math.tan((55 / 2) * (Math.PI / 180));
const HORIZON = HEIGHT / 2;
/** Tahoma Bold, from the movie. */
const FONT = 1;

type Heading = 'North' | 'South' | 'East' | 'West';
/** Distance, turn (1 right, 2 left, 0 end), trees per building left and right. */
type Turn = [distance: number, turn: 0 | 1 | 2, left: number, right: number];
/** Distance, then the side of the road: 3 right, 4 left. */
type Stop = [distance: number, side: 3 | 4];
type Route = { start: Heading; turns: Turn[]; stops: Stop[]; map: [number, number] };

const ROUTES: Route[] = [
	// Green
	{
		start: 'North',
		turns: [
			[850, 2, 10, 2],
			[1900, 1, 10, 2],
			[2350, 2, 5, 2],
			[3250, 2, 5, 2],
			[4200, 2, 10, 10],
			[5100, 1, 10, 20],
			[5450, 2, 20, 20],
			[6500, 0, 20, 20],
		],
		stops: [
			[500, 3],
			[1300, 3],
			[3100, 3],
			[4450, 3],
			[5600, 3],
		],
		map: [148, 490],
	},
	// Purple
	{
		start: 'North',
		turns: [
			[1300, 1, 4, 4],
			[1650, 2, 4, 4],
			[2100, 2, 10, 10],
			[3500, 2, 10, 10],
			[5250, 2, 6, 100],
			[6300, 0, 6, 100],
		],
		stops: [
			[500, 3],
			[1400, 3],
			[1800, 3],
			[2300, 3],
			[2850, 3],
			[3700, 3],
			[4700, 3],
			[5350, 3],
		],
		map: [115, 508],
	},
	// Red
	{
		start: 'South',
		turns: [
			[550, 1, 100, 100],
			[1550, 1, 100, 100],
			[4200, 2, 100, 100],
			[5100, 2, 100, 100],
			[7300, 2, 2, 2],
			[8100, 1, 2, 2],
			[8650, 2, 2, 2],
			[9850, 2, 2, 2],
			[10500, 2, 10, 10],
			[10600, 0, 10, 10],
		],
		stops: [
			[4900, 3],
			[7600, 3],
			[10000, 3],
		],
		map: [130, 485],
	},
	// Orange East
	{
		start: 'South',
		turns: [
			[550, 1, 10, 2],
			[1500, 1, 10, 2],
			[1850, 2, 2, 10],
			[2250, 1, 2, 10],
			[2300, 1, 2, 10],
			[2700, 2, 5, 5],
			[3650, 1, 5, 5],
			[4650, 2, 5, 5],
			[5000, 1, 20, 20],
			[5750, 1, 20, 20],
			[7950, 1, 20, 20],
			[9300, 1, 20, 20],
			[9750, 1, 2, 2],
			[10300, 2, 2, 2],
			[10900, 0, 5, 5],
		],
		stops: [
			[300, 3],
			[2300, 4],
			[3300, 3],
			[3900, 3],
			[4600, 3],
			[5500, 4],
			[8800, 3],
			[9850, 3],
		],
		map: [105, 455],
	},
	// Blue
	{
		start: 'North',
		turns: [
			[1300, 2, 15, 15],
			[2300, 1, 15, 15],
			[4000, 2, 15, 15],
			[4700, 2, 5, 15],
			[4850, 1, 5, 15],
			[5200, 2, 5, 15],
			[6350, 2, 2, 5],
			[7350, 1, 2, 5],
			[9100, 2, 2, 5],
			[10100, 0, 2, 5],
		],
		stops: [
			[500, 3],
			[1100, 3],
			[1600, 3],
			[2500, 4],
			[5350, 3],
			[6150, 3],
			[6550, 4],
			[8450, 3],
			[9200, 3],
		],
		map: [130, 510],
	},
	// Orange West
	{
		start: 'North',
		turns: [
			[850, 2, 20, 20],
			[2750, 1, 20, 20],
			[3250, 2, 20, 20],
			[4300, 2, 20, 20],
			[4800, 1, 20, 20],
			[5800, 2, 20, 20],
			[6800, 2, 10, 10],
			[8850, 1, 10, 10],
			[9650, 2, 10, 10],
			[10550, 2, 10, 10],
			[11350, 1, 10, 10],
			[12350, 0, 10, 10],
		],
		stops: [
			[500, 3],
			[1050, 3],
			[2150, 3],
			[5100, 3],
			[5900, 3],
			[7700, 4],
			[8650, 4],
			[10150, 4],
			[11000, 3],
			[11650, 3],
		],
		map: [150, 460],
	},
	// Gold
	{
		start: 'West',
		turns: [
			[550, 1, 2, 2],
			[2000, 2, 2, 2],
			[4300, 1, 2, 2],
			[5500, 1, 2, 2],
			[6050, 2, 2, 2],
			[6400, 1, 2, 2],
			[7200, 1, 2, 2],
			[10200, 2, 2, 2],
			[11700, 0, 2, 2],
		],
		stops: [
			[2950, 3],
			[3950, 3],
			[5750, 4],
			[7100, 3],
			[8700, 4],
		],
		map: [145, 510],
	},
];

type Driver = {
	name: 'Bob' | 'Betty' | 'Bernard';
	max_speed: number;
	acceleration: number;
	brake: number;
	steering: number;
	boost: number;
	boost_refresh: number;
};
const DRIVERS: Driver[] = [
	{
		name: 'Bob',
		max_speed: 55,
		acceleration: 1.5,
		brake: 2.5,
		steering: 1.5,
		boost: 100,
		boost_refresh: 0.1,
	},
	{
		name: 'Betty',
		max_speed: 45,
		acceleration: 1,
		brake: 2.5,
		steering: 2,
		boost: 125,
		boost_refresh: 0.3,
	},
	{
		name: 'Bernard',
		max_speed: 40,
		acceleration: 1,
		brake: 2.5,
		steering: 3,
		boost: 100,
		boost_refresh: 0.15,
	},
];

/** In the order of the achievements screen's ten squares. */
type Achievements = {
	time_bronze: boolean;
	time_silver: boolean;
	time_gold: boolean;
	coins_silver: boolean;
	coins_gold: boolean;
	speed_bronze: boolean;
	speed_silver: boolean;
	speed_gold: boolean;
	damage_silver: boolean;
	damage_gold: boolean;
};

type Results = {
	hits: number;
	time: number;
	pickups: number;
	passengers: number;
	max_passengers: number;
	top_speed: number;
};

/** What a visit has unlocked. */
class Progress {
	level = 1;
	unlocked = 1;
	driver = 0;
	first_play = true;
	best = new Map<number, { score: number; time: number }>();
	has: Achievements = {
		time_bronze: false,
		time_silver: false,
		time_gold: false,
		coins_silver: false,
		coins_gold: false,
		speed_bronze: false,
		speed_silver: false,
		speed_gold: false,
		damage_silver: false,
		damage_gold: false,
	};

	/** Records a win. Returns true when it earned an achievement. */
	win(results: Results) {
		const { time, pickups, hits } = results;
		const mph = Math.round(results.top_speed * 2);
		const earned: Achievements = {
			time_bronze: this.level === 1 && time <= 80,
			time_silver: this.level === 3 && time <= 115,
			time_gold: this.level === 5 && time <= 115,
			coins_silver: pickups >= 50,
			coins_gold: pickups >= 125,
			speed_bronze: mph >= 100,
			speed_silver: mph >= 150,
			speed_gold: mph >= 175,
			damage_silver: hits < 5,
			damage_gold: hits === 0,
		};
		let any = false;
		for (const key of Object.keys(earned) as (keyof Achievements)[])
			if (earned[key]) any = this.has[key] = true;
		this.best.set(this.level, { score: scoreOf(results), time });
		if (this.level < ROUTES.length && this.unlocked === this.level) {
			this.unlocked++;
			this.level++;
		}
		return any;
	}
}

function scoreOf(r: Results) {
	return Math.round(-r.time * 10 + r.top_speed * 10 + r.pickups * 65 - r.hits * 50);
}
function clock(seconds: number) {
	const minutes = Math.floor(seconds / 60);
	return `${minutes}:${String(seconds - minutes * 60).padStart(2, '0')}`;
}
function randomFrame(first: number, count: number) {
	return Math.round(Math.random() * (count - 1) + first);
}

function makeCanvas(w: number, h: number) {
	const canvas = document.createElement('canvas');
	canvas.width = w;
	canvas.height = h;
	return canvas;
}

/** A canvas painted once, and again if the browser loses its pixels. */
function paintedCanvas(
	w: number,
	h: number,
	paint: (ctx: CanvasRenderingContext2D) => void,
) {
	const canvas = makeCanvas(w, h);
	const run = () => {
		const ctx = canvas.getContext('2d');
		if (ctx) paint(ctx);
	};
	run();
	canvas.addEventListener('contextrestored', run);
	return canvas;
}

/** The backdrops are drawn once at twice the stage's size, to stay sharp. */
const SHARP = 2;
const ROAD_LINES = 275;

/**
 * The road and grass: 275 strips a pixel apart, each showing its light or dark
 * version by how far away it is. Both versions are drawn once, in full; a
 * frame is the two cut together in bands.
 */
class Road {
	#light: HTMLCanvasElement;
	#dark: HTMLCanvasElement;
	#depth = Array.from(
		{ length: ROAD_LINES },
		(_, i) => (100 * (8 - HORIZON)) / (i - HORIZON),
	);
	#offset = 100;
	distance = 0;

	constructor(movie: Movie) {
		const paint = (frame: number) =>
			paintedCanvas(WIDTH * SHARP, (ROAD_LINES + 5) * SHARP, (ctx) => {
				const line = movie.create('RoadLine');
				line.gotoAndStop(frame);
				ctx.scale(SHARP, SHARP);
				for (let i = ROAD_LINES - 1; i >= 0; i--) {
					line.alpha =
						i > ROAD_LINES - 50 ? (100 - (i - (ROAD_LINES - 50)) * 2) / 100 : 1;
					line.place(WIDTH / 2, ROAD_LINES - i, (350 - i) / 60 - 1.2, 1).draw(ctx);
				}
			});
		this.#light = paint(1);
		this.#dark = paint(2);
	}

	#isLight(i: number) {
		return (this.#depth[i] + this.#offset) % 100 > 50;
	}

	update(speed: number) {
		this.#offset += (speed / 3) * 2;
		if (this.#offset >= 100) {
			this.#offset -= 100;
			this.distance += 10;
		}
	}

	draw(ctx: CanvasRenderingContext2D) {
		const top = HEIGHT - ROAD_LINES;
		// All light, then the dark bands over it, so no gap shows between two.
		ctx.drawImage(this.#light, 0, top, WIDTH, ROAD_LINES + 5);
		for (let i = 0; i < ROAD_LINES; i++) {
			if (this.#isLight(i)) continue;
			let end = i + 1;
			while (end < ROAD_LINES && !this.#isLight(end)) end++;
			// Strip i covers one row, at y = 540 - i.
			const y = ROAD_LINES - end + 1;
			const rows = end - i;
			ctx.drawImage(
				this.#dark,
				...([0, y * SHARP, WIDTH * SHARP, rows * SHARP] as const),
				...([0, top + y, WIDTH, rows] as const),
			);
			i = end;
		}
	}
}

/** The line of pines on the horizon, sliding outward from the vanishing point. */
class TreeLine {
	#trees: HTMLCanvasElement;
	#mask: HTMLCanvasElement;
	#out: HTMLCanvasElement;
	#at = 0;
	static readonly TOP = 230;
	static readonly TALL = 80;
	/** One drawing to the next, and how far it slides in a frame. */
	static readonly SPAN = 11699 / 20;
	static readonly STEP = 11699 / 20 / 1500;

	constructor(movie: Movie) {
		const { TOP, TALL } = TreeLine;
		this.#out = makeCanvas(WIDTH * SHARP, TALL * SHARP);
		this.#mask = paintedCanvas(WIDTH * SHARP, TALL * SHARP, (mask) => {
			mask.scale(SHARP, SHARP);
			mask.translate(0, -TOP);
			for (const name of ['GradientMask', 'GradientMaskRight'])
				movie
					.create(name)
					.place(WIDTH / 2, HORIZON - 5)
					.draw(mask);
		});
		const w = 13333 / 20;
		this.#trees = paintedCanvas(w * SHARP, 25 * SHARP, (trees) => {
			trees.scale(SHARP, SHARP);
			movie.create(9).draw(trees);
		});
	}

	update(speed: number) {
		if (speed > 5) this.#at = (this.#at + TreeLine.STEP) % TreeLine.SPAN;
	}

	draw(ctx: CanvasRenderingContext2D) {
		const out = this.#out.getContext('2d');
		if (!out) return;
		const { TOP, TALL, SPAN } = TreeLine;
		out.setTransform(SHARP, 0, 0, SHARP, 0, 0);
		out.globalCompositeOperation = 'source-over';
		out.clearRect(0, 0, WIDTH, TALL);
		const y = HORIZON - 5 - 251 / 20 - TOP;
		const w = this.#trees.width / SHARP;
		const side = (from: number, xs: number[]) => {
			out.save();
			out.beginPath();
			out.rect(from, 0, WIDTH / 2, TALL);
			out.clip();
			for (const x of xs) out.drawImage(this.#trees, x, y, w, this.#trees.height / SHARP);
			out.restore();
		};
		const left = WIDTH / 2 - 10727 / 20 - this.#at;
		side(0, [left, left + SPAN]);
		const right = WIDTH / 2 + 523 - 22426 / 20 + this.#at;
		side(WIDTH / 2, [right, right + SPAN]);
		out.globalCompositeOperation = 'destination-in';
		out.drawImage(this.#mask, 0, 0, WIDTH, TALL);
		ctx.drawImage(this.#out, 0, TOP, WIDTH, TALL);
	}
}

/** A thing standing on the ground plane, `z` away from the bus. */
type Standing = { clip: Clip; x: number; z: number; scale: number };

/** Draws a standing thing where Flash's camera would have put it. */
function drawStanding(
	ctx: CanvasRenderingContext2D,
	thing: Standing,
	key: string | null,
) {
	const depth = FOCAL + thing.z;
	if (depth <= 1) return;
	const k = FOCAL / depth;
	const x = WIDTH / 2 + (thing.x - WIDTH / 2) * k;
	// Nothing in the game is wider than this at a scale of 1.
	if (x < -900 * k || x > WIDTH + 900 * k) return;
	thing.clip.place(x, HORIZON, thing.scale * k, Math.abs(thing.scale) * k);
	if (key) thing.clip.drawCached(ctx, key);
	else thing.clip.draw(ctx);
}

const byDistance = (a: Standing, b: Standing) => b.z - a.z;

const CLOUD_FRAMES = 6;
class Clouds {
	#clouds: { clip: Clip; x: number; y: number; scale: number }[];

	constructor(movie: Movie) {
		this.#clouds = Array.from({ length: 25 }, () => {
			const clip = movie.create('CloudSymbols');
			clip.gotoAndStop(randomFrame(1, CLOUD_FRAMES));
			return { clip, x: (WIDTH + 200) * Math.random() - 200, ...Clouds.#place() };
		});
		this.#sort();
	}
	static #place() {
		return { y: Math.random() * 250 - 50, scale: Math.random() * 0.6 + 0.2 };
	}
	/** Flash's clouds overlapped smallest first. */
	#sort() {
		this.#clouds.sort((a, b) => a.scale - b.scale);
	}
	update() {
		let changed = false;
		for (const cloud of this.#clouds) {
			cloud.x += cloud.scale * 0.4;
			const half = () => (cloud.clip.width / cloud.clip.scaleX / 2) * cloud.scale;
			if (cloud.x - half() <= WIDTH) continue;
			Object.assign(cloud, Clouds.#place());
			cloud.x = -half();
			changed = true;
		}
		if (changed) this.#sort();
	}
	draw(ctx: CanvasRenderingContext2D) {
		for (const { clip, x, y, scale } of this.#clouds)
			clip.place(x, y, scale).drawCached(ctx, `cloud${clip.currentFrame}`);
	}
}

/** Trees and buildings on both sides of the road. */
class Scenery {
	#things: Standing[] = [];
	#count = { left: 0, right: 0 };
	static readonly MIDDLE = 700;
	static readonly FAR = 20000;

	constructor(movie: Movie, left_ratio: number, right_ratio: number) {
		for (let i = 0; i < 60; i++) {
			const right = i % 2 === 0;
			const clip = movie.create('Scenery');
			const n = Math.floor(i / 2);
			clip.gotoAndStop(
				Scenery.#pick(right, n % (right ? right_ratio : left_ratio) === 0),
			);
			this.#things.push({
				clip,
				x: Scenery.#across(right),
				z: Math.random() * Scenery.FAR,
				scale: 1,
			});
		}
	}
	static #across(right: boolean) {
		return right
			? Scenery.MIDDLE + Math.random() * 3500 + 600
			: Scenery.MIDDLE - Math.random() * 3500 - 1100;
	}
	/** Frames 1–3 are trees, 20–27 right-hand buildings, 40–47 left-hand ones. */
	static #pick(right: boolean, building: boolean) {
		return building ? randomFrame(right ? 20 : 40, 8) : randomFrame(1, 3);
	}

	update(speed: number, left_ratio: number, right_ratio: number) {
		for (const thing of this.#things) {
			thing.z -= speed;
			const { x, z } = thing;
			const right = x > Scenery.MIDDLE;
			const gone =
				z < -1000 ||
				(right && ((z < 3000 && x > 3500) || (z < 900 && x > 1300))) ||
				(!right && ((z < 3000 && x < -1500) || (z < 900 && x < -4300)));
			if (!gone) continue;
			thing.z = Scenery.FAR;
			thing.x = Scenery.#across(right);
			const n = right ? ++this.#count.right : ++this.#count.left;
			thing.clip.gotoAndStop(
				Scenery.#pick(right, n % (right ? right_ratio : left_ratio) === 0),
			);
		}
	}
	draw(ctx: CanvasRenderingContext2D) {
		for (const thing of this.#things.sort(byDistance))
			drawStanding(ctx, thing, `scenery${thing.clip.currentFrame}`);
	}
}

/** Cars to miss and coins to catch, all coming the other way. */
class Traffic {
	#things: (Standing & { coin: boolean })[] = [];
	#blink = 10;
	bus_visible = true;
	static readonly LEFT = 460;
	static readonly RIGHT = 500;
	static readonly FAR = 30000;

	constructor(movie: Movie, cars: number, coins: number) {
		for (let i = 0; i < cars + coins; i++) {
			const thing = {
				clip: movie.create('newObstacles'),
				coin: i >= cars,
				x: 0,
				z: Math.random() * Traffic.FAR - (i < cars ? 800 : 0),
				scale: 0.1,
			};
			this.#things.push(thing);
			if (thing.coin) thing.clip.gotoAndStop('coin');
			this.#enter(thing);
		}
	}
	#enter(thing: Standing & { coin: boolean }) {
		thing.x = Traffic.LEFT + Math.random() * (Traffic.RIGHT - Traffic.LEFT);
		if (thing.coin) {
			thing.clip.get('coin').gotoAndStop(1);
			return;
		}
		thing.clip.gotoAndStop(randomFrame(1, 6));
		thing.clip.get('Car1').gotoAndStop(thing.x < 467 ? 1 : thing.x <= 493 ? 2 : 3);
	}

	update(speed: number, bus_x: number, onhit: () => void, oncoin: () => void) {
		for (const thing of this.#things) {
			thing.z -= speed / 3 + 10;
			if (thing.z < -900) {
				thing.z = Traffic.FAR + 1;
				this.#enter(thing);
			}
			if (thing.coin) thing.clip.get('coin').advance();
			if (thing.z > -775 || thing.z < -815) continue;
			const x = thing.x * 21.5 - 9840;
			if (x + 100 <= bus_x - 60 || x + 150 >= bus_x + 260) continue;
			if (!thing.coin) {
				if (this.#blink > 5) this.#blink = 0;
				continue;
			}
			const coin = thing.clip.get('coin');
			if (coin.currentFrame !== 1) continue;
			oncoin();
			coin.gotoAndPlay(2);
		}
		if (this.#blink < 10) {
			if (this.#blink === 0) onhit();
			this.bus_visible = this.#blink % 2 === 0;
			this.#blink++;
		} else this.bus_visible = true;
	}
	draw(ctx: CanvasRenderingContext2D) {
		for (const thing of this.#things.sort(byDistance)) {
			const { clip } = thing;
			const part = clip.get(thing.coin ? 'coin' : 'Car1').currentFrame;
			drawStanding(ctx, thing, `traffic${clip.currentFrame}:${part}`);
		}
	}
}

class BusStops {
	#stops: Standing[];
	/** The next stop whose passengers will board. */
	#boarding = 0;

	constructor(movie: Movie, stops: Stop[]) {
		this.#stops = stops.map(([distance, side]) => ({
			clip: movie.create('BusStop'),
			x: side === 3 ? 625 : 300,
			z: distance * 10,
			scale: side === 3 ? 0.5 : -0.5,
		}));
	}
	update(speed: number) {
		for (const stop of this.#stops) {
			stop.z -= (speed / 3) * 2;
			if (stop.clip.playing) stop.clip.advance();
		}
	}
	board() {
		this.#stops[this.#boarding++].clip.play();
	}
	reached(i: number) {
		return this.#stops[i].z <= -425;
	}
	passed(i: number) {
		return i < this.#stops.length && this.#stops[i].z < -800;
	}
	near(i: number) {
		return i < this.#stops.length - 1 && this.#stops[i].z <= 1200;
	}
	draw(ctx: CanvasRenderingContext2D) {
		// Kept in route order, which is nearest first.
		for (const stop of this.#stops.toReversed()) {
			if (stop.z > 20000) continue;
			const { clip } = stop;
			drawStanding(
				ctx,
				stop,
				clip.playing ? null : `stop${clip.currentFrame}${stop.scale < 0 ? 'l' : ''}`,
			);
		}
	}
}

/** Which way a turn leaves the bus pointing. */
const TURNS: Record<1 | 2, Record<Heading, Heading>> = {
	1: { North: 'East', East: 'South', South: 'West', West: 'North' },
	2: { North: 'West', West: 'South', South: 'East', East: 'North' },
};
const STEPS: Record<Heading, [number, number]> = {
	North: [0, -1],
	South: [0, 1],
	East: [1, 0],
	West: [-1, 0],
};
const MAP_SCALE = 20;

/** The route drawn in the corner, with a dot for the bus. */
class MiniMap {
	#back: Clip;
	#route: Route;
	#points: [number, number][] = [[0, 0]];
	#scale: number;
	#dot: [number, number] = [0, 0];

	constructor(movie: Movie, level: number) {
		this.#route = ROUTES[level - 1];
		this.#back = movie.create('miniMapBG');
		this.#back.gotoAndStop(level);
		this.#back.place(90, 450);
		for (const [distance] of this.#route.turns) this.#points.push(this.#at(distance));
		const xs = this.#points.map((p) => p[0]);
		const ys = this.#points.map((p) => p[1]);
		// The original measured the drawing: a 5 px line, and the 10 px dot at 0,0.
		const w = Math.max(...xs, 2.5) - Math.min(...xs, -2.5) + 5;
		const h = Math.max(...ys, 2.5) - Math.min(...ys, -2.5) + 5;
		this.#scale = w > h ? (this.#back.width - 30) / w : (this.#back.height - 30) / h;
	}
	#at(distance: number): [number, number] {
		let heading = this.#route.start;
		let [x, y, from] = [0, 0, 0];
		for (const [to, turn] of this.#route.turns) {
			const run = (Math.min(distance, to) - from) / MAP_SCALE;
			x += STEPS[heading][0] * run;
			y += STEPS[heading][1] * run;
			if (distance <= to) break;
			if (turn) heading = TURNS[turn][heading];
			from = to;
		}
		return [x, y];
	}
	update(distance: number) {
		this.#dot = this.#at(distance);
	}
	draw(ctx: CanvasRenderingContext2D) {
		this.#back.draw(ctx);
		ctx.save();
		ctx.translate(...this.#route.map);
		ctx.scale(this.#scale, this.#scale);
		ctx.lineWidth = 5;
		ctx.strokeStyle = '#000';
		ctx.lineJoin = ctx.lineCap = 'round';
		ctx.beginPath();
		for (const [i, point] of this.#points.entries())
			if (i) ctx.lineTo(...point);
			else ctx.moveTo(...point);
		ctx.stroke();
		ctx.fillStyle = '#fff';
		ctx.beginPath();
		ctx.arc(...this.#dot, 5, 0, Math.PI * 2);
		ctx.fill();
		ctx.restore();
	}
}

/** A road sign over the turn: a video played once. */
type Sign = { clip: Clip; video: AlphaVideo; steps: number };
const SIGN_FRAMES = 44;

/** One run of a route. */
class Drive {
	#movie: Movie;
	#audio: GameAudio;
	#route: Route;
	#sky: Clip;
	#road: Road;
	#trees: TreeLine;
	#clouds: Clouds;
	#scenery: Scenery;
	#stops: BusStops;
	#traffic: Traffic;
	#map: MiniMap;
	#bus: Clip;
	#boost_bar: Clip;
	#warning: Clip;
	#boost_text: Clip;
	#instructions: Clip | null;
	#sign: Sign | null = null;
	#bus_x = WIDTH / 2;
	#velocity = 0;
	#speed = 0;
	#boost: number;
	#stats: Driver;
	#ratio: { left: number; right: number };
	#timer = 0;
	#turn = 0;
	#stop = 0;
	/** The road as it was last frame: the turns and the map run one behind. */
	#distance = 0;
	outcome: 'win' | 'lose' | null = null;
	readonly results: Results;

	constructor(movie: Movie, audio: GameAudio, progress: Progress) {
		this.#movie = movie;
		this.#audio = audio;
		const { has } = progress;
		const route = (this.#route = ROUTES[progress.level - 1]);
		const base = DRIVERS[progress.driver];
		this.#stats = {
			...base,
			max_speed:
				base.max_speed +
				(has.time_bronze ? 5 : 0) +
				(has.time_silver ? 10 : 0) +
				(has.time_gold ? 15 : 0),
			boost_refresh:
				base.boost_refresh +
				0.1 *
					(Number(has.speed_bronze) + Number(has.speed_silver) + Number(has.speed_gold)),
			steering: base.steering + (has.damage_silver ? 1 : 0) + (has.damage_gold ? 2 : 0),
		};
		this.#boost = base.boost;
		this.results = {
			hits: 0,
			time: 0,
			pickups: 0,
			passengers: 0,
			max_passengers: route.stops.length * 5,
			top_speed: 0,
		};
		const [, , left, right] = route.turns[0];
		// The original crossed these two over for the opening stretch.
		this.#ratio = { left: right, right: left };
		this.#sky = movie.create('SkyBG');
		this.#road = new Road(movie);
		this.#trees = new TreeLine(movie);
		this.#clouds = new Clouds(movie);
		this.#scenery = new Scenery(movie, this.#ratio.left, this.#ratio.right);
		this.#stops = new BusStops(movie, route.stops);
		const coins = 50 + (has.coins_silver ? 10 : 0) + (has.coins_gold ? 15 : 0);
		this.#traffic = new Traffic(movie, 30 + progress.level * 5, coins);
		this.#map = new MiniMap(movie, progress.level);
		this.#bus = movie.create('bearLineBus');
		this.#bus.gotoAndStop(3);
		this.#showTurbo(false);
		this.#boost_bar = movie.create('BoostBar').place(480, 30, 1, 0.5);
		this.#warning = movie.create('WarningText').place(480, 50);
		this.#warning.stop();
		this.#boost_text = movie.create('WarningTextBoost').place(850, 50);
		this.#boost_text.gotoAndStop(2);
		this.#instructions = progress.first_play ? movie.create('InGameInstructions') : null;
		progress.first_play = false;
	}

	#showTurbo(on: boolean) {
		for (const name of ['turboLeft', 'turboRight']) {
			const flame = this.#bus.find(name);
			if (flame) flame.visible = on;
		}
	}

	#showSign(side: 'left' | 'right') {
		const name = side === 'left' ? 'RoadSignLeft' : 'RoadSignRight';
		const video = this.#movie.videos.get(side === 'left' ? 39 : 37);
		if (!video) return;
		video.play(0);
		this.#sign = { clip: this.#movie.create(name), video, steps: 0 };
	}

	step(input: Input) {
		this.#traffic.update(
			this.#speed,
			this.#bus_x,
			() => {
				this.#speed /= 8;
				this.#audio.play('hit');
				this.results.hits++;
			},
			() => {
				this.results.pickups++;
				this.#audio.play('coin');
			},
		);
		this.#clouds.update();
		this.#stops.update(this.#speed);
		if (++this.#timer === 30) {
			this.#timer = 0;
			this.results.time++;
		}
		this.#scenery.update(this.#speed, this.#ratio.left, this.#ratio.right);
		this.#road.update(this.#speed);
		this.#steer(input);
		this.#warning.advance();
		this.#bus.advance();
		this.#map.update(this.#distance);
		this.#boost_bar.get('BoostBarStatus').scaleX = Math.max(
			0,
			this.#boost / DRIVERS.find((d) => d.name === this.#stats.name)!.boost,
		);
		this.#distance = this.#road.distance;

		const next = this.#route.turns[this.#turn];
		if (next && next[0] === this.#distance) {
			if (next[1] === 1) this.#showSign('right');
			else if (next[1] === 2) this.#showSign('left');
			this.#ratio = { left: next[2], right: next[3] };
			this.#turn++;
		}
		if (this.#sign && (this.#sign.video.ended || ++this.#sign.steps > SIGN_FRAMES * 2)) {
			this.#sign.video.pause();
			this.#sign = null;
		}

		this.#checkStop();
		if (this.results.passengers !== this.#stop * 5) this.outcome = 'lose';
		else if (this.#distance >= this.#route.turns[this.#route.turns.length - 1][0])
			this.outcome = 'win';
	}

	#checkStop() {
		const stop = this.#route.stops[this.#stop];
		if (!stop) return;
		if (this.#stops.reached(this.#stop)) {
			const beside = stop[1] === 3 ? this.#bus_x > WIDTH - 200 : this.#bus_x < 200;
			if (beside && this.#speed <= 15) {
				this.results.passengers += 5;
				this.#stops.board();
				this.#warning.gotoAndPlay(3);
				this.#stop++;
			}
			if (this.#stops.passed(this.#stop)) this.#stop++;
		}
		if (this.#stops.near(this.#stop)) this.#warning.gotoAndStop(2);
		if (this.#stop === 1) this.#instructions = null;
	}

	#steer(input: Input) {
		const { max_speed, acceleration, brake, steering, boost, boost_refresh } =
			this.#stats;
		if (this.#boost < boost) this.#boost += boost_refresh;

		const left = input.isDown('left');
		const right = input.isDown('right');
		if (left && this.#bus_x > 50) this.#velocity -= steering;
		if (right && this.#bus_x < WIDTH - 50) this.#velocity += steering;
		if (!left && !right) {
			if (this.#velocity >= 3) this.#velocity -= steering;
			else if (this.#velocity <= -3) this.#velocity += steering;
			else this.#velocity = 0;
		}
		if (this.#bus_x < 50 || this.#bus_x > WIDTH - 50) {
			this.#bus_x = this.#bus_x <= 50 ? 50 : WIDTH - 50;
			this.#velocity = 0;
		}
		this.#bus_x += this.#velocity;

		const up = input.isDown('up');
		const down = input.isDown('down');
		const boosting = input.isDown('boost');
		if (up) {
			if (this.#speed < max_speed / 2) this.#speed += acceleration;
			else if (this.#speed < (max_speed / 4) * 3) this.#speed += acceleration / 10;
			else if (this.#speed < max_speed) this.#speed += acceleration / 20;
			this.#speed = Math.min(this.#speed, max_speed);
			if (boosting && this.#boost > 0) {
				if (this.#boost > 5) {
					this.#speed += 3;
					if (this.#timer % 10 === 0) this.#audio.play('turbo');
					this.#showTurbo(true);
				}
				this.#boost -= 2;
			}
			this.results.top_speed = Math.max(this.results.top_speed, this.#speed);
		}
		if (down) this.#speed = this.#speed > 0.5 ? this.#speed - brake : 0;
		if (!up && !down) this.#speed = this.#speed > 0.5 ? this.#speed - 0.1 : 0;
		const flames = up && boosting && this.#boost > 0;
		if (!boosting || this.#boost <= 0) this.#showTurbo(false);

		this.#boost_text.gotoAndStop(this.#boost >= boost - 5 ? 2 : 1);
		this.#trees.update(this.#speed);
		const face = Math.min(7, Math.max(1, Math.ceil(this.#bus_x / (WIDTH / 7))));
		if (face !== this.#bus.currentFrame) {
			this.#bus.gotoAndStop(face);
			this.#showTurbo(flames);
		}
	}

	draw(ctx: CanvasRenderingContext2D) {
		this.#sky.draw(ctx);
		this.#road.draw(ctx);
		this.#trees.draw(ctx);
		this.#clouds.draw(ctx);
		this.#scenery.draw(ctx);
		this.#stops.draw(ctx);
		this.#traffic.draw(ctx);
		this.#sign?.clip.draw(ctx);
		if (this.#traffic.bus_visible) this.#bus.place(this.#bus_x, BUS_Y).draw(ctx);

		this.#map.draw(ctx);
		const { time, pickups, passengers, max_passengers } = this.results;
		const label = (text: string, x: number) =>
			drawText(ctx, this.#movie, text, {
				font: FONT,
				size: 20,
				color: '#000',
				x: x + 2,
				y: 2,
			});
		label(`Time: ${clock(time)}`, 10);
		label(`Coins: ${pickups}`, 150);
		label(`Passengers: ${passengers}/${max_passengers}`, 265);
		this.#boost_bar.draw(ctx);
		this.#warning.draw(ctx);
		this.#boost_text.draw(ctx);
		this.#instructions?.draw(ctx);
	}

	/** Lets go of anything still playing. */
	end() {
		this.#sign?.video.pause();
	}
}

/** Where the original's stage-height arithmetic put the bus. */
const BUS_Y = 436;

type Screen =
	| 'main'
	| 'instructions'
	| 'achievements'
	| 'level'
	| 'driver'
	| 'win'
	| 'lose'
	| 'play';

const SYMBOLS: Record<Exclude<Screen, 'play'>, string> = {
	main: 'MENU_main',
	instructions: 'MENU_Instructions',
	achievements: 'MENU_Achievements',
	level: 'MENU_Level',
	driver: 'MENU_Driver',
	win: 'MENU_Win',
	lose: 'MENU_Lose',
};

/** Where each menu's plain buttons lead. */
const LINKS: Record<string, Screen> = {
	InstructionsButton: 'instructions',
	AchievementsButton: 'achievements',
	achievementsButton: 'achievements',
	PickLevelButton: 'level',
	PickDriverButton: 'driver',
	MainMenuButton: 'main',
	mainMenuButton: 'main',
	PlayButton: 'level',
};

const VIDEO = { menu: 109, logo: 107, transition: 95, right: 37, left: 39 };
/** The transition's frame that covers the whole screen, where the menus swap. */
const COVERED = 17;
const TEXT_SHADOW = { color: '#000', blur: 2, x: 1.4, y: 1.4 };

class BearBusBash implements Game {
	readonly width = WIDTH;
	readonly height = HEIGHT;
	readonly fps = 30;

	#movie: Movie | null = null;
	#audio = new GameAudio(BASE);
	#progress = new Progress();
	#buttons = new Buttons();
	#screen: Screen = 'main';
	#menu: Clip | null = null;
	#back: Clip | null = null;
	#logo: Clip | null = null;
	#maps: Clip[] = [];
	#locks: Clip[] = [];
	#drive: Drive | null = null;
	#pause_screen: Clip | null = null;
	#pause_button: Clip | null = null;
	#mute_text: Clip | null = null;
	#paused = false;
	#last: Results | null = null;
	#transition: { clip: Clip; to: Screen | null; steps: number } | null = null;
	#mouse = { x: -1, y: -1 };
	/** What the mouse is over, when it isn't one of the movie's buttons. */
	#hovered: number | null = null;
	#over_mute = false;
	/** The driver whose picture has been enlarged. */
	#lifted: Clip | null = null;

	get muted() {
		return this.#audio.muted;
	}
	set muted(muted: boolean) {
		this.#audio.muted = muted;
	}

	async load() {
		const movie = (this.#movie = await loadMovie(BASE));
		const stop = (clip: Clip) => clip.stop();
		movie.scripts.set('WarningText', { 1: stop });
		movie.scripts.set('BusStop', { 1: stop, 31: stop });
		movie.scripts.set(69, { 1: stop, 15: stop });
		for (const id of [73, 77, 81, 85, 89, 93, 318, 382, 535])
			movie.scripts.set(id, { 1: stop });

		const av1 =
			document.createElement('video').canPlayType('video/mp4; codecs="av01.0.05M.08"') ===
			'probably';
		const src = (name: string) => `${BASE}/${name}-${av1 ? 'av1' : 'h264'}.mp4`;
		const videos = movie.videos;
		videos.set(VIDEO.menu, new AlphaVideo(src('menu'), { loop: true }));
		videos.set(VIDEO.logo, new AlphaVideo(src('logo'), { loop: true, alpha: true }));
		videos.set(VIDEO.transition, new AlphaVideo(src('transition'), { alpha: true }));
		videos.set(VIDEO.right, new AlphaVideo(src('sign-right'), { alpha: true }));
		videos.set(VIDEO.left, new AlphaVideo(src('sign-left'), { alpha: true }));

		this.#back = movie.create('menuBGVideo');
		this.#logo = movie.create('menuLogoVideo');
		this.#pause_button = movie.create('PauseButton').place(835, 0);
		this.#mute_text = movie.create('buttonIcons').place(945, 15, 0.25);
		this.#audio.prepare('coin', 'hit', 'turbo', 'transition');
		await Promise.all([videos.get(VIDEO.menu)?.ready(), videos.get(VIDEO.logo)?.ready()]);
		this.reset();
	}

	reset() {
		this.#progress = new Progress();
		this.#transition = null;
		this.#last = null;
		this.#show('main');
		this.#audio.song('music-menu');
	}

	/** Goes to a screen at once. */
	#show(screen: Screen) {
		const movie = this.#movie;
		if (!movie) return;
		this.#buttons.reset();
		this.#hovered = null;
		this.#lifted = null;
		this.#paused = false;
		this.#pause_screen = null;
		this.#screen = screen;
		this.#maps = [];
		this.#locks = [];
		this.#drive?.end();
		this.#drive = null;
		const background = movie.videos.get(VIDEO.menu);
		const logo = movie.videos.get(VIDEO.logo);
		if (screen === 'play') {
			this.#menu = null;
			background?.pause();
			logo?.pause();
			this.#audio.song(`music-${this.#progress.level}`, { restart: true });
			this.#drive = new Drive(movie, this.#audio, this.#progress);
			return;
		}
		if (!background?.playing) background?.play();
		if (screen === 'main') logo?.play();
		else logo?.pause();
		const menu = (this.#menu = movie.create(SYMBOLS[screen]));
		if (screen === 'level') this.#fillLevels(movie, menu);
		if (screen === 'driver') this.#fillDrivers(menu);
		if (screen === 'achievements')
			for (const [i, has] of Object.values(this.#progress.has).entries())
				menu.get(`B${i + 1}`).gotoAndStop(has ? 1 : 2);
		if (screen === 'lose')
			menu.get('characterContainer').gotoAndStop(this.#progress.driver + 4);
		if (screen === 'win') {
			menu.get('characterContainer').gotoAndStop(this.#progress.driver + 1);
			if (this.#last) menu.gotoAndStop(this.#progress.win(this.#last) ? 2 : 1);
		}
	}

	#fillLevels(movie: Movie, menu: Clip) {
		for (let level = 1; level <= ROUTES.length; level++) {
			const { x, y } = menu.get(`Level${level}Button`);
			const map = movie.create('miniMapBG').place(x, y, 1.4);
			map.gotoAndStop(level);
			this.#maps.push(map);
			if (level <= this.#progress.unlocked) continue;
			map.alpha = 0.5;
			this.#locks.push(movie.create('LockSymbol').place(x + 70, y - 70));
		}
	}

	#fillDrivers(menu: Clip) {
		for (const driver of DRIVERS) {
			const bars = menu.get(`${driver.name}Attributes`);
			bars.get('SpeedBar').scaleX = driver.max_speed / 85;
			bars.get('BoostBar').scaleX = driver.boost_refresh / 0.3;
			bars.get('SteeringBar').scaleX = driver.steering / 5;
		}
	}

	/** Goes to a screen behind the bus wiping across. */
	#wipe(to: Screen) {
		const video = this.#movie?.videos.get(VIDEO.transition);
		if (!this.#movie || !video) return this.#show(to);
		this.#buttons.reset();
		video.play(0);
		this.#audio.play('transition');
		this.#transition = { clip: this.#movie.create('myTransition'), to, steps: 0 };
	}

	step(input: Input) {
		const drive = this.#drive;
		if (drive) {
			if (input.pressed('pause')) this.#setPaused(!this.#paused);
			if (this.#paused) return;
			drive.step(input);
			if (!drive.outcome) return;
			this.#last = drive.results;
			this.#audio.song('music-menu');
			this.#show(drive.outcome);
			return;
		}
		this.#menu?.advance();
		const wipe = this.#transition;
		if (!wipe) return;
		const video = this.#movie?.videos.get(VIDEO.transition);
		wipe.steps++;
		// The video keeps its own time; the count is only for one that won't play.
		if (wipe.to && ((video?.frame ?? 0) >= COVERED || wipe.steps > 60)) {
			this.#show(wipe.to);
			wipe.to = null;
		}
		if (!wipe.to && (video?.ended || wipe.steps > 90)) {
			video?.pause();
			this.#transition = null;
		}
	}

	#setPaused(paused: boolean) {
		this.#paused = paused;
		this.#buttons.reset();
		this.#pause_screen = paused ? (this.#movie?.create('PauseScreen') ?? null) : null;
	}

	draw(ctx: CanvasRenderingContext2D) {
		if (this.#drive) {
			this.#drive.draw(ctx);
			this.#pause_button?.draw(ctx);
			this.#mute_text?.draw(ctx);
			this.#pause_screen?.draw(ctx);
			return;
		}
		if (this.#screen !== 'win') this.#back?.draw(ctx);
		if (this.#screen === 'main') this.#logo?.draw(ctx);
		for (const map of this.#maps) map.draw(ctx);
		this.#menu?.draw(ctx);
		for (const lock of this.#locks) lock.draw(ctx);
		if (this.#screen === 'level') this.#drawBests(ctx);
		if (this.#screen === 'win') this.#drawResults(ctx);
		this.#mute_text?.draw(ctx);
		this.#transition?.clip.draw(ctx);
	}

	#drawBests(ctx: CanvasRenderingContext2D) {
		if (!this.#movie) return;
		for (const [level, { score, time }] of this.#progress.best) {
			const { x, y } = this.#maps[level - 1];
			drawText(ctx, this.#movie, `Time: ${clock(time)}\nScore: ${score}`, {
				font: FONT,
				size: 20,
				color: '#fff',
				x: x - 98,
				y: y - 98,
				width: 196,
				align: 'center',
				shadow: TEXT_SHADOW,
			});
		}
	}

	#drawResults(ctx: CanvasRenderingContext2D) {
		const r = this.#last;
		if (!r || !this.#movie) return;
		const lines = [
			`Time:\t${clock(r.time)}`,
			`Passengers:\t${r.passengers}/${r.max_passengers}`,
			`Top Speed:\t${Math.round(r.top_speed * 2)}mph`,
			`Coins:\t${r.pickups}`,
			`Damage:\t${r.hits}`,
			'',
			`Score:\t${scoreOf(r)}`,
		];
		drawText(ctx, this.#movie, lines.join('\n'), {
			font: FONT,
			size: 32,
			color: '#000',
			x: 352,
			y: 152,
			tabs: [230],
		});
	}

	pointer(event: StagePointer) {
		if (event.type === 'leave') this.#mouse = { x: -1, y: -1 };
		else this.#mouse = { x: event.x, y: event.y };
		const { x, y } = this.#mouse;

		this.#over_mute = !this.#paused && x > 905 && y >= 0 && y < 34;
		this.#mute_text?.place(945, 15, this.#over_mute ? 0.35 : 0.25);
		if (this.#over_mute && event.type === 'up') this.muted = !this.muted;

		// Nothing answers while the menus are changing.
		if (this.#transition) return;
		if (this.#drive) return this.#playPointer(event);
		const menu = this.#menu;
		if (!menu) return;
		const clicked = this.#buttons.handle(menu, event);
		const over = this.#buttons.over?.name ?? '';
		if (this.#screen === 'level') this.#hoverLevel(over);
		if (this.#screen === 'driver') this.#hoverDriver(menu, over);
		if (this.#screen === 'achievements') this.#hoverAchievement(menu);
		if (clicked) this.#click(clicked.name);
	}

	#playPointer(event: StagePointer) {
		const root = this.#pause_screen ?? this.#pause_button;
		if (!root) return;
		const clicked = this.#buttons.handle(root, event);
		if (!clicked) return;
		if (clicked === this.#pause_button) return this.#setPaused(true);
		switch (clicked.name) {
			case 'continueButton':
				return this.#setPaused(false);
			case 'retryButton':
				return this.#show('play');
			default:
				this.#audio.song('music-menu');
				this.#show(LINKS[clicked.name] ?? 'main');
		}
	}

	#click(name: string) {
		const level = /^Level(\d)Button$/.exec(name);
		if (level) {
			const picked = Number(level[1]);
			if (picked > this.#progress.unlocked) return;
			this.#progress.level = picked;
			return this.#wipe('driver');
		}
		const driver = /^Driver(\d)Button$/.exec(name);
		if (driver) {
			this.#progress.driver = Number(driver[1]) - 1;
			return this.#show('play');
		}
		if (name === 'ReplayButton') return this.#show('play');
		const to = LINKS[name];
		if (to) this.#wipe(to);
	}

	#hoverLevel(over: string) {
		const level = Number(/^Level(\d)Button$/.exec(over)?.[1] ?? 0);
		const open = level > 0 && level <= this.#progress.unlocked;
		for (const [i, map] of this.#maps.entries())
			map.place(map.x, map.y, open && i === level - 1 ? 1.5 : 1.4);
		this.#hovered = level && !open ? -level : null;
	}

	#hoverDriver(menu: Clip, over: string) {
		const i = Number(/^Driver(\d)Button$/.exec(over)?.[1] ?? 0) - 1;
		const next = i >= 0 ? menu.get(DRIVERS[i].name) : null;
		if (next === this.#lifted) return;
		const lift = (clip: Clip, by: number) => {
			clip.scaleX += 0.05 * by;
			clip.scaleY += 0.05 * by;
			clip.x -= 8 * by;
			clip.y -= 8 * by;
		};
		if (this.#lifted) lift(this.#lifted, -1);
		if (next) lift(next, 1);
		this.#lifted = next;
	}

	#hoverAchievement(menu: Clip) {
		const { x, y } = this.#mouse;
		let over = 0;
		for (let i = 1; i <= 10; i++) {
			const b = menu.get(`B${i}`).bounds();
			if (b && x >= b.left && x <= b.right && y >= b.top && y <= b.bottom) over = i;
		}
		menu.get('achievementsInfo').gotoAndStop(over + 1);
	}

	cursor() {
		if (this.#over_mute) return 'pointer';
		if (this.#transition || !this.#buttons.over || this.#hovered !== null)
			return 'default';
		return 'pointer';
	}

	setRunning(running: boolean) {
		this.#audio.setRunning(running);
		for (const video of this.#movie?.videos.values() ?? []) video.hold(!running);
	}

	destroy() {
		this.#audio.destroy();
		this.#movie?.destroy();
		this.#movie = null;
	}
}

export default () => new BearBusBash();
