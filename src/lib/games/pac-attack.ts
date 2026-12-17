/**
 * Pac-Attack (pacattackgame.swf, Flash 8 / ActionScript 2, 550×400 at 12 fps).
 *
 * What the original did, read out of its ActionScript:
 * - Every 500 ms a copy of the Brian-face appears at a random spot (x 0–700,
 *   y 0–300), so some arrive from off the right edge. After 200 faces the
 *   spawning stops and the first 50 copies are removed.
 * - Each face jitters every frame: `_x += random(15)`, `_y += random(15)`,
 *   `_x -= random(15)`, `_y -= random(15)`. Touching pacman removes it.
 * - Pacman moves 8 px a frame with the arrow keys (left/right and up/down are
 *   each either-or), rotating to face the way it's going; four invisible
 *   lines at the stage edges shove it back 8 px when it touches them.
 * - There is no visible score, timer or ending. (An earlier build had a score
 *   box and a 60-second timer; this, the later file, dropped both.)
 */
import { loadImage, type Game, type Input } from './engine.ts';

const W = 550;
const H = 400;

/** Pacman's mouth-open shape and the circle that fills the mouth on alternate frames. */
const MOUTH_OPEN = new Path2D(
	'M6.15 6.15 Q12.35 0.0 21.05 0.0 29.75 0.0 35.9 6.15 39.75 10.0 41.2 14.8 L18.85 21.6 40.85 28.4 Q39.3 32.5 35.9 35.9 29.75 42.1 21.05 42.1 12.35 42.1 6.15 35.9 0.0 29.75 0.0 21.05 0.0 12.35 6.15 6.15',
);
const MOUTH_FILL = new Path2D(
	'M9.65 36.0 Q4.1 30.45 4.1 22.6 4.1 14.75 9.65 9.15 15.25 3.6 23.1 3.6 30.95 3.6 36.5 9.15 42.1 14.75 42.1 22.6 42.1 30.45 36.5 36.0 30.95 41.6 23.1 41.6 15.25 41.6 9.65 36.0',
);
/** Where the pacman art sits relative to pacman_mc's origin. */
const PAC_OFFSET_X = -20.6;
const PAC_OFFSET_Y = -21.05;
const PAC_HALF = 21.05;
const PAC_SPEED = 8;

/** brian_mc: a 48.7×63 bitmap fill scaled by 0.8734, centred on its origin. */
const FACE_LEFT = -24.3 * 0.8734;
const FACE_TOP = -31.5 * 0.8734;
const FACE_W = 48.65 * 0.8734;
const FACE_H = 63 * 0.8734;

/** setInterval(createFlyingMC, 500) at 12 fps. */
const SPAWN_EVERY = 6;
const SPAWN_LIMIT = 200;
const REMOVED_AT_END = 50;

/** The four wall lines, as [left, top, right, bottom] in stage px. */
const WALLS = {
	right: [552.45, -7.5, 553.45, 403.45],
	top: [-8.5, -1.5, 553.45, -0.5],
	left: [-2.5, -8.5, -1.5, 403.45],
	bottom: [-2.5, 362.45, 553.45, 363.45],
} as const;

type Face = { id: number; x: number; y: number };

/** Flash's `random(n)`: an integer from 0 to n − 1. */
const random = (n: number) => Math.floor(Math.random() * n);

function overlaps(a: readonly number[], b: readonly number[]) {
	return a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
}

export default function createGame(): Game {
	let title: HTMLImageElement | null = null;
	let face: HTMLImageElement | null = null;

	let pac_x = 289.5;
	let pac_y = 267.45;
	let pac_rotation = 0;
	let faces: Face[] = [];
	let spawned = 0;
	let spawning = true;
	let frame = 0;

	const pacBox = () => [
		pac_x - PAC_HALF,
		pac_y - PAC_HALF,
		pac_x + PAC_HALF,
		pac_y + PAC_HALF,
	];

	function reset() {
		pac_x = 289.5;
		pac_y = 267.45;
		pac_rotation = 0;
		faces = [];
		spawned = 0;
		spawning = true;
		frame = 0;
	}

	function step(input: Input) {
		frame++;

		if (spawning && frame % SPAWN_EVERY === 0) {
			if (spawned < SPAWN_LIMIT) {
				faces.push({ id: spawned, x: 700 * Math.random(), y: 300 * Math.random() });
				spawned++;
			} else {
				spawning = false;
				faces = faces.filter((f) => f.id >= REMOVED_AT_END);
			}
		}

		if (input.isDown('right')) {
			pac_x += PAC_SPEED;
			pac_rotation = 0;
		} else if (input.isDown('left')) {
			pac_x -= PAC_SPEED;
			pac_rotation = 180;
		}
		if (input.isDown('down')) {
			pac_y += PAC_SPEED;
			pac_rotation = 90;
		} else if (input.isDown('up')) {
			pac_y -= PAC_SPEED;
			pac_rotation = 270;
		}

		if (overlaps(WALLS.right, pacBox())) pac_x -= PAC_SPEED;
		if (overlaps(WALLS.top, pacBox())) pac_y += PAC_SPEED;
		if (overlaps(WALLS.left, pacBox())) pac_x += PAC_SPEED;
		if (overlaps(WALLS.bottom, pacBox())) pac_y -= PAC_SPEED;

		const pac = pacBox();
		faces = faces.filter((f) => {
			f.x += random(15);
			f.y += random(15);
			f.x -= random(15);
			f.y -= random(15);
			const box = [
				f.x + FACE_LEFT,
				f.y + FACE_TOP,
				f.x + FACE_LEFT + FACE_W,
				f.y + FACE_TOP + FACE_H,
			];
			return !overlaps(box, pac);
		});
	}

	function draw(ctx: CanvasRenderingContext2D) {
		ctx.fillStyle = '#000';
		ctx.fillRect(0, 0, W, H);
		if (title) ctx.drawImage(title, 0, 0, W, H);

		// pacman_mc flips between two frames every frame: the open mouth alone,
		// then a slightly smaller circle under it that fills the mouth in.
		ctx.save();
		ctx.translate(pac_x, pac_y);
		ctx.rotate((pac_rotation * Math.PI) / 180);
		ctx.translate(PAC_OFFSET_X, PAC_OFFSET_Y);
		ctx.fillStyle = '#ffff00';
		if (frame % 2 === 1) ctx.fill(MOUTH_FILL, 'evenodd');
		ctx.fill(MOUTH_OPEN, 'evenodd');
		ctx.restore();

		// The grey floor bar sits above pacman; faces, created later, sit above it.
		const bar = ctx.createLinearGradient(0, 361, 0, 400);
		bar.addColorStop(0, '#7b7b7b');
		bar.addColorStop(0.549, '#2b2b2b');
		bar.addColorStop(1, '#8c8c8c');
		ctx.fillStyle = bar;
		ctx.fillRect(-2, 361, 555, 39);

		if (face) {
			for (const f of faces)
				ctx.drawImage(face, f.x + FACE_LEFT, f.y + FACE_TOP, FACE_W, FACE_H);
		}
	}

	return {
		width: W,
		height: H,
		fps: 12,
		async load() {
			[title, face] = await Promise.all([
				loadImage('/games/pac-attack/title.svg'),
				loadImage('/games/pac-attack/face.avif'),
			]);
		},
		reset,
		step,
		draw,
		destroy() {
			title = null;
			face = null;
		},
	};
}
