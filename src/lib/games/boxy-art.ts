import { CORNER, type Ball, type Square } from './boxy.ts';

/**
 * Drawing for Boxy McSquares: the family and Dr. Curvy, all vector, so they're
 * sharp at any size. Faces are drawn on a square 100 units wide centered on 0,
 * after the Boxy in the 2018 logo: big white eyes, a lid shadow, a toothy mouth.
 */

export type Mood =
	/** Nobody's business: the resting face. */
	| 'calm'
	/** Uncovered, and hoping you'll notice. */
	| 'hopeful'
	/** Covered, or the arena is nearly full. */
	| 'worried'
	/** Just tapped by mistake. */
	| 'shocked'
	/** On the way out. */
	| 'joy';

export interface Pose {
	mood: Mood;
	/** Where the eyes point, -1 to 1 on each axis. */
	look_x: number;
	look_y: number;
	blink: boolean;
}

/** What a square looks like, wherever it's drawn. */
export type Look = Pick<Square, 'kind' | 'face' | 'size' | 'hue' | 'shade'>;

/** Where a stretch of the run is set. The page's styles have the scenery. */
export interface Place {
	name: 'day' | 'night' | 'candy' | 'sea' | 'sunset';
	/** The squares' lightness, how far it strays, and their color strength. */
	l: number;
	stray: number;
	c: number;
	/** Fits the wheel of hues to the place. */
	hue: (h: number) => number;
}

export const DAY: Place = { name: 'day', l: 0.76, stray: 0.035, c: 0.15, hue: (h) => h };
export const PLACES: Place[] = [
	DAY,
	{ name: 'night', l: 0.72, stray: 0.05, c: 0.19, hue: (h) => h },
	{ name: 'candy', l: 0.84, stray: 0.03, c: 0.11, hue: (h) => h },
	// Coral reef colors: no blues, which the water has plenty of.
	{ name: 'sea', l: 0.78, stray: 0.05, c: 0.16, hue: (h) => (290 + h * 0.8) % 360 },
	{ name: 'sunset', l: 0.74, stray: 0.07, c: 0.17, hue: (h) => (260 + h * 0.8) % 360 },
];

interface Palette {
	face: string;
	edge: string;
	/** Shadow under the eyes, and brows. */
	shade: string;
	/** Bottom of the eyeball. */
	lid: string;
	ink: string;
	/** A hat or a bow, its darker parts, and its trim. */
	hat: string;
	hat_edge: string;
	trim: string;
}

const palettes = new WeakMap<Look, { place: Place; palette: Palette }>();

function paletteOf(s: Look, place: Place) {
	const known = palettes.get(s);
	if (known?.place === place) return known.palette;
	const l = place.l + s.shade * place.stray;
	// Boxy himself is blue wherever he goes.
	const h = s.face === 0 && s.kind === 'plain' ? 243 : place.hue(s.hue);
	const accent = (h + 130 + (s.face % 5) * 25) % 360;
	const palette = {
		face: `oklch(${l} ${place.c} ${h})`,
		edge: `oklch(${l - 0.17} ${place.c * 0.93} ${h})`,
		shade: `oklch(${l - 0.15} ${place.c * 0.93} ${h})`,
		lid: `oklch(0.91 0.05 ${h})`,
		ink: `oklch(0.2 0.05 ${h})`,
		hat: `oklch(0.6 0.17 ${accent})`,
		hat_edge: `oklch(0.47 0.15 ${accent})`,
		trim: `oklch(0.94 0.05 ${accent})`,
	};
	palettes.set(s, { place, palette });
	return palette;
}

export function faceColor(s: Look, place: Place) {
	return paletteOf(s, place).face;
}

type Ctx = CanvasRenderingContext2D;

function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string) {
	ctx.beginPath();
	ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
	ctx.fillStyle = fill;
	ctx.fill();
}

function line(ctx: Ctx, color: string, width: number, points: number[]) {
	ctx.beginPath();
	ctx.moveTo(points[0], points[1]);
	if (points.length === 6)
		ctx.quadraticCurveTo(points[2], points[3], points[4], points[5]);
	else ctx.lineTo(points[2], points[3]);
	ctx.strokeStyle = color;
	ctx.lineWidth = width;
	ctx.stroke();
}

interface Eyes {
	/** Half the distance between them. */
	gap: number;
	y: number;
	rx: number;
	ry: number;
	pupil: number;
	/** Which of the two to draw, when it isn't both. */
	sides?: number[];
}

function drawEyes(ctx: Ctx, p: Palette, pose: Pose, eyes: Eyes) {
	const { gap, y, rx, ry, pupil, sides = [-1, 1] } = eyes;
	for (const side of sides) {
		const x = gap * side;
		if (pose.mood === 'joy') {
			// Squeezed shut, smiling.
			line(ctx, p.ink, 4.5, [
				x - rx * 0.75,
				y + 3,
				x,
				y - ry * 0.9,
				x + rx * 0.75,
				y + 3,
			]);
			continue;
		}
		if (pose.blink) {
			line(ctx, p.shade, 4, [x - rx * 0.8, y + 2, x, y + ry * 0.55, x + rx * 0.8, y + 2]);
			continue;
		}
		ellipse(ctx, x, y + ry * 0.14, rx, ry, p.shade);
		ellipse(ctx, x, y, rx, ry, p.lid);
		// The white is the eyeball minus a sliver along the bottom.
		ctx.save();
		ctx.beginPath();
		ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
		ctx.clip();
		ellipse(ctx, x, y - ry * 0.28, rx * 1.12, ry, '#fff');
		ctx.restore();
		const px = x + pose.look_x * (rx - pupil) * 0.8;
		const py = y + pose.look_y * (ry - pupil) * 0.75;
		ellipse(ctx, px, py, pupil, pupil, p.ink);
		ellipse(ctx, px - pupil * 0.3, py - pupil * 0.32, pupil * 0.32, pupil * 0.32, '#fff');
	}
}

/** `tilt` lifts the inner ends (worried) or drops them (stern), in units. */
function drawBrows(
	ctx: Ctx,
	color: string,
	gap: number,
	y: number,
	tilt: number,
	width = 4,
) {
	for (const side of [-1, 1]) {
		const inner = (gap - 9) * side;
		const outer = (gap + 9) * side;
		line(ctx, color, width, [
			inner,
			y - tilt,
			gap * side,
			y - 5 - Math.abs(tilt) * 0.3,
			outer,
			y + tilt,
		]);
	}
}

/** A D-shaped open mouth with a strip of teeth along the top. */
function openMouth(
	ctx: Ctx,
	p: Palette,
	y: number,
	width: number,
	depth: number,
	tongue = true,
) {
	const half = width / 2;
	ctx.save();
	ctx.beginPath();
	ctx.moveTo(-half, y);
	ctx.lineTo(half, y);
	ctx.bezierCurveTo(half, y + depth * 1.3, -half, y + depth * 1.3, -half, y);
	ctx.closePath();
	ctx.fillStyle = p.ink;
	ctx.fill();
	ctx.clip();
	if (tongue)
		ellipse(ctx, 0, y + depth * 1.02, half * 0.62, depth * 0.36, 'oklch(0.68 0.18 22)');
	ctx.fillStyle = '#fff';
	ctx.fillRect(-half, y - 1, width, Math.min(depth * 0.3, 7));
	ctx.restore();
}

function smile(ctx: Ctx, p: Palette, y: number, half: number, bend: number) {
	line(ctx, p.ink, 4.5, [-half, y, 0, y + bend, half, y]);
}

/** The mouth and brows everyone shares when something is happening to them. */
function drawReaction(ctx: Ctx, p: Palette, mood: Mood, brow_y: number, gap: number) {
	if (mood === 'joy') {
		openMouth(ctx, p, 14, 38, 22);
	} else if (mood === 'shocked') {
		drawBrows(ctx, p.shade, gap, brow_y - 4, 2);
		ellipse(ctx, 0, 27, 8, 10.5, p.ink);
	} else if (mood === 'worried') {
		drawBrows(ctx, p.shade, gap, brow_y, 4);
		smile(ctx, p, 29, 11, -9);
	}
}

// What a plain square can be made of. The first of each is Boxy's. Sunglasses,
// the giant grin and the sweat stay off this list: they mean something.
const EYES = ['big', 'specs', 'lashes', 'cyclops', 'sleepy', 'wide', 'patch'] as const;
const MOUTHS = [
	'open',
	'smirk',
	'smile',
	'lips',
	'buck',
	'tongue',
	'fang',
	'cat',
	'flat',
] as const;
const BROWS = ['soft', 'raised', 'thick', 'none'] as const;
const EXTRAS = [
	'none',
	'freckles',
	'none',
	'mustache',
	'beanie',
	'none',
	'cap',
	'blush',
	'none',
	'crown',
	'none',
	'headband',
	'fringe',
	'none',
	'bow',
] as const;
const HATS: readonly string[] = ['beanie', 'cap', 'crown', 'headband', 'fringe'];

/** What this face is made of. Every part comes from its own digits of `face`. */
function featuresOf(face: number) {
	let left = face;
	const pick = <T>(from: readonly T[]) => {
		const part = from[left % from.length];
		left = Math.floor(left / from.length);
		return part;
	};
	const eyes = pick(EYES);
	const extra = pick(EXTRAS);
	const mouth = pick(MOUTHS);
	const brows = pick(BROWS);
	return { eyes, extra, mouth, brows };
}

function drawMouth(ctx: Ctx, p: Palette, mouth: (typeof MOUTHS)[number]) {
	if (mouth === 'open') {
		openMouth(ctx, p, 18, 23, 16);
	} else if (mouth === 'smirk') {
		line(ctx, p.ink, 4.5, [-13, 25, 6, 34, 17, 19]);
	} else if (mouth === 'smile') {
		smile(ctx, p, 22, 13, 11);
	} else if (mouth === 'lips') {
		ctx.beginPath();
		ctx.moveTo(-13, 25);
		ctx.quadraticCurveTo(-5, 17, 0, 21);
		ctx.quadraticCurveTo(5, 17, 13, 25);
		ctx.quadraticCurveTo(0, 38, -13, 25);
		ctx.fillStyle = 'oklch(0.55 0.2 18)';
		ctx.fill();
		line(ctx, p.ink, 1.8, [-11, 25, 0, 27.5, 11, 25]);
	} else if (mouth === 'buck') {
		// Two big front teeth.
		ctx.fillStyle = '#fff';
		ctx.strokeStyle = p.ink;
		ctx.lineWidth = 2;
		for (const x of [-7.5, 0]) {
			ctx.beginPath();
			ctx.roundRect(x, 24, 7.5, 11, [0, 0, 2.5, 2.5]);
			ctx.fill();
			ctx.stroke();
		}
		smile(ctx, p, 21, 15, 7);
	} else if (mouth === 'tongue') {
		ctx.beginPath();
		ctx.roundRect(1, 24, 12, 14, [0, 0, 6, 6]);
		ctx.fillStyle = 'oklch(0.68 0.18 22)';
		ctx.fill();
		line(ctx, 'oklch(0.55 0.18 22)', 1.8, [7, 26, 7, 32]);
		smile(ctx, p, 21, 15, 9);
	} else if (mouth === 'fang') {
		ctx.beginPath();
		ctx.moveTo(5, 24.5);
		ctx.lineTo(13, 23);
		ctx.lineTo(9.5, 33);
		ctx.closePath();
		ctx.fillStyle = '#fff';
		ctx.fill();
		smile(ctx, p, 21, 16, 8);
	} else if (mouth === 'cat') {
		line(ctx, p.ink, 4, [-14, 21, -7, 32, 0, 22]);
		line(ctx, p.ink, 4, [0, 22, 7, 32, 14, 21]);
	} else {
		line(ctx, p.ink, 4.5, [-10, 26, 10, 26]);
	}
}

/**
 * Everything worn on the head stays inside the square: what sticks out over a
 * neighbor would look like it's covering them.
 */
function drawHat(ctx: Ctx, p: Palette, hat: string) {
	ctx.save();
	// The face's own outline, less a hair.
	ctx.beginPath();
	ctx.roundRect(-48, -46, 96, 92, 18);
	ctx.clip();
	ctx.fillStyle = p.hat;
	if (hat === 'beanie') {
		ctx.fillRect(-50, -50, 100, 18);
		for (const x of [-32, -16, 0, 16, 32])
			line(ctx, p.hat_edge, 2, [x, -50, x * 1.06, -36]);
		ctx.beginPath();
		ctx.roundRect(-50, -36, 100, 9, 3);
		ctx.fillStyle = p.trim;
		ctx.fill();
	} else if (hat === 'cap') {
		ctx.fillRect(-50, -50, 100, 19);
		line(ctx, p.hat_edge, 2, [-12, -50, -17, -40, -16, -32]);
		// The brim, pulled to one side.
		ctx.beginPath();
		ctx.roundRect(-8, -35, 60, 9, [4, 0, 0, 5]);
		ctx.fillStyle = p.hat_edge;
		ctx.fill();
	} else if (hat === 'crown') {
		ctx.beginPath();
		ctx.moveTo(-34, -28);
		ctx.lineTo(-34, -44);
		ctx.lineTo(-19, -35);
		ctx.lineTo(0, -45.5);
		ctx.lineTo(19, -35);
		ctx.lineTo(34, -44);
		ctx.lineTo(34, -28);
		ctx.closePath();
		ctx.fillStyle = 'oklch(0.87 0.16 92)';
		ctx.fill();
		ctx.strokeStyle = 'oklch(0.63 0.13 75)';
		ctx.lineWidth = 2;
		ctx.stroke();
		for (const x of [-20, 0, 20])
			ellipse(ctx, x, -31.5, 2.4, 2.4, x ? p.hat : 'oklch(0.6 0.2 20)');
	} else if (hat === 'headband') {
		ctx.fillRect(-50, -39, 100, 10);
		line(ctx, p.trim, 2.2, [-50, -34, 50, -34]);
	} else {
		// A fringe.
		ctx.fillStyle = p.ink;
		ctx.beginPath();
		ctx.moveTo(-50, -52);
		ctx.lineTo(-50, -26);
		for (const x of [-33, -16.5, 0, 16.5, 33, 50])
			ctx.quadraticCurveTo(x - 6, -22, x, x === 0 ? -35 : -31);
		ctx.lineTo(50, -52);
		ctx.fill();
	}
	ctx.restore();
}

function drawBow(ctx: Ctx, p: Palette) {
	ctx.save();
	ctx.translate(29, -36);
	ctx.rotate(0.35);
	for (const side of [-1, 1]) {
		ctx.beginPath();
		ctx.moveTo(0, 0);
		ctx.quadraticCurveTo(7 * side, -11, 14 * side, -7);
		ctx.quadraticCurveTo(16 * side, 0, 14 * side, 7);
		ctx.quadraticCurveTo(7 * side, 11, 0, 0);
		ctx.fillStyle = p.hat;
		ctx.fill();
	}
	ellipse(ctx, 0, 0, 4, 4.5, p.hat_edge);
	ctx.restore();
}

/** A plain square. Looks only: they all behave the same. */
function drawPlain(ctx: Ctx, p: Palette, pose: Pose, face: number) {
	const { mood } = pose;
	const part = featuresOf(face);
	const reacting = mood !== 'calm' && mood !== 'hopeful';
	const hatted = HATS.includes(part.extra);
	const y = hatted ? -5 : -9;
	const shock = mood === 'shocked' ? 0.65 : 1;

	const eyes: Eyes = { gap: 21, y, rx: 17.5, ry: hatted ? 17 : 19, pupil: 9 * shock };
	if (part.eyes === 'specs') Object.assign(eyes, { rx: 12, ry: 13, pupil: 7.2 * shock });
	else if (part.eyes === 'cyclops')
		Object.assign(eyes, { gap: 0, rx: 23, ry: 22, pupil: 11 * shock, sides: [1] });
	else if (part.eyes === 'wide')
		Object.assign(eyes, { gap: 28, rx: 12, ry: 14, pupil: 7 * shock });
	else if (part.eyes === 'patch') eyes.sides = [-1];

	if (part.extra === 'blush') {
		for (const side of [-1, 1])
			ellipse(ctx, 34 * side, 17, 8, 5, 'oklch(0.7 0.2 10 / 0.6)');
	} else if (part.extra === 'freckles') {
		for (const side of [-1, 1])
			for (const [x, dy] of [
				[27, 15],
				[34, 19],
				[37, 12],
			])
				ellipse(ctx, x * side, dy, 1.9, 1.9, p.shade);
	}

	drawEyes(ctx, p, pose, eyes);

	if (part.eyes === 'specs') {
		ctx.lineWidth = 4;
		ctx.strokeStyle = p.ink;
		for (const side of [-1, 1]) {
			ctx.beginPath();
			ctx.roundRect(21 * side - 16.5, y - 17, 33, 33, 8);
			ctx.stroke();
			line(ctx, p.ink, 4, [37.5 * side, y - 5, 46 * side, y - 8]);
		}
		line(ctx, p.ink, 4, [-4.5, y - 3, 0, y - 7, 4.5, y - 3]);
	} else if (part.eyes === 'lashes' && mood !== 'joy') {
		// Swept outward.
		for (const side of [-1, 1]) {
			for (const [x, dy, dx, up] of [
				[34, -11, 9, -6],
				[37.5, -4, 9, -1.5],
				[29, -17, 7, hatted ? -5 : -9],
			]) {
				line(ctx, p.ink, 3, [x * side, y + dy, (x + dx) * side, y + dy + up]);
			}
		}
	} else if (part.eyes === 'sleepy' && !reacting && !pose.blink) {
		// Lids at half mast, in the face's own color.
		for (const side of [-1, 1]) {
			ctx.save();
			ctx.beginPath();
			ctx.ellipse(21 * side, y, 18.2, eyes.ry + 0.7, 0, 0, Math.PI * 2);
			ctx.clip();
			ctx.fillStyle = p.shade;
			ctx.fillRect(21 * side - 20, y - 22, 40, 20);
			ctx.restore();
		}
	} else if (part.eyes === 'patch') {
		line(ctx, p.ink, 3.5, [-46, y - 22, 46, y - 9]);
		ctx.beginPath();
		ctx.roundRect(4, y - 16, 34, 31, [6, 6, 15, 15]);
		ctx.fillStyle = p.ink;
		ctx.fill();
	}

	if (hatted) drawHat(ctx, p, part.extra);

	const brow_gap = part.eyes === 'cyclops' ? 11 : part.eyes === 'wide' ? 27 : 21;
	const brow_y = hatted ? -26 : part.eyes === 'specs' ? -33 : -34;
	if (reacting) {
		drawReaction(ctx, p, mood, brow_y, brow_gap);
	} else {
		if (!hatted && part.eyes !== 'specs') {
			if (part.brows === 'soft') {
				drawBrows(ctx, p.shade, brow_gap, -33, 0);
			} else if (part.brows === 'thick') {
				drawBrows(ctx, p.ink, brow_gap, -33, 0, 7);
			} else if (part.brows === 'raised' && part.eyes !== 'cyclops') {
				line(ctx, p.shade, 4.5, [-31, -33, -21, -38, -11, -32]);
				line(ctx, p.shade, 4.5, [10, -36, 20, -44, 32, -38]);
			}
		}
		drawMouth(ctx, p, part.mouth);
	}
	if (part.extra === 'bow') drawBow(ctx, p);
	if (part.extra === 'mustache' && mood !== 'shocked') {
		// Bushy and straight: the curls are Dr. Curvy's.
		ctx.beginPath();
		ctx.moveTo(0, 11);
		ctx.quadraticCurveTo(12, 9, 20, 20);
		ctx.quadraticCurveTo(9, 21, 0, 18);
		ctx.quadraticCurveTo(-9, 21, -20, 20);
		ctx.quadraticCurveTo(-12, 9, 0, 11);
		ctx.fillStyle = p.ink;
		ctx.fill();
	}
}

function drawShades(ctx: Ctx, p: Palette, pose: Pose) {
	const { mood } = pose;
	const slip = mood === 'shocked' || mood === 'worried' ? 9 : 0;
	if (slip) {
		// The glasses drop, and he has eyes after all.
		drawEyes(ctx, p, pose, { gap: 19, y: -17, rx: 11, ry: 12, pupil: 6 });
	}
	ctx.save();
	ctx.translate(0, slip);
	ctx.fillStyle = 'oklch(0.2 0.02 270)';
	ctx.beginPath();
	ctx.roundRect(-46, -24, 92, 8, 3);
	ctx.fill();
	for (const side of [-1, 1]) {
		ctx.beginPath();
		ctx.roundRect(
			side === -1 ? -40 : 4,
			-24,
			36,
			26,
			side === -1 ? [4, 4, 8, 15] : [4, 4, 15, 8],
		);
		ctx.fill();
	}
	// A glint across each lens.
	ctx.fillStyle = 'rgb(255 255 255 / 0.3)';
	for (const x of [-33, 11]) {
		ctx.beginPath();
		ctx.moveTo(x + 7, -20);
		ctx.lineTo(x + 14, -20);
		ctx.lineTo(x + 6, -4);
		ctx.lineTo(x + 1, -7);
		ctx.fill();
	}
	ctx.restore();
	if (mood === 'joy') openMouth(ctx, p, 13, 34, 20);
	else if (mood === 'shocked') ellipse(ctx, 0, 29, 7, 8, p.ink);
	else if (mood === 'worried') smile(ctx, p, 30, 10, -7);
	else line(ctx, p.ink, 4.5, [-14, 20, 4, 30, 18, 14]);
}

function drawGrin(ctx: Ctx, p: Palette, pose: Pose) {
	const { mood } = pose;
	drawEyes(ctx, p, pose, {
		gap: 17,
		y: -19,
		rx: 11.5,
		ry: 13,
		pupil: mood === 'shocked' ? 4 : 6.5,
	});
	drawBrows(ctx, p.shade, 17, -37, mood === 'worried' ? 3.5 : 0);
	if (mood === 'shocked') {
		ellipse(ctx, 0, 24, 14, 13, p.ink);
		return;
	}
	// All teeth, from one side to the other, worried or not.
	ctx.save();
	ctx.beginPath();
	ctx.moveTo(-36, 2);
	ctx.quadraticCurveTo(0, 13, 36, 2);
	ctx.bezierCurveTo(36, 50, -36, 50, -36, 2);
	ctx.closePath();
	ctx.fillStyle = p.ink;
	ctx.fill();
	ctx.clip();
	ellipse(ctx, 0, 42, 20, 11, 'oklch(0.68 0.18 22)');
	ctx.beginPath();
	ctx.moveTo(-36, 0);
	ctx.quadraticCurveTo(0, 12, 36, 0);
	ctx.lineTo(36, 10);
	ctx.quadraticCurveTo(0, 24, -36, 10);
	ctx.fillStyle = '#fff';
	ctx.fill();
	ctx.lineCap = 'butt';
	for (const x of [-18, 0, 18]) line(ctx, p.lid, 1.6, [x, 0, x, x ? 15 : 17]);
	ctx.restore();
}

function drawScaredy(ctx: Ctx, p: Palette, pose: Pose, now: number) {
	const { mood } = pose;
	if (mood === 'joy') {
		drawEyes(ctx, p, pose, { gap: 20, y: -10, rx: 17, ry: 20, pupil: 4.5 });
		openMouth(ctx, p, 14, 36, 21);
		return;
	}
	drawEyes(ctx, p, pose, {
		gap: 20,
		y: -10,
		rx: 17,
		ry: 20,
		pupil: mood === 'shocked' ? 3 : 4.5,
	});
	drawBrows(ctx, p.shade, 20, -36, 5.5, 4.5);
	// A chattering mouth.
	const jitter = Math.sin(now / 45) * 1.6;
	ctx.beginPath();
	ctx.moveTo(-18, 26 + jitter);
	for (let i = 1; i <= 6; i++) {
		ctx.lineTo(-18 + i * 6, 26 + (i % 2 ? -5 : 5) * 0.9 + (i % 2 ? -jitter : jitter));
	}
	ctx.strokeStyle = p.ink;
	ctx.lineWidth = 4.5;
	ctx.stroke();
	// Sweat.
	ellipse(ctx, 42, -30, 3.6, 5, 'oklch(0.93 0.06 230)');
}

export interface SquareStyle {
	x: number;
	y: number;
	scale_x: number;
	scale_y: number;
	outline?: string;
	now: number;
	place: Place;
}

export function drawSquare(ctx: Ctx, s: Look, pose: Pose, style: SquareStyle) {
	const p = paletteOf(s, style.place);
	const { size } = s;
	const half = size / 2;
	const line_width = style.outline ? size * 0.045 : size * 0.02;
	ctx.save();
	ctx.translate(style.x, style.y);
	ctx.scale(style.scale_x, style.scale_y);

	// The chunky look of the 2018 buttons: a darker base, and a face set into it
	// that leaves more of the base showing along the bottom. The edge also keeps
	// two squares of nearly the same color from blending into one.
	ctx.beginPath();
	ctx.roundRect(-half, -half, size, size, size * CORNER);
	ctx.fillStyle = style.outline ?? p.edge;
	ctx.fill();
	ctx.beginPath();
	ctx.roundRect(
		-half + line_width,
		-half + line_width,
		size - line_width * 2,
		size - line_width * 2 - size * (style.outline ? 0 : 0.045),
		size * CORNER - line_width,
	);
	ctx.fillStyle = p.face;
	ctx.fill();

	ctx.scale(size / 100, size / 100);
	ctx.translate(0, -2);
	ctx.lineCap = 'round';
	ctx.lineJoin = 'round';
	if (s.kind === 'shades') drawShades(ctx, p, pose);
	else if (s.kind === 'grin') drawGrin(ctx, p, pose);
	else if (s.kind === 'scaredy') drawScaredy(ctx, p, pose, style.now);
	else drawPlain(ctx, p, pose, s.face);
	ctx.restore();
}

const CURVY = {
	face: 'oklch(0.42 0.17 305)',
	edge: 'oklch(0.27 0.12 305)',
	shade: 'oklch(0.3 0.13 305)',
	lid: 'oklch(0.86 0.09 130)',
	ink: 'oklch(0.17 0.05 305)',
	hat: '',
	hat_edge: '',
	trim: '',
} satisfies Palette;

/** `roll` in radians: his crew tumble as they go; he never would. */
export function drawBall(
	ctx: Ctx,
	ball: Ball,
	style: {
		x: number;
		y: number;
		scale: number;
		roll: number;
		look_x: number;
		look_y: number;
		laughing: boolean;
	},
) {
	const p = CURVY;
	ctx.save();
	ctx.translate(style.x, style.y);
	ctx.scale((ball.radius / 50) * style.scale, (ball.radius / 50) * style.scale);
	ellipse(ctx, 0, 0, 50, 50, p.edge);
	const crew = !ball.boss && !ball.decoy;
	ellipse(ctx, 0, crew ? 0 : -1.5, 47.5, crew ? 47.5 : 46, p.face);
	ctx.lineCap = 'round';
	ctx.lineJoin = 'round';
	const pose: Pose = {
		mood: 'calm',
		look_x: style.look_x,
		look_y: style.look_y,
		blink: false,
	};

	if (crew) {
		ctx.rotate(style.roll);
		drawEyes(
			ctx,
			p,
			{ ...pose, look_x: 0, look_y: 0.3 },
			{ gap: 15, y: -8, rx: 11, ry: 12, pupil: 4.5 },
		);
		// Lids at half mast.
		for (const side of [-1, 1]) line(ctx, p.ink, 5, [4 * side, -13, 27 * side, -23]);
		line(ctx, p.ink, 4.5, [-15, 17, 2, 26, 17, 12]);
		ctx.restore();
		return;
	}

	const laugh = style.laughing;
	drawEyes(ctx, p, pose, { gap: 16.5, y: -8, rx: 12.5, ry: 13.5, pupil: 5 });
	for (const side of [-1, 1]) line(ctx, p.ink, 5.5, [3.5 * side, -16, 30 * side, -27]);
	if (ball.boss) {
		// The monocle. His fakes couldn't afford one.
		ctx.beginPath();
		ctx.arc(16.5, -8, 16.5, 0, Math.PI * 2);
		ctx.lineWidth = 3;
		ctx.strokeStyle = 'oklch(0.86 0.13 90)';
		ctx.stroke();
		line(ctx, 'oklch(0.86 0.13 90)', 1.8, [32, -3, 41, 8, 36, 25]);
	}
	// The mouth sits under a mustache with curls, of course.
	if (laugh) openMouth(ctx, p, 21, 26, 17);
	else line(ctx, p.ink, 4, [-9, 28, 0, 32, 10, 26]);
	ctx.fillStyle = p.ink;
	ctx.strokeStyle = p.ink;
	for (const side of [-1, 1]) {
		ctx.beginPath();
		ctx.moveTo(0, 10);
		ctx.quadraticCurveTo(11 * side, 5, 21 * side, 16);
		ctx.quadraticCurveTo(12 * side, 25, 0, 17);
		ctx.fill();
		ctx.beginPath();
		ctx.moveTo(18 * side, 17);
		ctx.bezierCurveTo(30 * side, 23, 38 * side, 12, 31 * side, 7);
		ctx.bezierCurveTo(27 * side, 4, 24 * side, 9, 28 * side, 11);
		ctx.lineWidth = 3.5;
		ctx.stroke();
	}
	ctx.restore();
}
