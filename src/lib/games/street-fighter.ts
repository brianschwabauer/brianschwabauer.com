/**
 * Calamity Street Fighter (streetfighter.swf, Flash CS4 / ActionScript 3,
 * 720×480 at 30 fps).
 *
 * What the original did, read out of its ActionScript:
 * - A title menu (Play, Instructions, Options, Credits), each a page with a
 *   Menu button back. Buttons go grey on hover.
 * - Play opens Select Your Fighter. Only Main Character starts the game; the
 *   others light up on hover and do nothing.
 * - In the game, each right/left KEY_DOWN moves the lego hero 10 px and
 *   advances his walk cycle one frame (left is the same cycle mirrored);
 *   letting go stands him still. Up grew him by 0.1 and lifted him 3 px; down
 *   shrank him by 0.1. There is no way back to the menu and nothing to fight:
 *   the instructions describe a game that was never built.
 *
 * Differences: up jumps instead of growing him (the growing was a bug), and
 * down does nothing in the game; the keyboard repeat is emulated (one step on
 * press, then one a frame after 8 frames); the menus also answer the arrow
 * keys and Enter. The background music, a five-minute track, is left out.
 */
import { loadImage, type Game, type Input, type StagePointer } from './engine.ts';

const W = 720;
const H = 480;
const BASE = '/games/street-fighter';

type Screen = 'menu' | 'select' | 'game' | 'instructions' | 'options' | 'credits';
type Overlay = Exclude<Screen, 'game'>;

/** Where each sprite sits in sprites.avif (2× pixels) and on the stage (1×). */
type Sprite = { sy: number; w: number; h: number; x: number; y: number };
const SPRITE_Y: Record<string, number> = {
	'play:up': 0,
	'play:over': 71,
	'instructions:up': 142,
	'instructions:over': 202,
	'options:up': 262,
	'options:over': 322,
	'credits:up': 382,
	'credits:over': 442,
	'maincharacter:up': 502,
	'maincharacter:over': 940,
	'armycommander:up': 1378,
	'armycommander:over': 1808,
	'armysoldier:up': 2238,
	'armysoldier:over': 2655,
	'kevin:up': 3072,
	'kevin:over': 3531,
	'brian:up': 3990,
	'brian:over': 4449,
	'menu:up': 4908,
	'menu:over': 4978,
};
const BUTTON_BOX: Record<string, [x: number, y: number, w: number, h: number]> = {
	play: [22, 367.5, 167, 69],
	instructions: [138.5, 373, 437, 58],
	options: [391.5, 373, 266, 58],
	credits: [561.5, 373, 259, 58],
	maincharacter: [0.5, 147.5, 299, 436],
	armycommander: [166.5, 151.5, 273, 428],
	armysoldier: [311.5, 162, 346, 415],
	kevin: [488, 140.5, 168, 457],
	brian: [616, 140.5, 168, 457],
	menu: [388, 443.5, 190, 68],
};

function sprite(name: string, state: 'up' | 'over'): Sprite {
	const [x, y, w, h] = BUTTON_BOX[name];
	return { sy: SPRITE_Y[`${name}:${state}`], w, h, x, y };
}

type Button = { name: string; go?: Screen; below?: boolean };
const BUTTONS: Record<Overlay, Button[]> = {
	menu: [
		{ name: 'play', go: 'select' },
		{ name: 'instructions', go: 'instructions' },
		{ name: 'options', go: 'options' },
		{ name: 'credits', go: 'credits' },
	],
	// The two silhouettes sit under the page's text (their "?" is drawn over
	// them); the three fighters and Menu sit above it.
	select: [
		{ name: 'maincharacter', go: 'game' },
		{ name: 'armycommander' },
		{ name: 'armysoldier' },
		{ name: 'kevin', below: true },
		{ name: 'brian', below: true },
		{ name: 'menu', go: 'menu' },
	],
	instructions: [{ name: 'menu', go: 'menu' }],
	options: [{ name: 'menu', go: 'menu' }],
	credits: [{ name: 'menu', go: 'menu' }],
};

/**
 * The hero, in maincharacter_mc's own space. Standing is a 322×1080 photo at
 * 0.06895; walking is an 8-frame video (800×1200 at 0.06754, offset −12.4,
 * −4.8), cropped in the atlas to the box the frames share.
 */
const STAND = {
	sy: 9672,
	sw: 161,
	sh: 540,
	x: 0,
	y: 0,
	w: 322 * 0.06895,
	h: 1080 * 0.06895,
};
const WALK_K = 0.0675354;
const WALK = {
	sy: 5048,
	pitch: 578,
	sw: 292,
	sh: 576,
	x: -12.4 + 57 * WALK_K,
	y: -4.8 + 48 * WALK_K,
	w: 583 * WALK_K,
	h: 1152 * WALK_K,
};
/** Frame 8 of the walk clip jumps straight back to frame 1, so 7 frames show. */
const WALK_FRAMES = 7;
const MIRROR_X = 22.2;
const START = { x: 62.95, y: 310.65 };
const STEP = 10;
const REPEAT_DELAY = 8;
/** Jump launch speed and gravity, in px per frame at 30 fps: 80 px up, two
 * thirds of a second in the air. */
const JUMP_SPEED = 16;
const GRAVITY = 1.6;

export default function createGame(): Game {
	let city: HTMLImageElement | null = null;
	let atlas: HTMLImageElement | null = null;
	const overlays: Partial<Record<Overlay, HTMLImageElement>> = {};

	let screen: Screen = 'menu';
	let hover: string | null = null;
	let pressed_on: string | null = null;
	/** Menu item picked with the keyboard, if any. */
	let key_focus = -1;
	let hero_x = START.x;
	let hero_y = START.y;
	let airborne = false;
	let hero_vy = 0;
	let hero_mode: 'stand' | 'right' | 'left' = 'stand';
	let walk_frame = 0;

	function go(next: Screen) {
		screen = next;
		hover = null;
		pressed_on = null;
		key_focus = -1;
	}

	function buttonAt(x: number, y: number): Button | null {
		if (screen === 'game') return null;
		const list = BUTTONS[screen];
		// Topmost first: buttons above the page text, in reverse paint order.
		for (const b of [...list]
			.reverse()
			.sort((a, c) => Number(!!a.below) - Number(!!c.below))) {
			const [bx, by, bw, bh] = BUTTON_BOX[b.name];
			if (x >= bx && x <= bx + bw / 2 && y >= by && y <= by + bh / 2) return b;
		}
		return null;
	}

	function reset() {
		go('menu');
		hero_x = START.x;
		hero_y = START.y;
		hero_vy = 0;
		airborne = false;
		hero_mode = 'stand';
		walk_frame = 0;
	}

	function stepMenu(input: Input) {
		if (screen === 'game') return;
		const list = BUTTONS[screen];
		const forward =
			input.repeat('right', REPEAT_DELAY, 4) || input.repeat('down', REPEAT_DELAY, 4);
		const back =
			input.repeat('left', REPEAT_DELAY, 4) || input.repeat('up', REPEAT_DELAY, 4);
		if (forward) key_focus = (key_focus + 1) % list.length;
		if (back) key_focus = key_focus <= 0 ? list.length - 1 : key_focus - 1;
		if (input.pressed('confirm') && key_focus >= 0) {
			const target = list[key_focus].go;
			if (target) go(target);
		}
	}

	function walk(direction: 'right' | 'left') {
		// Coming out of the stand pose builds a fresh walk clip on frame 1;
		// switching direction keeps the clip and just mirrors it.
		if (hero_mode === 'stand') walk_frame = 0;
		else walk_frame = (walk_frame + 1) % WALK_FRAMES;
		hero_mode = direction;
		hero_x += direction === 'right' ? STEP : -STEP;
	}

	function step(input: Input) {
		if (screen !== 'game') return stepMenu(input);
		if (input.repeat('right', REPEAT_DELAY, 1)) walk('right');
		if (input.repeat('left', REPEAT_DELAY, 1)) walk('left');
		if (input.released('right') || input.released('left')) hero_mode = 'stand';
		if (!airborne && input.pressed('up')) {
			airborne = true;
			hero_vy = -JUMP_SPEED;
		}
		if (airborne) {
			hero_y += hero_vy;
			hero_vy += GRAVITY;
			if (hero_y >= START.y) {
				hero_y = START.y;
				hero_vy = 0;
				airborne = false;
			}
		}
	}

	function drawSprite(ctx: CanvasRenderingContext2D, s: Sprite) {
		if (!atlas) return;
		ctx.drawImage(atlas, 0, s.sy, s.w, s.h, s.x, s.y, s.w / 2, s.h / 2);
	}

	function drawButton(ctx: CanvasRenderingContext2D, b: Button, index: number) {
		const lit = hover === b.name || key_focus === index;
		drawSprite(ctx, sprite(b.name, lit ? 'over' : 'up'));
	}

	function drawHero(ctx: CanvasRenderingContext2D) {
		if (!atlas) return;
		ctx.save();
		ctx.translate(hero_x, hero_y);
		if (hero_mode === 'stand') {
			ctx.drawImage(
				atlas,
				0,
				STAND.sy,
				STAND.sw,
				STAND.sh,
				STAND.x,
				STAND.y,
				STAND.w,
				STAND.h,
			);
		} else {
			if (hero_mode === 'left') {
				ctx.translate(MIRROR_X, 0);
				ctx.scale(-1, 1);
			}
			const sy = WALK.sy + walk_frame * WALK.pitch;
			ctx.drawImage(atlas, 0, sy, WALK.sw, WALK.sh, WALK.x, WALK.y, WALK.w, WALK.h);
		}
		ctx.restore();
	}

	function draw(ctx: CanvasRenderingContext2D) {
		ctx.fillStyle = '#000';
		ctx.fillRect(0, 0, W, H);
		// The visible slice of the 5984 px city panorama; the original stretches
		// it a little (0.83 across, 0.69 down) and so does this.
		if (city) ctx.drawImage(city, 0, 0, W, H);
		if (screen === 'game') return drawHero(ctx);

		const list = BUTTONS[screen];
		list.forEach((b, i) => b.below && drawButton(ctx, b, i));
		const overlay = overlays[screen];
		if (overlay) ctx.drawImage(overlay, 0, 0, W, H);
		list.forEach((b, i) => !b.below && drawButton(ctx, b, i));
	}

	function pointer(event: StagePointer) {
		if (event.type === 'leave') {
			hover = null;
			pressed_on = null;
			return;
		}
		const b = buttonAt(event.x, event.y);
		hover = b?.name ?? null;
		if (event.type === 'move') return;
		key_focus = -1;
		if (event.type === 'down') pressed_on = b?.name ?? null;
		// Flash's CLICK: released over the same button it was pressed on.
		if (event.type === 'up') {
			if (b && b.name === pressed_on && b.go) go(b.go);
			pressed_on = null;
		}
	}

	return {
		width: W,
		height: H,
		fps: 30,
		async load() {
			const names: Overlay[] = ['menu', 'select', 'instructions', 'options', 'credits'];
			const [c, a, ...rest] = await Promise.all([
				loadImage(`${BASE}/city.avif`),
				loadImage(`${BASE}/sprites.avif`),
				...names.map((n) => loadImage(`${BASE}/${n}.avif`)),
			]);
			city = c;
			atlas = a;
			names.forEach((n, i) => (overlays[n] = rest[i]));
		},
		reset,
		step,
		draw,
		pointer,
		cursor: () =>
			hover && BUTTONS[screen as Overlay]?.find((b) => b.name === hover)
				? 'pointer'
				: 'default',
		destroy() {
			city = null;
			atlas = null;
		},
	};
}
