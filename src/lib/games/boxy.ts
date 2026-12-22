/**
 * The rules of Boxy McSquares, with no drawing and no clock of their own.
 *
 * Dr. Curvy has trapped the McSquares in your screen. Any square nothing is
 * covering can be tapped to rescue it; tapping a covered one, or one of Dr.
 * Curvy's circles, traps two more. Waves keep coming until the arena is full.
 *
 * A run is a pure function of its seed, how far the player has ever got, and the
 * taps made at each tick, so the same three always deal the same squares. To keep that true across browsers,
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

/**
 * A wave with a rule of its own, one of these dealt at random.
 * - `tiny`: a swarm of little ones.
 * - `giants`: a few huge ones, hiding each other.
 * - `conga`: one long line, everybody following the leader.
 * - `gravity`: they drop, and hop around on the floor in a heap.
 * - `big`: Big Boxy, who splits, and whose halves split, and theirs.
 * - `whirl`: the whole pile goes around the middle, the inside faster.
 */
export type Twist = 'tiny' | 'giants' | 'conga' | 'gravity' | 'big' | 'whirl';

/**
 * What Dr. Curvy does on his wave.
 * - `chase`: rolls after your finger.
 * - `decoys`: also brings two fakes, who don't.
 * - `bounce`: ricochets off the walls, faster the fewer squares are left.
 */
export type Trick = 'chase' | 'decoys' | 'bounce';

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
	/** Seeds what a plain square's face looks like. 0 is Boxy's own. */
	face: number;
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
	/** How many more times it splits: its halves have one fewer. */
	splits: number;
	/** How hard it leaves the floor when there's gravity. */
	hop: number;
	/** Last tick it hit a wall, and whether that was a side one. */
	bumped: number;
	bumped_sideways: boolean;
}

/** One of Dr. Curvy's circles. Always on top of every square, never tappable. */
export interface Ball extends Mover {
	radius: number;
	/** Dr. Curvy himself. */
	boss: boolean;
	/** One of his fakes. */
	decoy: boolean;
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
	| {
			type: 'cleared';
			bonus: number;
			perfect: boolean;
			/** The wave was too easy: the next one is jumped, and paid for in `bonus`. */
			skips: boolean;
			balls: Ball[];
	  }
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

/** Clear a wave without a miss at this many ticks a rescue, and skip the next. */
const SKIP_PACE = 0.8 * TICKS_PER_SECOND;
/** Nobody needs to skip from here on. */
const SKIP_BEFORE = 10;

const TWISTS: Twist[] = ['tiny', 'giants', 'conga', 'gravity', 'big', 'whirl'];
const TRICKS: Trick[] = ['chase', 'decoys', 'bounce'];
/** Big Boxy's size, and how many times over he splits. */
const BIG_SIZE = 560;
const BIG_SPLITS = 3;
/** Distance between two in the conga line, as a share of their size. */
const CONGA_GAP = 0.55;
/** Arena units per second, per second. */
const GRAVITY = 2600;

/** What a wave is the first ever to have, if anything: it's never skipped. */
export type Debut = Exclude<Kind, 'plain'> | 'boss' | 'crew';

/** `seen`: the furthest wave the player has ever reached. */
function debutOf(wave: number, seen: number): Debut | null {
	if (wave <= seen) return null;
	if (wave === BOSS_EVERY) return 'boss';
	if (wave === CREW_FROM) return 'crew';
	return DEBUTS[wave] ?? null;
}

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
	debut: Debut | null;
	twist: Twist | null;
	trick: Trick;
}

/** Size swings from wave to wave, so the ramp isn't one straight line. */
const SIZE_WOBBLE = [0, 0.012, -0.012, 0.022, -0.006];

export function waveSettings(
	wave: number,
	seen = 0,
	twist: Twist | null = null,
	trick: Trick = 'chase',
): Wave {
	const n = wave - 1;
	/** 0 on the first wave, halfway at the sixth, never quite 1. */
	const t = n / (n + 5);
	const area = 0.08 - 0.035 * t + SIZE_WOBBLE[n % SIZE_WOBBLE.length];
	// The clock is what ends every run: it keeps shrinking until nobody can
	// tap fast enough. Multiplied out, since Math.pow isn't exact everywhere.
	let clock = 3;
	for (let i = 0; i < n; i++) clock *= 0.87;
	const boss = wave % BOSS_EVERY === 0;
	const debut = debutOf(wave, seen);
	const introduced = debut === null ? undefined : DEBUTS[wave];
	// Anyone you've met can turn up from the first wave.
	const kinds: Kind[] = introduced
		? [introduced]
		: Object.entries(DEBUTS).flatMap(([from, kind]) =>
				kind && Number(from) < Math.max(wave, seen + 1) ? [kind] : [],
			);
	let count = Math.min(24, 8 + n) - (boss ? 4 : 0);
	let size = Math.sqrt(area * ARENA_W * ARENA_H);
	let speed = 130 + 370 * t;
	if (twist === 'tiny') {
		count = Math.min(22, Math.round(count * 1.5));
		size *= 0.58;
	} else if (twist === 'giants') {
		count = Math.max(5, Math.round(count * 0.6));
		size *= 1.5;
	} else if (twist === 'big') {
		count = wave < 8 ? 1 : 2;
	} else if (twist === 'conga') {
		speed *= 1.3;
	}
	// Three circles to dodge, so fewer squares.
	if (boss && trick === 'decoys') count -= 2;
	return {
		count,
		size,
		speed,
		hue_spread: 300 - 200 * t,
		clock: Math.round(clock * TICKS_PER_SECOND),
		odds: introduced ? 0.35 : 0.1,
		kinds,
		// A twist is enough to deal with at first, so it gets one fewer.
		crew:
			boss || wave < CREW_FROM
				? 0
				: Math.min(3, (twist ? 0 : 1) + Math.floor((wave - CREW_FROM) / 5)),
		boss,
		debut,
		twist,
		trick,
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

/** Where a point bouncing between 0 and `span` is after `travelled`, and which way. */
function fold(travelled: number, span: number) {
	const lap = span * 2;
	const at = ((travelled % lap) + lap) % lap;
	return at < span ? { at, way: 1 } : { at: lap - at, way: -1 };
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
	#wave_rescues = 0;
	/** Ticks of this wave in which there was a move to make. */
	#wave_ticks = 0;
	#skipping = false;
	#seen: number;
	/** Eligible waves in a row with a twist (above 0) or without one (below). */
	#twist_run = 0;
	#twists: Twist[] = [];
	#tricks: Trick[] = [];
	/** The conga line: where its leader set out from, and how many have joined. */
	#line = { x: 0, y: 0, vx: 0, vy: 0, born: 0, joined: 0 };
	/** Which way a whirlpool turns. */
	#spin = 1;
	/** Where Dr. Curvy is headed: wherever the last tap was. */
	#lure = { x: ARENA_W / 2, y: ARENA_H / 2 };
	/** Ticks in a row with nobody to rescue. */
	#stuck = 0;

	/** `seen`: the furthest wave this player has ever reached, 0 on a first run. */
	constructor(seed: number, seen = 0) {
		this.#seen = seen;
		this.#random = createRandom(seed);
		this.#hue = this.#random() * 360;
		this.settings = this.#deal();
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
				this.#trap(true);
				if (this.#pouring === 0) this.#sendBalls();
			}
		} else if (this.squares.length === 0) {
			if (++this.#rest >= REST_TICKS) this.#nextWave();
		} else if (has_move) {
			this.#wave_ticks++;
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
		this.#wave_rescues++;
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

		if (square.splits > 0) {
			const size = square.size * SPLIT_SIZE;
			const halves = [-1, 1].map((side) => {
				const half = this.#createSquare('plain', size);
				// The parent may be against a wall, where one half has no room.
				const x = square.x + side * size * 0.45;
				half.x = half.prev_x = Math.min(Math.max(x, size / 2), ARENA_W - size / 2);
				half.y = half.prev_y = square.y;
				half.hue = square.hue;
				half.dash_x = side * 700;
				half.splits = square.splits - 1;
				// Big Boxy is Boxy all the way down.
				if (square.kind === 'plain') half.face = square.face;
				if (this.settings.twist === 'gravity') half.vy = -half.hop;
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
		const { twist } = this.settings;
		s.prev_x = s.x;
		s.prev_y = s.y;
		if (twist === 'whirl') {
			this.#whirl(s);
		} else {
			if (twist === 'gravity') s.vy += GRAVITY / TICKS_PER_SECOND;
			s.x += s.vx / TICKS_PER_SECOND;
			s.y += s.vy / TICKS_PER_SECOND;
		}
		s.x += s.dash_x / TICKS_PER_SECOND;
		s.y += s.dash_y / TICKS_PER_SECOND;
		s.dash_x *= DASH_FADE;
		s.dash_y *= DASH_FADE;
		const half = s.size / 2;
		if (s.x < half || s.x > ARENA_W - half) {
			const way = s.x < half ? 1 : -1;
			s.x = way === 1 ? half : ARENA_W - half;
			s.vx = way * Math.abs(s.vx);
			s.dash_x = way * Math.abs(s.dash_x);
			s.bumped = this.tick;
			s.bumped_sideways = true;
		}
		if (s.y < half || s.y > ARENA_H - half) {
			const way = s.y < half ? 1 : -1;
			s.y = way === 1 ? half : ARENA_H - half;
			s.vy = way * Math.abs(s.vy);
			s.dash_y = way * Math.abs(s.dash_y);
			if (twist === 'gravity') s.vy = way === 1 ? 0 : -s.hop;
			s.bumped = this.tick;
			s.bumped_sideways = false;
		}
	}

	/** Around the middle, on an ellipse the shape of the arena. */
	#whirl(s: Square) {
		const stretch = ARENA_H / ARENA_W;
		const dx = s.x - ARENA_W / 2;
		const dy = (s.y - ARENA_H / 2) / stretch;
		const radius = Math.sqrt(dx * dx + dy * dy);
		// Turning by exactly this angle needs no sine: see the note at the top.
		const k =
			(this.#spin * this.settings.speed * 1.3) / ((radius + 110) * 2 * TICKS_PER_SECOND);
		const cos = (1 - k * k) / (1 + k * k);
		const sin = (2 * k) / (1 + k * k);
		s.x = ARENA_W / 2 + dx * cos - dy * sin;
		s.y = ARENA_H / 2 + (dx * sin + dy * cos) * stretch;
	}

	#moveBall(ball: Ball) {
		if (ball.boss) {
			// Every rescue takes him down a size.
			const share = Math.min(this.squares.length / this.settings.count, 1);
			const { trick } = this.settings;
			const full = trick === 'chase' ? 210 : trick === 'bounce' ? 150 : 110;
			ball.radius += (80 + (full - 80) * share - ball.radius) * 0.05;
			if (trick === 'bounce') {
				const pace = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
				const speed = (640 + this.settings.speed * 0.3) * (1.35 - 0.35 * share);
				ball.vx *= speed / pace;
				ball.vy *= speed / pace;
			} else {
				const dx = this.#lure.x - ball.x;
				const dy = this.#lure.y - ball.y;
				const distance = Math.max(Math.sqrt(dx * dx + dy * dy), 80);
				// With fakes about he can take his time.
				const speed = (200 + this.settings.speed * 0.35) * (trick === 'decoys' ? 0.5 : 1);
				ball.vx += ((dx / distance) * speed - ball.vx) * 0.02;
				ball.vy += ((dy / distance) * speed - ball.vy) * 0.02;
			}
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
		this.#skipping =
			perfect &&
			this.#wave_ticks <= this.#wave_rescues * SKIP_PACE &&
			this.wave + 1 < SKIP_BEFORE &&
			(this.wave + 1) % BOSS_EVERY !== 0 &&
			debutOf(this.wave + 1, this.#seen) === null;
		let bonus =
			50 * this.wave * (perfect ? 2 : 1) + (this.settings.boss ? 100 * this.wave : 0);
		if (this.#skipping) {
			// What it would have been worth, or playing well would cost points.
			const skipped = this.wave + 1;
			bonus += 100 * skipped + waveSettings(skipped).count * 10 * this.multiplier;
		}
		this.score += bonus;
		this.events.push({
			type: 'cleared',
			bonus,
			perfect,
			skips: this.#skipping,
			balls: this.balls,
		});
		this.balls = [];
	}

	#nextWave() {
		this.#rest = 0;
		this.#wave_misses = 0;
		this.#wave_rescues = 0;
		this.#wave_ticks = 0;
		this.wave += this.#skipping ? 2 : 1;
		this.settings = this.#deal();
		this.#pouring = this.settings.count;
		this.clock = this.settings.clock;
		// The break between waves never costs a streak.
		this.streak_left = STREAK_TICKS;
		this.#hue = this.#random() * 360;
		this.events.push({ type: 'wave' });
	}

	/** Decide what the wave that's about to start is like. */
	#deal() {
		const { wave } = this;
		const boss = wave % BOSS_EVERY === 0;
		const debut = debutOf(wave, this.#seen);
		// Newcomers get the plain game first.
		const eligible = !boss && !debut && (wave > 1 || this.#seen >= CREW_FROM);
		let twist: Twist | null = null;
		if (eligible) {
			// Even odds, but never three in a row either way.
			const run = this.#twist_run;
			const wanted = run <= -2 || (run < 2 && this.#random() < 0.5);
			if (wanted) twist = this.#draw(this.#twists, TWISTS);
			this.#twist_run = wanted ? Math.max(run, 0) + 1 : Math.min(run, 0) - 1;
		}
		const trick = boss && !debut ? this.#draw(this.#tricks, TRICKS) : 'chase';

		if (twist === 'whirl') this.#spin = this.#random() < 0.5 ? -1 : 1;
		const settings = waveSettings(wave, this.#seen, twist, trick);
		if (twist === 'conga') {
			this.#line = {
				x: this.#random() * (ARENA_W - settings.size),
				y: this.#random() * (ARENA_H - settings.size),
				vx: settings.speed * 0.75 * (this.#random() < 0.5 ? -1 : 1),
				vy: settings.speed * 0.66 * (this.#random() < 0.5 ? -1 : 1),
				born: this.tick,
				joined: 0,
			};
		}
		return settings;
	}

	/** The next card of a deck, reshuffled when it runs out. */
	#draw<T>(deck: T[], cards: readonly T[]) {
		if (deck.length === 0) {
			deck.push(...cards);
			for (let i = deck.length - 1; i > 0; i--) {
				const j = Math.floor(this.#random() * (i + 1));
				[deck[i], deck[j]] = [deck[j], deck[i]];
			}
		}
		return deck.pop() as T;
	}

	#sendBalls() {
		if (this.settings.boss) {
			this.#lure = { x: ARENA_W / 2, y: ARENA_H / 2 };
			const { trick } = this.settings;
			const lean = this.#random() < 0.5 ? -1 : 1;
			this.#addBall(
				ARENA_W / 2,
				-220,
				trick === 'bounce' ? lean * 330 : 0,
				trick === 'bounce' ? 480 : 200,
				trick === 'chase' ? 210 : 165,
				'boss',
			);
			if (trick === 'decoys') {
				for (const side of [-1, 1]) {
					const radius = 70;
					this.#addBall(
						side < 0 ? -radius : ARENA_W + radius,
						radius + this.#random() * (ARENA_H - radius * 2),
						-side * 150,
						(this.#random() - 0.5) * 280,
						radius,
						'decoy',
					);
				}
			}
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
				'crew',
			);
		}
	}

	#addBall(
		x: number,
		y: number,
		vx: number,
		vy: number,
		radius: number,
		role: 'boss' | 'decoy' | 'crew',
	) {
		this.balls.push({
			id: this.#next_id++,
			x,
			y,
			prev_x: x,
			prev_y: y,
			vx,
			vy,
			radius,
			boss: role === 'boss',
			decoy: role === 'decoy',
			born: this.tick,
		});
	}

	/** Add one square to the top of the pile. `dealt`: with its wave, not as a penalty. */
	#trap(dealt = false) {
		const { size, kinds, odds, twist } = this.settings;
		if (twist === 'big' && dealt) {
			const boxy = this.#createSquare('plain', BIG_SIZE);
			boxy.splits = BIG_SPLITS;
			boxy.face = 0;
			this.#add(boxy);
			return;
		}
		const roll = this.#random();
		const square = this.#createSquare(kinds[Math.floor(roll / odds)] ?? 'plain', size);
		if (twist === 'conga') this.#joinLine(square);
		else if (twist === 'gravity') square.vy = 0;
		else if (twist === 'whirl') this.#joinWhirl(square);
		this.#add(square);
	}

	/**
	 * Everyone in the line bounces along the same path, each one a step behind
	 * the last. A straggler joins at the tail, on top.
	 */
	#joinLine(s: Square) {
		const { x, y, vx, vy, born } = this.#line;
		const step = (s.size * CONGA_GAP) / this.settings.speed;
		const seconds = (this.tick - born) / TICKS_PER_SECOND - step * this.#line.joined++;
		const across = fold(x + vx * seconds, ARENA_W - s.size);
		const down = fold(y + vy * seconds, ARENA_H - s.size);
		s.x = s.prev_x = s.size / 2 + across.at;
		s.y = s.prev_y = s.size / 2 + down.at;
		s.vx = vx * across.way;
		s.vy = vy * down.way;
	}

	#joinWhirl(s: Square) {
		const reach = (ARENA_W - s.size) / 2;
		let dx = 0;
		let dy = 0;
		let far = 0;
		// Anywhere in the ring but its very middle.
		while (far < 0.05 || far > 1) {
			dx = this.#random() * 2 - 1;
			dy = this.#random() * 2 - 1;
			far = dx * dx + dy * dy;
		}
		s.x = s.prev_x = ARENA_W / 2 + dx * reach;
		s.y = s.prev_y = ARENA_H / 2 + (dy * reach * ARENA_H) / ARENA_W;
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
			face: Math.floor(this.#random() * 4294967296),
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
			splits: kind === 'grin' ? 1 : 0,
			hop: 450 + this.#random() * 750,
			bumped: -1000,
			bumped_sideways: false,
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
