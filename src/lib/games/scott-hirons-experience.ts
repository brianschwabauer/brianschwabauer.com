/**
 * The Scott Hirons Experience (2010), ported from the original ActionScript.
 * Scott Hirons on the moon, throwing tennis balls at astronauts: a one-minute
 * run to the finish, or waves that keep coming until he drops.
 */
import { AlphaVideo } from './alpha-video.ts';
import { GameAudio } from './audio.ts';
import type { Game, Input, StagePointer } from './engine.ts';
import { Buttons, loadMovie, overlaps, type Clip, type Movie } from './swf.ts';

const BASE = '/games/scott-hirons-experience';
const WIDTH = 720;
const HEIGHT = 480;
const FPS = 30;
const GRAVITY = 1;
const SCROLL = 15;
const TIME = 60;

/** The main timeline's frames. */
const FRAME = {
	intro: 2,
	menu: 3,
	modes: 4,
	game: 5,
	over: 6,
	complete: 7,
	instructions: 8,
	options: 9,
};

/** Flash's Timer, counted in frames so it pauses with the game. */
class Timer {
	#frames: number;
	#left = 0;
	constructor(seconds: number) {
		this.#frames = Math.round(seconds * FPS);
	}
	/** Does nothing while it is already running. */
	start() {
		if (!this.#left) this.#left = this.#frames;
	}
	/** Counts a frame. True on the one it runs out. */
	step() {
		return this.#left > 0 && --this.#left === 0;
	}
}

type Spread = number | [from: number, to: number];
/** One enemy a frame arrives while the count is between `from` and `to`. */
type Wave = {
	/** Opens this stage, once the pause after the last one is over. */
	opens?: number;
	stage: number;
	/** Hits needed first. */
	hits?: number;
	from?: number;
	to: number;
	x: Spread;
	y: Spread;
};
const ANYWHERE: Spread = [0, 750];
const WAVES: Wave[] = [
	{ stage: 1, to: 3, x: 730, y: 300 },
	{ opens: 2, stage: 1, hits: 3, to: 5, x: 730, y: 300 },
	{ stage: 2, from: 5, to: 7, x: 0, y: 250 },
	{ stage: 2, hits: 7, to: 8, x: 360, y: -10 },
	{ opens: 3, stage: 2, hits: 8, to: 10, x: 730, y: 100 },
	{ stage: 3, from: 10, to: 11, x: 0, y: 250 },
	{ stage: 3, hits: 11, to: 14, x: 360, y: -10 },
	{ stage: 3, from: 14, to: 16, x: 0, y: -10 },
	{ opens: 4, stage: 3, hits: 16, to: 18, x: -5, y: 100 },
	{ stage: 4, from: 18, to: 20, x: 0, y: 250 },
	{ stage: 4, hits: 20, to: 22, x: 50, y: -10 },
	{ stage: 4, from: 22, to: 24, x: 680, y: -10 },
	{ stage: 4, from: 24, to: 25, x: 0, y: 250 },
	{ stage: 4, from: 25, to: 26, x: 730, y: 250 },
	{ stage: 4, hits: 26, to: 27, x: 50, y: -10 },
	{ stage: 4, from: 27, to: 30, x: 680, y: -10 },
	{ opens: 5, stage: 4, hits: 29, to: 33, x: -5, y: 250 },
	{ stage: 5, from: 33, to: 35, x: 730, y: 250 },
	{ stage: 5, hits: 33, to: 38, x: 360, y: -10 },
	{ stage: 5, from: 38, to: 41, x: 800, y: -150 },
	{ stage: 5, from: 41, to: 43, x: 360, y: 400 },
	{ stage: 5, from: 43, to: 45, x: 730, y: 250 },
	{ stage: 5, hits: 44, to: 47, x: 740, y: 250 },
	{ stage: 5, from: 47, to: 50, x: ANYWHERE, y: -100 },
	{ opens: 6, stage: 5, hits: 49, to: 52, x: ANYWHERE, y: -10 },
	{ stage: 6, from: 52, to: 54, x: ANYWHERE, y: 250 },
	{ stage: 6, hits: 54, to: 57, x: ANYWHERE, y: -10 },
	{ stage: 6, from: 57, to: 61, x: ANYWHERE, y: -150 },
	{ stage: 6, from: 61, to: 64, x: ANYWHERE, y: 400 },
	{ stage: 6, from: 64, to: 66, x: ANYWHERE, y: 250 },
	{ stage: 6, hits: 66, to: 68, x: ANYWHERE, y: 250 },
	{ stage: 6, from: 68, to: 73, x: ANYWHERE, y: -100 },
	{ opens: 7, stage: 6, hits: 71, to: 74, x: 360, y: -10 },
	{ stage: 7, from: 74, to: 76, x: [500, 720], y: 100 },
	{ stage: 7, hits: 76, to: 79, x: [0, 220], y: 100 },
	{ stage: 7, from: 79, to: 83, x: ANYWHERE, y: -100 },
	{ stage: 7, from: 83, to: 90, x: ANYWHERE, y: 325 },
	{ stage: 7, from: 90, to: 95, x: [300, 500], y: 250 },
	{ stage: 7, hits: 95, to: 100, x: ANYWHERE, y: -100 },
	{ stage: 7, from: 100, to: 105, x: [500, 650], y: 325 },
	{ stage: 7, from: 105, to: 110, x: [0, 150], y: 325 },
	{ stage: 7, hits: 110, to: 113, x: ANYWHERE, y: -100 },
	{ stage: 7, from: 113, to: 116, x: 75, y: 325 },
	{ stage: 7, from: 116, to: 121, x: 680, y: 325 },
	{ opens: 8, stage: 7, hits: 120, to: 123, x: 360, y: -10 },
	{ stage: 8, from: 123, to: 127, x: [500, 720], y: [0, 350] },
	{ stage: 8, hits: 127, to: 131, x: [0, 220], y: [0, 350] },
	{ stage: 8, from: 131, to: 135, x: ANYWHERE, y: -100 },
	{ stage: 8, from: 135, to: 140, x: ANYWHERE, y: 325 },
	{ stage: 8, from: 140, to: 145, x: [300, 500], y: [0, 350] },
	{ stage: 8, hits: 145, to: 150, x: ANYWHERE, y: -100 },
	{ stage: 8, from: 150, to: 155, x: [500, 650], y: 325 },
	{ stage: 8, from: 155, to: 160, x: [0, 150], y: [0, 350] },
	{ stage: 8, hits: 160, to: 165, x: ANYWHERE, y: -100 },
	{ stage: 8, from: 165, to: 170, x: 680, y: 325 },
	{ stage: 8, from: 170, to: 175, x: 20, y: 325 },
];
const LAST_HIT = 175;
/** Hits that start the pause before the next stage, and that end it. */
const PAUSE_AT = [3, 7, 15, 29, 49, 72, 120];
const CLOSE_AT = [5, 10, 18, 31, 52, 74, 123];
/** Hits that put the red cross out, and where. */
const POWER_UPS: Record<number, number> = { 49: 2, 72: 3, 74: 4, 83: 5, 103: 5, 115: 6 };

/**
 * The run's arrivals: while the ground is scrolled to between `near` and `far`,
 * enemies come until `to` have.
 */
const RUN: {
	near: number;
	far: number;
	from?: number;
	to: number;
	at: [number, number] | null;
}[] = [
	{ near: 0, far: 0, to: 3, at: null },
	{ near: -400, far: -450, to: 7, at: [730, 300] },
	{ near: -900, far: -1000, to: 12, at: [-10, 300] },
	{ near: -1350, far: -1600, to: 14, at: [-10, 300] },
	{ near: -1350, far: -1600, from: 14, to: 16, at: [750, 300] },
	{ near: -1700, far: -1900, to: 19, at: [750, 300] },
	{ near: -1700, far: -1900, from: 18, to: 22, at: [-10, 300] },
	{ near: -1700, far: -1900, from: 21, to: 24, at: [360, -10] },
	{ near: -1900, far: -2200, to: 27, at: [750, 300] },
	{ near: -1900, far: -2200, from: 26, to: 33, at: [-10, 300] },
	{ near: -1900, far: -2200, from: 32, to: 37, at: [200, -10] },
	{ near: -1900, far: -2200, from: 36, to: 40, at: [600, -10] },
];
/** Hits that clear a screen, and bring up the "Continue" arrow. */
const CONTINUE_AT = [3, 7, 12, 16];

function pick(spread: Spread) {
	if (typeof spread === 'number') return spread;
	return Math.round(Math.random() * (spread[1] - spread[0])) + spread[0];
}

type Stats = {
	shots: number;
	accuracy: number;
	damage: number;
	enemy_damage: number;
	time_left: number;
	score: number;
};

/** One go at either mode, on the main timeline's game frame. */
class Round {
	#movie: Movie;
	#root: Clip;
	#survival: boolean;
	#hero: Clip;
	#level: Clip;
	#enemies: Clip[] = [];
	#balls: { clip: Clip; way: 1 | -1 }[] = [];

	#vy = 0;
	/** One falling speed for every astronaut, as in the original. */
	#enemy_vy = 0;
	#jumped = false;
	#jump = new Timer(1.25);
	#can_jump = true;
	#scroll = new Timer(1);
	#scrolling: -1 | 0 | 1 = 0;
	#clock = TIME * FPS;
	#reload = 0;
	#loaded = true;
	#boost = false;
	#boost_level = 0;

	#count = 0;
	#hits = 0;
	#score = 0;
	#shots = 0;
	#damage = 0;
	#enemy_damage = 0;
	#spawn: [number, number] = [730, 350];
	#stage = 1;
	#pause = new Timer(3);
	#next_stage = false;
	#warned = 0;
	#warning = new Timer(1);
	outcome: 'over' | 'complete' | null = null;

	constructor(movie: Movie, root: Clip, survival: boolean) {
		this.#movie = movie;
		this.#root = root;
		this.#survival = survival;
		this.#hero = root.get('hero');
		this.#level = root.get('level_mc');
		if (survival) root.get('enemyHealth').gotoAndStop(3);
		else {
			root.get('buildings_mc').gotoAndStop(2);
			this.#level.get('buildingsfloor_mc').gotoAndStop(2);
		}
		this.#write();
	}

	#write() {
		this.#root.get('txtScore').text = `Score: ${this.#score}`;
		this.#root.get('txtShot').text = `Shots: ${this.#shots}`;
		if (!this.#survival) this.#root.get('txtTimeLeft').text = ` ${this.#seconds}`;
	}
	get #seconds() {
		return Math.ceil(this.#clock / FPS);
	}
	get #health() {
		return this.#root.get('healthbarpic').get('healthBar');
	}

	get stats(): Stats {
		const accuracy = this.#shots ? Math.trunc((this.#hits / this.#shots) * 100) : 0;
		return {
			shots: this.#shots,
			accuracy,
			damage: this.#damage,
			enemy_damage: this.#enemy_damage,
			time_left: this.#seconds,
			score: Math.trunc(
				this.#score +
					this.#seconds * 50 +
					this.#enemy_damage / 4 +
					accuracy * 10 -
					this.#shots * 10,
			),
		};
	}

	step(input: Input) {
		this.#stepHero(input);
		this.#stepBalls();
		if (this.#survival) this.#stepWaves();
		else this.#stepRun();
		for (const enemy of this.#enemies.slice()) this.#stepEnemy(enemy);
		this.#write();
		if (this.#health.scaleX <= 0.001 || this.#hero.y >= 500) this.outcome = 'over';
	}

	#stepHero(input: Input) {
		const hero = this.#hero;
		const left = input.isDown('left');
		const right = input.isDown('right');
		if (input.pressed('left') || (left && !right)) hero.gotoAndStop(2);
		if (input.pressed('right') || (right && !left)) hero.gotoAndStop(1);

		// Holding the key kept throwing, at the speed the arm came back.
		if (this.#loaded && input.repeat('fire', 14, 1)) this.#throw();
		if (input.released('fire')) hero.get('hero_stand').gotoAndStop(1);
		if (this.#reload < 10) this.#reload++;
		else {
			this.#loaded = true;
			this.#reload = 0;
		}

		const speed = this.#boost && input.isDown('boost') ? 12 : 5;
		if (!this.#scrolling) {
			const [low, high] = this.#survival ? [30, 690] : [0, Infinity];
			if (left && hero.x >= low) hero.x -= speed;
			if (right && hero.x <= high) hero.x += speed;
			if (!this.#survival) {
				if (hero.x >= 650) this.#scrolling = -1;
				else if (hero.x <= 10 && this.#level.x < 0) this.#scrolling = 1;
			}
		}
		if (this.#scrolling) {
			this.#level.x += SCROLL * this.#scrolling;
			hero.x += SCROLL * this.#scrolling;
			this.#scroll.start();
			if (this.#scrolling < 0) this.#warning.start();
			if (this.#scroll.step()) this.#scrolling = 0;
		}

		if (input.isDown('up') && !this.#jumped && this.#can_jump) {
			hero.y -= 50;
			this.#vy = -15;
			this.#jumped = true;
			this.#can_jump = false;
			this.#jump.start();
		}
		if (this.#jump.step()) this.#can_jump = true;
		this.#vy += GRAVITY;
		this.#root.get('bg_mc').x -= 0.1;
		if (!this.#level.hits(hero.x, hero.y)) hero.y += this.#vy;
		this.#vy = Math.min(this.#vy, 10);
		for (let i = 0; i < 10 && this.#level.hits(hero.x, hero.y); i++) {
			hero.y--;
			this.#vy = 0;
			this.#jumped = false;
		}
		if (this.#level.get('endlevel1').hits(hero.x, hero.y)) this.outcome = 'complete';

		const cross = this.#root.get('healthPowerUp');
		if (
			cross.currentFrame > 1 &&
			this.#health.scaleX <= 0.9 &&
			overlaps(cross.bounds(), hero.bounds())
		) {
			cross.gotoAndStop(1);
			this.#health.scaleX += 0.2;
		}

		if (!this.#survival && --this.#clock <= 0) this.outcome = 'over';
	}

	#throw() {
		const hero = this.#hero;
		this.#loaded = false;
		this.#shots++;
		const way = hero.currentFrame === 1 ? 1 : -1;
		const clip = this.#movie.create(way === 1 ? 'Bullet' : 'LeftBullet');
		const x = hero.x + hero.width / 2 - clip.width / 2 - (way === 1 ? 0 : 50);
		clip.place(x, hero.y - hero.height + 25);
		this.#root.add(clip);
		this.#balls.push({ clip, way });
		hero.get('hero_stand').gotoAndStop(2);
	}

	#stepBalls() {
		this.#balls = this.#balls.filter(({ clip, way }) => {
			clip.x += 10 * way;
			if (clip.x >= 0 && clip.x <= 730) return true;
			clip.remove();
			return false;
		});
	}

	#arrive(x: number, y: number) {
		const enemy = this.#movie.create('Enemy').place(x, y);
		this.#root.add(enemy);
		this.#enemies.push(enemy);
		this.#count++;
	}
	#removeEnemy(enemy: Clip) {
		enemy.remove();
		this.#enemies = this.#enemies.filter((e) => e !== enemy);
	}

	#stepEnemy(enemy: Clip) {
		const hero = this.#hero;
		const away = hero.x - enemy.x;
		if (Math.abs(away) >= 40) {
			enemy.x += 3.5 * Math.sign(away);
			enemy.get('enemymoveleft').gotoAndStop(away > 0 ? 2 : 1);
		} else if (Math.abs(hero.y - enemy.y) <= 40) {
			this.#health.scaleX -= 0.004;
			this.#score--;
			this.#damage++;
		}
		this.#enemy_vy += GRAVITY;
		if (!this.#level.hits(enemy.x, enemy.y)) enemy.y += this.#enemy_vy;
		this.#enemy_vy = Math.min(this.#enemy_vy, 10);
		enemy.x += SCROLL * this.#scrolling;
		for (let i = 0; i < 10 && this.#level.hits(enemy.x, enemy.y); i++) {
			enemy.y--;
			this.#enemy_vy = 0;
		}

		const box = enemy.bounds();
		const i = this.#balls.findIndex(({ clip }) => overlaps(box, clip.bounds()));
		if (i === -1 && enemy.y <= HEIGHT) return;
		this.#removeEnemy(enemy);
		// One that falls off the moon is as good as hit, or a wave could never end.
		if (i !== -1) this.#balls.splice(i, 1)[0].clip.remove();
		this.#hits++;
		this.#score += 500;
		this.#enemy_damage += 3;
		if ([2, 5, 8, 12].includes(++this.#boost_level)) this.#boost = true;
		if (this.#survival) return;
		const bar = this.#root.get('enemyHealth').get('enemyHealthBar');
		bar.scaleX = Math.max(0, bar.scaleX - 0.025);
		if (bar.scaleX <= 0.001) this.outcome = 'complete';
	}

	#stepRun() {
		const x = this.#level.x;
		let arriving = false;
		for (const { near, far, from = 0, to, at } of RUN) {
			if (x > near || x < far || this.#count < from || this.#count >= to) continue;
			arriving = true;
			if (at) this.#spawn = at;
		}
		const warning = this.#root.get('continuewarning_mc');
		const cleared = CONTINUE_AT.indexOf(this.#hits);
		if (cleared >= this.#warned) {
			this.#warned = cleared + 1;
			warning.gotoAndStop(2);
		}
		if (this.#warning.step()) warning.gotoAndStop(1);
		if (arriving) this.#arrive(...this.#spawn);
	}

	#stepWaves() {
		let next: Wave | null = null;
		for (const wave of WAVES) {
			if (this.#count < (wave.from ?? 0) || this.#count >= wave.to) continue;
			if (this.#hits < (wave.hits ?? 0) || this.#stage < wave.stage) continue;
			if (wave.opens) {
				if (!this.#next_stage) continue;
				const title = this.#root.get('lvlnumber.lvl');
				title.get('lvlholder').gotoAndStop(`stage${wave.opens}`);
				title.play();
				this.#stage = wave.opens;
			}
			next = wave;
		}
		if (this.#count === 1)
			this.#root.get('lvlnumber.lvl.lvlholder').gotoAndStop('stage1');
		if (PAUSE_AT.includes(this.#hits)) this.#pause.start();
		if (this.#pause.step()) this.#next_stage = true;
		if (CLOSE_AT.includes(this.#hits)) this.#next_stage = false;
		if (next) {
			this.#arrive(pick(next.x), pick(next.y));
			return;
		}
		const cross = POWER_UPS[this.#hits];
		if (cross && this.#powered !== this.#hits) {
			this.#powered = this.#hits;
			this.#root.get('healthPowerUp').gotoAndStop(cross);
		}
		// The original ran out of waves here and left him standing.
		if (this.#hits >= LAST_HIT) this.outcome = 'complete';
	}
	#powered = 0;

	end() {
		for (const enemy of this.#enemies) enemy.remove();
		for (const { clip } of this.#balls) clip.remove();
	}
}

class ScottHironsExperience implements Game {
	readonly width = WIDTH;
	readonly height = HEIGHT;
	readonly fps = FPS;

	#movie: Movie | null = null;
	#root: Clip | null = null;
	#intro: AlphaVideo | null = null;
	#intro_steps = 0;
	#started = false;
	#audio = new GameAudio(BASE);
	#buttons = new Buttons();
	#round: Round | null = null;

	get muted() {
		return this.#audio.muted;
	}
	set muted(muted: boolean) {
		this.#audio.muted = muted;
	}

	async load() {
		const movie = (this.#movie = await loadMovie(BASE));
		const stop = (clip: Clip) => clip.stop();
		// The clips whose first frame is a stop(), then the ones that end on one.
		for (const id of [55, 69, 71, 75, 77, 79, 88, 108, 114, 117, 154, 8])
			movie.scripts.set(id, { 1: stop });
		movie.scripts.set(37, { 90: stop });
		movie.scripts.set(109, { 90: stop });
		movie.scripts.set(27, { 37: stop });
		this.#root = movie.createRoot();
		const av1 =
			document.createElement('video').canPlayType('video/mp4; codecs="av01.0.05M.08"') ===
			'probably';
		this.#intro = new AlphaVideo(`${BASE}/intro-${av1 ? 'av1' : 'h264'}.mp4`);
		await this.#intro.ready();
		// The intro opens on black, so the menu stands in behind the Play button.
		this.#root.gotoAndStop(FRAME.menu);
		this.#root.get('menuTransition').gotoAndStop(90);
	}

	reset() {
		this.#started = true;
		this.#show(FRAME.intro);
		this.#intro?.play(0);
		this.#intro_steps = 0;
		this.#audio.song('menu', { restart: true });
	}

	#show(frame: number) {
		this.#round?.end();
		this.#round = null;
		this.#buttons.reset();
		this.#intro?.pause();
		this.#root?.gotoAndStop(frame);
	}

	#play(survival: boolean) {
		if (!this.#movie || !this.#root) return;
		this.#show(FRAME.game);
		this.#round = new Round(this.#movie, this.#root, survival);
	}

	#finish(round: Round) {
		const { stats, outcome } = round;
		this.#show(outcome === 'complete' ? FRAME.complete : FRAME.over);
		const root = this.#root;
		if (!root) return;
		root.get('txtShots').text = ` ${stats.shots}`;
		root.get('txtAccuracy').text = `${stats.accuracy}%`;
		root.get('txtenemyDamage').text = ` ${stats.enemy_damage}`;
		root.get('txtDamage').text = ` ${stats.damage}`;
		root.get('txtTimeLeft').text = ` ${stats.time_left}`;
		root.get('txtScore').text = ` ${stats.score}`;
	}

	step(input: Input) {
		const root = this.#root;
		if (!root) return;
		if (root.currentFrame === FRAME.intro) {
			const skipped = input.pressed('confirm') || input.pressed('fire');
			if (this.#intro?.ended || skipped || ++this.#intro_steps > 4 * FPS)
				this.#show(FRAME.menu);
			return;
		}
		root.advance();
		if (!this.#round) return;
		this.#round.step(input);
		if (this.#round.outcome) this.#finish(this.#round);
	}

	draw(ctx: CanvasRenderingContext2D) {
		ctx.fillStyle = '#000';
		ctx.fillRect(0, 0, WIDTH, HEIGHT);
		if (this.#root?.currentFrame === FRAME.intro)
			this.#intro?.draw(ctx, 0, 0, WIDTH, HEIGHT);
		else this.#root?.draw(ctx);
	}

	pointer(event: StagePointer) {
		const root = this.#root;
		if (!root) return;
		if (root.currentFrame === FRAME.intro) {
			if (event.type === 'up') this.#show(FRAME.menu);
			return;
		}
		switch (this.#buttons.handle(root, event)?.name) {
			case 'play_btn':
				return this.#show(FRAME.modes);
			case 'instructions_btn':
				return this.#show(FRAME.instructions);
			case 'options_btn':
				return this.#show(FRAME.options);
			case 'normalmode_btn':
				return this.#play(false);
			case 'survivalmode_btn':
				return this.#play(true);
			case 'menu_btn':
			case 'menu2_btn':
				return this.#show(FRAME.menu);
			case 'bgmusicon_btn':
				return this.#audio.song('game');
			case 'bgmusicoff_btn':
				return this.#audio.song(null);
		}
	}

	cursor() {
		return this.#buttons.over ? 'pointer' : 'default';
	}

	setRunning(running: boolean) {
		if (running && !this.#started) this.reset();
		this.#audio.setRunning(running);
		this.#intro?.hold(!running);
	}

	destroy() {
		this.#audio.destroy();
		this.#intro?.destroy();
		this.#movie?.destroy();
		this.#movie = null;
	}
}

export default () => new ScottHironsExperience();
