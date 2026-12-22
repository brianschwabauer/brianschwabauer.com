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
export type Look = Pick<Square, 'id' | 'kind' | 'size' | 'hue' | 'shade'>;

interface Palette {
	face: string;
	edge: string;
	/** Shadow under the eyes, and brows. */
	shade: string;
	/** Bottom of the eyeball. */
	lid: string;
	ink: string;
}

const palettes = new WeakMap<Look, Palette>();

function paletteOf(s: Look) {
	let palette = palettes.get(s);
	if (!palette) {
		const l = 0.76 + s.shade * 0.035;
		palette = {
			face: `oklch(${l} 0.15 ${s.hue})`,
			edge: `oklch(${l - 0.17} 0.14 ${s.hue})`,
			shade: `oklch(${l - 0.15} 0.14 ${s.hue})`,
			lid: `oklch(0.91 0.05 ${s.hue})`,
			ink: `oklch(0.2 0.05 ${s.hue})`,
		};
		palettes.set(s, palette);
	}
	return palette;
}

export function faceColor(s: Look) {
	return paletteOf(s).face;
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
}

function drawEyes(ctx: Ctx, p: Palette, pose: Pose, eyes: Eyes) {
	const { gap, y, rx, ry, pupil } = eyes;
	for (const side of [-1, 1]) {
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

/** Who a plain square is. Looks only: they all behave the same. */
function drawPlain(ctx: Ctx, p: Palette, pose: Pose, who: number) {
	const { mood } = pose;
	const eyes = { gap: 21, y: -9, rx: 17.5, ry: 19, pupil: mood === 'shocked' ? 6 : 9 };
	const reacting = mood !== 'calm' && mood !== 'hopeful';

	if (who === 1) {
		// Specs: eyes behind square glasses.
		eyes.rx = 12;
		eyes.ry = 13;
		eyes.pupil *= 0.8;
	}
	drawEyes(ctx, p, pose, eyes);

	if (who === 1) {
		ctx.lineWidth = 4;
		ctx.strokeStyle = p.ink;
		for (const side of [-1, 1]) {
			ctx.beginPath();
			ctx.roundRect(21 * side - 16.5, -26, 33, 33, 8);
			ctx.stroke();
			line(ctx, p.ink, 4, [37.5 * side, -14, 48 * side, -18]);
		}
		line(ctx, p.ink, 4, [-4.5, -12, 0, -16, 4.5, -12]);
	} else if (who === 2 && mood !== 'joy') {
		// Lashes, swept outward.
		for (const side of [-1, 1]) {
			for (const [x, y, dx, dy] of [
				[34, -20, 9, -6],
				[37.5, -13, 9.5, -1.5],
				[29, -26, 7, -9],
			]) {
				line(ctx, p.ink, 3, [x * side, y, (x + dx) * side, y + dy]);
			}
		}
	}

	if (reacting) {
		drawReaction(ctx, p, mood, who === 1 ? -33 : -34, 21);
	} else if (who === 1) {
		smile(ctx, p, 22, 11, 9);
	} else if (who === 2) {
		ctx.beginPath();
		ctx.moveTo(-13, 25);
		ctx.quadraticCurveTo(-5, 17, 0, 21);
		ctx.quadraticCurveTo(5, 17, 13, 25);
		ctx.quadraticCurveTo(0, 38, -13, 25);
		ctx.fillStyle = 'oklch(0.55 0.2 18)';
		ctx.fill();
		line(ctx, p.ink, 1.8, [-11, 25, 0, 27.5, 11, 25]);
	} else if (who === 3) {
		// One brow up, and a smile to match.
		line(ctx, p.shade, 4.5, [-31, -33, -21, -38, -11, -32]);
		line(ctx, p.shade, 4.5, [10, -36, 20, -45, 32, -38]);
		line(ctx, p.ink, 4.5, [-13, 25, 6, 34, 17, 19]);
	} else {
		drawBrows(ctx, p.shade, 21, -33, 0);
		openMouth(ctx, p, 18, 23, 16);
	}
	if (mood === 'hopeful' && who === 1) drawBrows(ctx, p.shade, 21, -34, 1);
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
}

export function drawSquare(ctx: Ctx, s: Look, pose: Pose, style: SquareStyle) {
	const p = paletteOf(s);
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
	else drawPlain(ctx, p, pose, s.id % 4);
	ctx.restore();
}

const CURVY = {
	face: 'oklch(0.42 0.17 305)',
	edge: 'oklch(0.27 0.12 305)',
	shade: 'oklch(0.3 0.13 305)',
	lid: 'oklch(0.86 0.09 130)',
	ink: 'oklch(0.17 0.05 305)',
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
	ellipse(ctx, 0, ball.boss ? -1.5 : 0, 47.5, ball.boss ? 46 : 47.5, p.face);
	ctx.lineCap = 'round';
	ctx.lineJoin = 'round';
	const pose: Pose = {
		mood: 'calm',
		look_x: style.look_x,
		look_y: style.look_y,
		blink: false,
	};

	if (!ball.boss) {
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
	// The monocle.
	ctx.beginPath();
	ctx.arc(16.5, -8, 16.5, 0, Math.PI * 2);
	ctx.lineWidth = 3;
	ctx.strokeStyle = 'oklch(0.86 0.13 90)';
	ctx.stroke();
	line(ctx, 'oklch(0.86 0.13 90)', 1.8, [32, -3, 41, 8, 36, 25]);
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
