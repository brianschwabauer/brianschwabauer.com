/**
 * The rules of Boxy McSquares, with no drawing and no clock of their own.
 *
 * Dr. Curvy has trapped the McSquares in your screen. Any square nothing is
 * covering can be tapped to rescue it; tapping a covered one, or one of Dr.
 * Curvy's circles, traps two more. Waves keep coming until the arena is full.
 *
 * A run is a pure function of its seed and the taps made at each tick, so the
 * same seed always deals the same squares. To keep that true across browsers,
 * nothing in here may use Math.random, Math.sin, Math.pow or Math.hypot: only
 * arithmetic and Math.sqrt are exact everywhere.
 *
 * Units are arena units: the arena is always 900 x 1600, whatever the screen.
 */

/**
 * Who a square is, which is how it behaves.
 * - `plain`: drifts.
 * - `grin`: splits in two when rescued.
 * - `shades`: climbs back on top of the pile when he's been covered a while.
 * - `scaredy`: bolts when a neighbor is rescued.
 */
export type Kind = 'plain' | 'grin' | 'shades' | 'scaredy';

interface Mover {
	id: number;
	/** Center, and the center one tick ago (drawing interpolates between them). */
	x: number;
	y: number;
	prev_x: number;
	prev_y: number;
	vx: number;
	vy: number;
	/** Tick it appeared on. */
	born: number;
}

export interface Square extends Mover {
	kind: Kind;
	size: number;
	/** 0-360. */
	hue: number;
	/** Slight per-square lightness offset, -1 to 1. */
	shade: number;
	/** Last tick it could be tapped, for the grace period. -1: not yet. */
	last_open: number;
	/** Tick it starts covering what's under it: after its entrance, or a climb. */
	settles: number;
	/** Shades only: tick of the next climb. */
	climbs: number;
	/** Extra velocity from a fright or a split, fading out. */
	dash_x: number;
	dash_y: number;
}

/** One of Dr. Curvy's circles. Always on top of every square, never tappable. */
export interface Ball extends Mover {
	radius: number;
	/** Dr. Curvy himself. */
	boss: boolean;
}

export type RunEvent =
	| { type: 'rescue'; square: Square; points: number; streak: number; blast: boolean }
	| { type: 'split'; squares: Square[] }
	| { type: 'climb'; square: Square }
	| { type: 'blast'; x: number; y: number }
	| {
			type: 'miss';
			square?: Square;
			ball?: Ball;
			covered_by: Square[];
			/** Tapped while a wave was arriving: nothing was trapped for it. */
			free: boolean;
	  }
	/** The clock ran out and trapped one more. */
	| { type: 'late' }
	| { type: 'cleared'; bonus: number; perfect: boolean; balls: Ball[] }
	| { type: 'wave' }
	| { type: 'over' };

export const ARENA_W = 900;
export const ARENA_H = 1600;
export const TICKS_PER_SECOND = 120;
/** The run ends when this many squares are in the arena. */
export const MAX_SQUARES = 30;
/** Corner radius as a share of the square's size. */
export const CORNER = 0.2;
/** Dr. Curvy comes himself on every wave divisible by this. */
export const BOSS_EVERY = 5;
/** Rescues without a pause for each step of the multiplier. */
export const STREAK_STEP = 5;
export const MAX_MULTIPLIER = 8;

/** Squares trapped by a wrong tap. */
const MISS_PENALTY = 2;
/** An overlap thinner than this share of the smaller square doesn't cover it. */
const COVER_TOLERANCE = 0.04;
/** A square covered this recently still counts: the finger was on its way. */
const GRACE_TICKS = 18;
/** A new square covers nothing until its entrance has mostly played. */
const SETTLE_TICKS = 12;
/** Ticks between squares as a wave pours in. */
const POUR_TICKS = 4;
/** Pause between a cleared wave and the next one. */
const REST_TICKS = 108;
/** How far outside a square a tap still finds it. */
const TAP_SLOP = 24;
/** Longest gap between rescues that keeps a streak going. */
const STREAK_TICKS = 1.2 * TICKS_PER_SECOND;
/** Every this many in a streak, everything uncovered is rescued at once. */
const BLAST_EVERY = 15;
/** How close a rescue has to be to frighten Scaredy. */
const FRIGHT_RANGE = 420;
/** Share of a dash left after each tick. */
const DASH_FADE = 0.975;
const SPLIT_SIZE = 0.62;
/** How long circles may sit on the last way out before they move along. */
const PARKED_TICKS = 60;

/** The wave each character first shows up on, alone. */
export const DEBUTS: Partial<Record<number, Exclude<Kind, 'plain'>>> = {
	2: 'grin',
	3: 'shades',
	4: 'scaredy',
};
/** Dr. Curvy leaves some of his circles behind from this wave on. */
export const CREW_FROM = 6;

export interface Wave {
	count: number;
	size: number;
	speed: number;
	/** Width of the band of hues, in degrees. */
	hue_spread: number;
	/** Ticks without a rescue before another square is trapped. */
	clock: number;
	/** Chance of each character in `kinds`, per square. */
	odds: number;
	kinds: Kind[];
	/** Dr. Curvy's circles rolling over the pile. */
	crew: number;
	boss: boolean;
}

/** Size swings from wave to wave, so the ramp isn't one straight line. */
const SIZE_WOBBLE = [0, 0.012, -0.012, 0.022, -0.006];

export function waveSettings(wave: number): Wave {
	const n = wave - 1;
	/** 0 on the first wave, halfway at the sixth, never quite 1. */
	const t = n / (n + 5);
	const area = 0.08 - 0.035 * t + SIZE_WOBBLE[n % SIZE_WOBBLE.length];
	// The clock is what ends every run: it keeps shrinking until nobody can
	// tap fast enough. Multiplied out, since Math.pow isn't exact everywhere.
	let clock = 3;
	for (let i = 0; i < n; i++) clock *= 0.87;
	const boss = wave % BOSS_EVERY === 0;
	const debut = DEBUTS[wave];
	const kinds: Kind[] = debut
		? [debut]
		: Object.entries(DEBUTS).flatMap(([from, kind]) =>
				kind && Number(from) < wave ? [kind] : [],
			);
	return {
		count: Math.min(24, 8 + n) - (boss ? 4 : 0),
		size: Math.sqrt(area * ARENA_W * ARENA_H),
		speed: 130 + 370 * t,
		hue_spread: 300 - 200 * t,
		clock: Math.round(clock * TICKS_PER_SECOND),
		odds: debut ? 0.35 : 0.1,
		kinds,
		crew:
			boss || wave < CREW_FROM ? 0 : Math.min(3, 1 + Math.floor((wave - CREW_FROM) / 5)),
		boss,
	};
}

export function multiplierFor(streak: number) {
	return Math.min(MAX_MULTIPLIER, 1 + Math.floor(streak / STREAK_STEP));
}

/** mulberry32: small, fast, and integer-only until the final divide. */
function createRandom(seed: number) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** Whether two rounded squares overlap by enough to see. */
export function overlaps(a: Square, b: Square) {
	const reach = (a.size + b.size) * (0.5 - CORNER);
	const dx = Math.max(Math.abs(a.x - b.x) - reach, 0);
	const dy = Math.max(Math.abs(a.y - b.y) - reach, 0);
	const depth = (a.size + b.size) * CORNER - Math.sqrt(dx * dx + dy * dy);
	return depth > Math.min(a.size, b.size) * COVER_TOLERANCE;
}

function ballOverlaps(s: Square, ball: Ball) {
	const reach = s.size * (0.5 - CORNER);
	const dx = Math.max(Math.abs(s.x - ball.x) - reach, 0);
	const dy = Math.max(Math.abs(s.y - ball.y) - reach, 0);
	const depth = s.size * CORNER + ball.radius - Math.sqrt(dx * dx + dy * dy);
	return depth > s.size * COVER_TOLERANCE;
}

export class Run {
	/** Bottom to top. */
	squares: Square[] = [];
	balls: Ball[] = [];
	tick = 0;
	wave = 1;
	settings: Wave;
	score = 0;
	rescued = 0;
	misses = 0;
	/** Quick rescues in a row, and the most there have been. */
	streak = 0;
	best_streak = 0;
	/** Ticks left to keep the streak. */
	streak_left = 0;
	/** Ticks left before another square is trapped. */
	clock: number;
	over = false;
	/** What happened since the caller last emptied this. */
	events: RunEvent[] = [];

	#random: () => number;
	#next_id = 1;
	#hue: number;
	/** Squares of this wave still to pour in. */
	#pouring: number;
	#rest = 0;
	#wave_misses = 0;
	/** Where Dr. Curvy is headed: wherever the last tap was. */
	#lure = { x: ARENA_W / 2, y: ARENA_H / 2 };
	/** Ticks in a row with nobody to rescue. */
	#stuck = 0;

	constructor(seed: number) {
		this.settings = waveSettings(1);
		this.#random = createRandom(seed);
		this.#hue = this.#random() * 360;
		this.#pouring = this.settings.count;
		this.clock = this.settings.clock;
	}

	/** A wave is still arriving: the clock waits and a wrong tap is free. */
	get pouring() {
		return this.#pouring > 0;
	}

	get multiplier() {
		return multiplierFor(this.streak);
	}

	step() {
		if (this.over) return;
		this.tick++;

		for (const s of this.squares) this.#moveSquare(s);
		for (const ball of this.balls) this.#moveBall(ball);

		// Only while someone can be rescued: with every square covered there is
		// no move to make, so neither clock may run.
		const has_move = this.squares.some((s) => this.isOpen(s));
		this.#stuck = has_move ? 0 : this.#stuck + 1;
		if (this.#stuck === PARKED_TICKS) {
			this.#stuck = 0;
			for (const ball of this.balls) {
				ball.vx = -ball.vx;
				ball.vy = -ball.vy;
				if (!ball.boss) continue;
				this.#lure = {
					x: ball.x < ARENA_W / 2 ? ARENA_W : 0,
					y: ball.y < ARENA_H / 2 ? ARENA_H : 0,
				};
			}
		}

		if (this.#pouring > 0) {
			if (this.tick % POUR_TICKS === 0) {
				this.#pouring--;
				this.#trap();
				if (this.#pouring === 0) this.#sendBalls();
			}
		} else if (this.squares.length === 0) {
			if (++this.#rest >= REST_TICKS) this.#nextWave();
		} else if (has_move) {
			if (this.streak > 0 && --this.streak_left <= 0) this.streak = 0;
			if (--this.clock <= 0) {
				this.clock = this.settings.clock;
				this.events.push({ type: 'late' });
				this.#trap();
			}
		}

		this.#climb();
		for (const s of this.squares) {
			if (this.isOpen(s)) s.last_open = this.tick;
		}
	}

	/** Whether this square can be tapped right now. */
	isOpen(square: Square) {
		return (
			!this.balls.some((ball) => ballOverlaps(square, ball)) &&
			this.coveredBy(square).length === 0
		);
	}

	/** The squares on top of this one. */
	coveredBy(square: Square) {
		const above = this.squares.slice(this.squares.indexOf(square) + 1);
		return above.filter((s) => this.tick >= s.settles && overlaps(square, s));
	}

	/** A tap, in arena units. A tap that finds nothing does nothing. */
	tap(x: number, y: number) {
		if (this.over) return;
		this.#lure = { x, y };
		const under = this.#squaresAt(x, y, 0);
		const ball = this.balls.findLast((b) => {
			const dx = b.x - x;
			const dy = b.y - y;
			return dx * dx + dy * dy <= b.radius * b.radius;
		});
		if (under.length === 0 && !ball) {
			under.push(...this.#squaresAt(x, y, TAP_SLOP).slice(0, 1));
		}

		// Topmost first. A square that slid under something as the finger came
		// down is still found through it, for as long as its grace lasts.
		const target = under.find(
			(s) => s.last_open >= 0 && this.tick - s.last_open <= GRACE_TICKS,
		);
		if (target) this.#rescueFrom(target);
		else if (ball || under.length > 0) this.#miss(ball ? undefined : under[0], ball);
	}

	#rescueFrom(target: Square) {
		this.streak++;
		this.best_streak = Math.max(this.best_streak, this.streak);
		this.streak_left = STREAK_TICKS;
		this.clock = this.settings.clock;
		// Who else goes is settled before anyone leaves, so nobody the first
		// rescue uncovers is swept up with them.
		const others =
			this.streak % BLAST_EVERY === 0
				? this.squares.filter((s) => s !== target && this.isOpen(s))
				: [];
		this.#rescue(target, false);
		if (others.length > 0) {
			this.events.push({ type: 'blast', x: target.x, y: target.y });
			for (const s of others) this.#rescue(s, true);
		}
		if (!this.over && this.squares.length === 0 && !this.pouring) this.#clearWave();
	}

	#rescue(square: Square, blast: boolean) {
		this.squares.splice(this.squares.indexOf(square), 1);
		this.rescued++;
		const points = 10 * this.multiplier;
		this.score += points;
		this.events.push({ type: 'rescue', square, points, streak: this.streak, blast });

		for (const s of this.squares) {
			if (s.kind !== 'scaredy') continue;
			const dx = s.x - square.x;
			const dy = s.y - square.y;
			const distance = Math.sqrt(dx * dx + dy * dy);
			if (distance > FRIGHT_RANGE) continue;
			// Straight away from it, or straight up when they were stacked.
			s.dash_x = distance > 1 ? (dx / distance) * 1300 : 0;
			s.dash_y = distance > 1 ? (dy / distance) * 1300 : -1300;
		}

		if (square.kind === 'grin') {
			const size = square.size * SPLIT_SIZE;
			const halves = [-1, 1].map((side) => {
				const half = this.#createSquare('plain', size);
				// The parent may be against a wall, where one half has no room.
				const x = square.x + side * size * 0.45;
				half.x = half.prev_x = Math.min(Math.max(x, size / 2), ARENA_W - size / 2);
				half.y = half.prev_y = square.y;
				half.hue = square.hue;
				half.dash_x = side * 700;
				return half;
			});
			for (const half of halves) this.#add(half);
			this.events.push({ type: 'split', squares: halves });
		}
	}

	#miss(square?: Square, ball?: Ball) {
		const free = this.pouring;
		this.events.push({
			type: 'miss',
			square,
			ball,
			covered_by: square ? this.coveredBy(square) : [],
			free,
		});
		if (free) return;
		this.misses++;
		this.#wave_misses++;
		this.streak = 0;
		for (let i = 0; i < MISS_PENALTY; i++) this.#trap();
	}

	#squaresAt(x: number, y: number, slop: number) {
		return this.squares
			.filter((s) => {
				const reach = s.size / 2 + slop;
				return Math.abs(s.x - x) <= reach && Math.abs(s.y - y) <= reach;
			})
			.reverse();
	}

	#moveSquare(s: Square) {
		s.prev_x = s.x;
		s.prev_y = s.y;
		s.x += (s.vx + s.dash_x) / TICKS_PER_SECOND;
		s.y += (s.vy + s.dash_y) / TICKS_PER_SECOND;
		s.dash_x *= DASH_FADE;
		s.dash_y *= DASH_FADE;
		const half = s.size / 2;
		if (s.x < half) {
			s.x = half;
			s.vx = Math.abs(s.vx);
			s.dash_x = Math.abs(s.dash_x);
		} else if (s.x > ARENA_W - half) {
			s.x = ARENA_W - half;
			s.vx = -Math.abs(s.vx);
			s.dash_x = -Math.abs(s.dash_x);
		}
		if (s.y < half) {
			s.y = half;
			s.vy = Math.abs(s.vy);
			s.dash_y = Math.abs(s.dash_y);
		} else if (s.y > ARENA_H - half) {
			s.y = ARENA_H - half;
			s.vy = -Math.abs(s.vy);
			s.dash_y = -Math.abs(s.dash_y);
		}
	}

	#moveBall(ball: Ball) {
		if (ball.boss) {
			// He rolls after your finger, and every rescue takes him down a size.
			const dx = this.#lure.x - ball.x;
			const dy = this.#lure.y - ball.y;
			const distance = Math.max(Math.sqrt(dx * dx + dy * dy), 80);
			const speed = 200 + this.settings.speed * 0.35;
			ball.vx += ((dx / distance) * speed - ball.vx) * 0.02;
			ball.vy += ((dy / distance) * speed - ball.vy) * 0.02;
			const share = Math.min(this.squares.length / this.settings.count, 1);
			ball.radius += (80 + 130 * share - ball.radius) * 0.05;
		}
		ball.prev_x = ball.x;
		ball.prev_y = ball.y;
		ball.x += ball.vx / TICKS_PER_SECOND;
		ball.y += ball.vy / TICKS_PER_SECOND;
		// Turned around only on the way out, so they can roll in from outside.
		const { radius } = ball;
		if (ball.x < radius && ball.vx < 0) ball.vx = -ball.vx;
		if (ball.x > ARENA_W - radius && ball.vx > 0) ball.vx = -ball.vx;
		if (ball.y < radius && ball.vy < 0) ball.vy = -ball.vy;
		if (ball.y > ARENA_H - radius && ball.vy > 0) ball.vy = -ball.vy;
	}

	/** Every Shades who's due, and covered, goes back to the top of the pile. */
	#climb() {
		const due = this.squares.filter((s) => s.kind === 'shades' && this.tick >= s.climbs);
		for (const s of due) {
			if (this.coveredBy(s).length === 0) continue;
			this.squares.splice(this.squares.indexOf(s), 1);
			this.squares.push(s);
			s.settles = this.tick + SETTLE_TICKS;
			s.climbs = this.#nextClimb();
			this.events.push({ type: 'climb', square: s });
		}
	}

	#nextClimb() {
		return this.tick + Math.round((1.2 + this.#random() * 1.2) * TICKS_PER_SECOND);
	}

	#clearWave() {
		const perfect = this.#wave_misses === 0;
		const bonus =
			50 * this.wave * (perfect ? 2 : 1) + (this.settings.boss ? 100 * this.wave : 0);
		this.score += bonus;
		this.events.push({ type: 'cleared', bonus, perfect, balls: this.balls });
		this.balls = [];
	}

	#nextWave() {
		this.#rest = 0;
		this.#wave_misses = 0;
		this.wave++;
		this.settings = waveSettings(this.wave);
		this.#pouring = this.settings.count;
		this.clock = this.settings.clock;
		// The break between waves never costs a streak.
		this.streak_left = STREAK_TICKS;
		this.#hue = this.#random() * 360;
		this.events.push({ type: 'wave' });
	}

	#sendBalls() {
		if (this.settings.boss) {
			this.#lure = { x: ARENA_W / 2, y: ARENA_H / 2 };
			this.#addBall(ARENA_W / 2, -220, 0, 200, 210, true);
		}
		for (let i = 0; i < this.settings.crew; i++) {
			const radius = 85 + this.#random() * 30;
			const from_left = this.#random() < 0.5;
			const speed = this.settings.speed * (0.7 + this.#random() * 0.5);
			this.#addBall(
				from_left ? -radius : ARENA_W + radius,
				radius + this.#random() * (ARENA_H - radius * 2),
				from_left ? speed : -speed,
				(this.#random() - 0.5) * speed * 2,
				radius,
				false,
			);
		}
	}

	#addBall(x: number, y: number, vx: number, vy: number, radius: number, boss: boolean) {
		this.balls.push({
			id: this.#next_id++,
			x,
			y,
			prev_x: x,
			prev_y: y,
			vx,
			vy,
			radius,
			boss,
			born: this.tick,
		});
	}

	/** Add one square to the top of the pile. */
	#trap() {
		const { size, kinds, odds } = this.settings;
		const roll = this.#random();
		this.#add(this.#createSquare(kinds[Math.floor(roll / odds)] ?? 'plain', size));
	}

	#createSquare(kind: Kind, size: number): Square {
		const { speed, hue_spread } = this.settings;
		const velocity = () =>
			speed * (0.5 + this.#random()) * (this.#random() < 0.5 ? -1 : 1);
		const x = size / 2 + this.#random() * (ARENA_W - size);
		const y = size / 2 + this.#random() * (ARENA_H - size);
		return {
			id: this.#next_id++,
			kind,
			size,
			x,
			y,
			prev_x: x,
			prev_y: y,
			vx: velocity(),
			vy: velocity(),
			hue: (this.#hue + (this.#random() - 0.5) * hue_spread + 360) % 360,
			shade: this.#random() * 2 - 1,
			born: this.tick,
			last_open: -1,
			settles: this.tick + SETTLE_TICKS,
			climbs: this.#nextClimb(),
			dash_x: 0,
			dash_y: 0,
		};
	}

	#add(square: Square) {
		if (this.over) return;
		this.squares.push(square);
		if (this.squares.length >= MAX_SQUARES) {
			this.over = true;
			this.events.push({ type: 'over' });
		}
	}
}
