/**
 * The Calamity set, for one second of stop motion: a clay monster on a street of
 * boxes. The buildings wear the pictures the 2009 city was made from.
 *
 * The monster is clay all the way down. Its shape is a distance field (a fat
 * spine, a foot, two arms, blended where they meet) turned back into a mesh each
 * time it is posed, so pulling an arm stretches the shoulder with it.
 *
 * Every picture is taken in two layers, the set and the figures, which is the
 * rotoscoping the film needed: it is what lets an explosion go off behind them.
 */
import {
	ACESFilmicToneMapping,
	AmbientLight,
	BoxGeometry,
	BufferAttribute,
	BufferGeometry,
	CanvasTexture,
	CapsuleGeometry,
	Color,
	CylinderGeometry,
	Group,
	Mesh,
	MeshStandardMaterial,
	PCFShadowMap,
	PerspectiveCamera,
	Plane,
	PlaneGeometry,
	Raycaster,
	Scene,
	SphereGeometry,
	SpotLight,
	SRGBColorSpace,
	TextureLoader,
	Vector2,
	Vector3,
	WebGLRenderer,
	type Material,
	type Texture,
} from 'three';

export const SHOT_WIDTH = 960;
export const SHOT_HEIGHT = 540;

/** One frame of the film. */
export interface Shot {
	/** The street, with the figures' shadows but not the figures. */
	set: HTMLCanvasElement;
	/** The monster and the soldier, cut out. */
	figures: HTMLCanvasElement;
	/** The middle of the monster and the soldier's muzzle, 0–1 across the frame. */
	chest: { x: number; y: number };
	muzzle: { x: number; y: number };
}

export interface StopMotionStage {
	take(): Shot | undefined;
	/** Back to the first pose. */
	reset(): void;
	/** Nudge without a pointer. */
	nudge(x: number, lean: number): void;
	destroy(): void;
}

interface Point {
	x: number;
	y: number;
}
interface Pose {
	/** Where it stands on the street. */
	x: number;
	z: number;
	/** How far the head is pulled to the side. */
	lean: number;
	/** Hands, from the shoulder. */
	left: Point;
	right: Point;
}
const FIRST_POSE: Pose = {
	x: 0.95,
	z: 0,
	lean: 0,
	left: { x: -0.4, y: -0.1 },
	right: { x: 0.42, y: 0.1 },
};
type Grip = 'body' | 'head' | 'left' | 'right';

const CITY_URL = '/story/calamity-city.webp';
const TILE_COLUMNS = 2;
const TILE_ROWS = 5;

const SHOULDER = { x: 0.36, y: 1.12 };
const HEAD_Y = 1.66;

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const smoothMin = (a: number, b: number, k: number) => {
	const h = Math.max(k - Math.abs(a - b), 0) / k;
	return Math.min(a, b) - h * h * k * 0.25;
};

/* ---- the clay ---------------------------------------------------------- */

const GRID = { x: 64, y: 62, z: 30 };
const LOW = { x: -1.24, y: -0.03, z: -0.58 };
const HIGH = { x: 1.24, y: 2.33, z: 0.58 };
const CELL = {
	x: (HIGH.x - LOW.x) / (GRID.x - 1),
	y: (HIGH.y - LOW.y) / (GRID.y - 1),
	z: (HIGH.z - LOW.z) / (GRID.z - 1),
};
const field = new Float32Array(GRID.x * GRID.y * GRID.z);
const vertex_at = new Int32Array(GRID.x * GRID.y * GRID.z);

/** How far the spine is pushed over at a height. */
const bend = (y: number, lean: number) =>
	lean * Math.max(0, (y - 0.15) / (HEAD_Y - 0.15)) ** 1.6;

/** The body's half-width up its height: skirt, waist, shoulders, a dome of a head. */
const PROFILE = [
	[0.0, 0.5],
	[0.28, 0.52],
	[0.55, 0.47],
	[0.8, 0.47],
	[1.08, 0.44],
	[1.35, 0.34],
	[1.66, 0.28],
];
function halfWidth(y: number) {
	if (y <= 0) return PROFILE[0][1];
	for (let i = 1; i < PROFILE.length; i++) {
		const [y1, w1] = PROFILE[i];
		if (y > y1) continue;
		const [y0, w0] = PROFILE[i - 1];
		const t = (y - y0) / (y1 - y0);
		return w0 + (w1 - w0) * t * t * (3 - 2 * t);
	}
	return PROFILE[PROFILE.length - 1][1];
}

function limb(
	x: number,
	y: number,
	z: number,
	a: Point,
	b: Point,
	from: number,
	to: number,
) {
	const dx = b.x - a.x;
	const dy = b.y - a.y;
	const t = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
	const px = x - a.x - dx * t;
	const py = y - a.y - dy * t;
	return Math.sqrt(px * px + py * py + z * z) - (from + (to - from) * t);
}

/** Rebuilds the monster's mesh around a pose. `take` shifts the thumbprints. */
function sculpt(geometry: BufferGeometry, pose: Pose, take: number) {
	const { lean } = pose;
	const shoulder = bend(SHOULDER.y, lean);
	const left_root = { x: -SHOULDER.x * 0.7 + shoulder, y: SHOULDER.y };
	const right_root = { x: SHOULDER.x * 0.7 + shoulder, y: SHOULDER.y };
	const left_hand = {
		x: -SHOULDER.x + shoulder + pose.left.x,
		y: SHOULDER.y + pose.left.y,
	};
	const right_hand = {
		x: SHOULDER.x + shoulder + pose.right.x,
		y: SHOULDER.y + pose.right.y,
	};

	let at = 0;
	for (let k = 0; k < GRID.z; k++) {
		const z = LOW.z + k * CELL.z;
		for (let j = 0; j < GRID.y; j++) {
			const y = LOW.y + j * CELL.y;
			const spine = bend(y, lean);
			const width = halfWidth(y);
			// Above the top of the profile the head closes over as a dome.
			const over = Math.max(0, y - HEAD_Y);
			for (let i = 0; i < GRID.x; i++, at++) {
				const x = LOW.x + i * CELL.x;
				const bx = x - spine;
				const bz = z * 1.42;
				let d = Math.sqrt(bx * bx + bz * bz + over * over) - width;
				// The slab of clay it stands on.
				const fx = x / 0.72;
				const fy = (y - 0.075) / 0.13;
				const fz = z / 0.5;
				const foot = (Math.sqrt(fx * fx + fy * fy + fz * fz) - 1) * 0.13;
				d = smoothMin(d, foot, 0.12);
				d = smoothMin(d, limb(x, y, z, left_root, left_hand, 0.17, 0.125), 0.2);
				d = smoothMin(d, limb(x, y, z, right_root, right_hand, 0.17, 0.125), 0.2);
				// Never quite smooth, and never quite the same after it's been handled.
				d +=
					Math.sin(x * 9 + take * 1.7) *
						Math.sin(y * 8 + 2 + take) *
						Math.sin(z * 9 + 1) *
						0.011 +
					Math.sin(x * 21 + y * 5 + take * 2.3) * Math.sin(y * 19 - z * 7) * 0.0045 -
					// The crease where the skirt was pressed on.
					Math.exp(-(((y - 0.5 - Math.sin(x * 5) * 0.03) / 0.03) ** 2)) * -0.02;
				// The floor it was pressed flat against.
				field[at] = Math.max(d, -y);
			}
		}
	}

	// Naive surface nets: one vertex per cell the surface passes through.
	const positions: number[] = [];
	const uvs: number[] = [];
	const indices: number[] = [];
	const row = GRID.x;
	const slab = GRID.x * GRID.y;
	const corner = [0, 1, row, row + 1, slab, slab + 1, slab + row, slab + row + 1];
	const EDGES = [
		[0, 1],
		[0, 2],
		[0, 4],
		[1, 3],
		[1, 5],
		[2, 3],
		[2, 6],
		[3, 7],
		[4, 5],
		[4, 6],
		[5, 7],
		[6, 7],
	];
	for (let k = 0; k < GRID.z - 1; k++)
		for (let j = 0; j < GRID.y - 1; j++)
			for (let i = 0; i < GRID.x - 1; i++) {
				const cell = i + j * row + k * slab;
				let mask = 0;
				for (let c = 0; c < 8; c++) if (field[cell + corner[c]] < 0) mask |= 1 << c;
				if (mask === 0 || mask === 255) continue;
				let sx = 0;
				let sy = 0;
				let sz = 0;
				let crossings = 0;
				for (const [a, b] of EDGES) {
					if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
					const va = field[cell + corner[a]];
					const vb = field[cell + corner[b]];
					const t = va / (va - vb);
					sx += (a & 1) + ((b & 1) - (a & 1)) * t;
					sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
					sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
					crossings++;
				}
				const x = LOW.x + (i + sx / crossings) * CELL.x;
				const y = LOW.y + (j + sy / crossings) * CELL.y;
				const z = LOW.z + (k + sz / crossings) * CELL.z;
				vertex_at[cell] = positions.length / 3;
				positions.push(x, y, z);
				// The face is drawn onto the clay, so it leans with the head.
				uvs.push((x - bend(y, lean)) / 2.4 + 0.5, y / 2.4);
				if (i === 0 || j === 0 || k === 0) continue;
				const inside = mask & 1;
				const quad = (step_a: number, step_b: number, flip: boolean) => {
					const v0 = vertex_at[cell];
					const v1 = vertex_at[cell - step_a];
					const v2 = vertex_at[cell - step_a - step_b];
					const v3 = vertex_at[cell - step_b];
					if (flip) indices.push(v0, v1, v2, v0, v2, v3);
					else indices.push(v0, v2, v1, v0, v3, v2);
				};
				if (inside !== ((mask >> 1) & 1)) quad(row, slab, !!inside);
				if (inside !== ((mask >> 2) & 1)) quad(slab, 1, !!inside);
				if (inside !== ((mask >> 4) & 1)) quad(1, row, !!inside);
			}
	geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
	geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
	geometry.setIndex(indices);
	geometry.computeVertexNormals();
	geometry.computeBoundingSphere();
}

/** A repeatable random, so the clay is the same lump on every visit. */
function dice(seed: number) {
	let n = seed;
	return () => {
		n = (n * 16807) % 2147483647;
		return n / 2147483647;
	};
}

/** The clay's surface: color with the face pressed in, and the matching relief. */
function clayTextures() {
	const SIZE = 1024;
	const make = (base: string) => {
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = SIZE;
		const ctx = canvas.getContext('2d');
		if (!ctx) throw { status: 500, message: 'No 2D canvas' };
		ctx.fillStyle = base;
		ctx.fillRect(0, 0, SIZE, SIZE);
		return { canvas, ctx };
	};
	const color = make('#b0744e');
	const relief = make('#808080');
	const random = dice(2009);
	const unit = SIZE / 2.4;
	/** From the monster's own measurements to the texture. */
	const at = (x: number, y: number): [number, number] => [
		SIZE / 2 + x * unit,
		SIZE - y * unit,
	];

	// Patches where it was handled more.
	for (let i = 0; i < 130; i++) {
		const [x, y, r] = [random() * SIZE, random() * SIZE, 30 + random() * 90];
		const patch = color.ctx.createRadialGradient(x, y, 0, x, y, r);
		const tone = random() > 0.5 ? '224 164 120' : '122 70 42';
		for (let s = 0; s <= 6; s++)
			patch.addColorStop(s / 6, `rgb(${tone} / ${0.17 * (1 - s / 6) ** 2})`);
		color.ctx.fillStyle = patch;
		color.ctx.fillRect(x - r, y - r, r * 2, r * 2);
	}
	// Thumbprints: nested arcs, pressed in.
	for (let i = 0; i < 46; i++) {
		const [x, y, turn] = [random() * SIZE, random() * SIZE, random() * Math.PI];
		relief.ctx.save();
		relief.ctx.translate(x, y);
		relief.ctx.rotate(turn);
		relief.ctx.lineWidth = 2;
		for (let r = 5; r < 34; r += 5) {
			relief.ctx.strokeStyle = `rgb(70 70 70 / ${0.32 * (1 - r / 40)})`;
			relief.ctx.beginPath();
			relief.ctx.ellipse(0, 0, r * 0.7, r, 0, 0, Math.PI * 2);
			relief.ctx.stroke();
		}
		relief.ctx.restore();
	}
	// Grit and tool marks.
	for (let i = 0; i < 5200; i++) {
		relief.ctx.fillStyle =
			random() > 0.5 ? 'rgb(255 255 255 / 0.1)' : 'rgb(0 0 0 / 0.13)';
		relief.ctx.fillRect(
			random() * SIZE,
			random() * SIZE,
			1 + random() * 3,
			1 + random() * 2,
		);
	}

	// The face, as it was in 2009: a scowl, two pokes, and a stitched line.
	const press = (draw: (ctx: CanvasRenderingContext2D) => void, width: number) => {
		for (const { ctx, tone, grow } of [
			{ ctx: relief.ctx, tone: 'rgb(0 0 0 / 0.45)', grow: 5 },
			{ ctx: relief.ctx, tone: '#050505', grow: 0 },
			{ ctx: color.ctx, tone: 'rgb(74 38 20 / 0.45)', grow: 4 },
			{ ctx: color.ctx, tone: 'rgb(48 22 12 / 0.9)', grow: -2 },
		]) {
			ctx.strokeStyle = ctx.fillStyle = tone;
			ctx.lineWidth = width + grow;
			ctx.lineCap = 'round';
			draw(ctx);
		}
	};
	const stroke =
		(...points: [number, number][]) =>
		(ctx: CanvasRenderingContext2D) => {
			ctx.beginPath();
			points.forEach(([x, y], i) =>
				i ? ctx.lineTo(...at(x, y)) : ctx.moveTo(...at(x, y)),
			);
			ctx.stroke();
		};
	press(stroke([-0.17, 1.79], [-0.03, 1.69]), 9);
	press(stroke([0.16, 1.8], [0.02, 1.69]), 9);
	for (const x of [-0.105, 0.1])
		press((ctx) => {
			ctx.beginPath();
			ctx.arc(...at(x, 1.63), ctx.lineWidth * 0.75, 0, Math.PI * 2);
			ctx.fill();
		}, 15);
	press(stroke([-0.17, 1.395], [-0.05, 1.41], [0.08, 1.4], [0.18, 1.415]), 8);
	for (let i = 0; i < 8; i++) {
		const x = -0.15 + i * 0.044;
		press(stroke([x, 1.375 + (i % 2) * 0.01], [x + 0.006, 1.435]), 4);
	}

	const map = new CanvasTexture(color.canvas);
	map.colorSpace = SRGBColorSpace;
	map.anisotropy = 4;
	const bump = new CanvasTexture(relief.canvas);
	bump.anisotropy = 4;
	return { map, bump };
}

/* ---- the soldier ------------------------------------------------------- */

/** A green army man, kneeling height, aiming down the street. */
function soldier(plastic: Material) {
	const man = new Group();
	const part = (
		geometry: BufferGeometry,
		x: number,
		y: number,
		z: number,
		rx = 0,
		rz = 0,
	) => {
		const mesh = new Mesh(geometry, plastic);
		mesh.position.set(x, y, z);
		mesh.rotation.set(rx, 0, rz);
		mesh.castShadow = mesh.receiveShadow = true;
		man.add(mesh);
		return mesh;
	};
	const base = part(new CylinderGeometry(0.15, 0.16, 0.025, 20), 0, 0.012, 0);
	base.scale.z = 0.7;
	part(new CapsuleGeometry(0.036, 0.15, 4, 10), -0.05, 0.13, 0.02, 0.1, -0.24);
	part(new CapsuleGeometry(0.036, 0.15, 4, 10), 0.055, 0.13, -0.02, -0.1, 0.24);
	part(new CapsuleGeometry(0.062, 0.12, 5, 12), 0.005, 0.3, 0, 0, -0.1);
	part(new CapsuleGeometry(0.026, 0.1, 4, 8), 0.075, 0.355, 0.055, 0, 1.25);
	part(new CapsuleGeometry(0.026, 0.09, 4, 8), 0.05, 0.34, -0.055, 0, 1);
	part(new SphereGeometry(0.047, 14, 12), 0.02, 0.45, 0);
	const helmet = part(
		new SphereGeometry(0.066, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
		0.016,
		0.458,
		0,
	);
	helmet.scale.set(1.12, 1, 1);
	part(new BoxGeometry(0.1, 0.05, 0.07), -0.07, 0.31, 0);
	part(new BoxGeometry(0.17, 0.026, 0.02), 0.1, 0.4, 0.02);
	part(new CylinderGeometry(0.008, 0.008, 0.18, 8), 0.26, 0.405, 0.02, 0, Math.PI / 2);
	part(new BoxGeometry(0.02, 0.06, 0.016), 0.12, 0.365, 0.02);
	return man;
}

/* ---- the set ----------------------------------------------------------- */

interface Building {
	tile: number;
	x: number;
	z: number;
	w: number;
	h: number;
	d: number;
	/** The facade's side: facing us, or lining the street. */
	face: 'front' | 'left' | 'right';
	side: string;
}
const BUILDINGS: Building[] = [
	{ tile: 0, x: -3.55, z: -0.6, w: 1.7, h: 3.1, d: 3.2, face: 'right', side: '#8f7a58' },
	{ tile: 5, x: -3.35, z: -3.5, w: 1.7, h: 2.5, d: 2.4, face: 'right', side: '#6b3038' },
	{ tile: 6, x: -3.2, z: -5.9, w: 1.7, h: 1.6, d: 2.2, face: 'right', side: '#a87f22' },
	{ tile: 2, x: 3.65, z: -0.8, w: 1.7, h: 3.7, d: 3, face: 'left', side: '#2b2529' },
	{ tile: 3, x: 3.4, z: -3.6, w: 1.7, h: 2.9, d: 2.4, face: 'left', side: '#a9a493' },
	{ tile: 9, x: 3.3, z: -6, w: 1.7, h: 1.9, d: 2.2, face: 'left', side: '#7a7466' },
	{ tile: 1, x: -0.2, z: -8.6, w: 4.4, h: 2.5, d: 0.8, face: 'front', side: '#4b463e' },
	{ tile: 7, x: -4.2, z: -9.6, w: 3.4, h: 3.5, d: 0.8, face: 'front', side: '#8f7a58' },
	{ tile: 4, x: 3.6, z: -9.9, w: 3.6, h: 4.3, d: 0.8, face: 'front', side: '#8d8580' },
	{ tile: 8, x: 0.7, z: -11.5, w: 3, h: 4.1, d: 0.8, face: 'front', side: '#6d6452' },
];

function city(atlas: Texture) {
	const group = new Group();
	const facade = new MeshStandardMaterial({ map: atlas, roughness: 0.82 });
	for (const { tile, x, z, w, h, d, face, side } of BUILDINGS) {
		const card = new MeshStandardMaterial({ color: side, roughness: 0.92 });
		const box = new Mesh(new BoxGeometry(w, h, d), card);
		box.position.set(x, h / 2, z);
		box.castShadow = box.receiveShadow = true;
		group.add(box);

		const picture = new PlaneGeometry(face === 'front' ? w : d, h);
		const uv = picture.getAttribute('uv');
		const column = tile % TILE_COLUMNS;
		const line = Math.floor(tile / TILE_COLUMNS);
		for (let i = 0; i < uv.count; i++)
			uv.setXY(
				i,
				(column + 0.004 + uv.getX(i) * 0.992) / TILE_COLUMNS,
				1 - (line + 1 - 0.006 - uv.getY(i) * 0.988) / TILE_ROWS,
			);
		const sheet = new Mesh(picture, facade);
		sheet.receiveShadow = true;
		// Glued on, a hair proud of the box.
		if (face === 'front') sheet.position.set(x, h / 2, z + d / 2 + 0.004);
		else {
			const out = face === 'right' ? 1 : -1;
			sheet.position.set(x + (w / 2 + 0.004) * out, h / 2, z);
			sheet.rotation.y = (Math.PI / 2) * out;
		}
		group.add(sheet);
	}
	return group;
}

/** The painted dusk behind the last row of boxes. */
function dusk() {
	const canvas = document.createElement('canvas');
	canvas.width = 4;
	canvas.height = 256;
	const ctx = canvas.getContext('2d');
	if (ctx) {
		const sky = ctx.createLinearGradient(0, 0, 0, 256);
		sky.addColorStop(0, '#04141d');
		sky.addColorStop(0.45, '#0c3140');
		sky.addColorStop(0.72, '#2a5a5e');
		sky.addColorStop(0.9, '#8a7a55');
		sky.addColorStop(1, '#a8733f');
		ctx.fillStyle = sky;
		ctx.fillRect(0, 0, 4, 256);
	}
	const texture = new CanvasTexture(canvas);
	texture.colorSpace = SRGBColorSpace;
	return texture;
}

/* ---- the stage --------------------------------------------------------- */

export interface StopMotionOptions {
	canvas: HTMLCanvasElement;
	/** The monster was moved. */
	onMove: () => void;
	/** Something was grabbed, or let go. */
	onGrab: (grabbing: boolean) => void;
}

export async function createStopMotionStage({
	canvas,
	onMove,
	onGrab,
}: StopMotionOptions): Promise<StopMotionStage> {
	const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
	renderer.toneMapping = ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.12;
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = PCFShadowMap;
	renderer.setPixelRatio(1);

	const scene = new Scene();
	const sky = dusk();
	const camera = new PerspectiveCamera(34, SHOT_WIDTH / SHOT_HEIGHT, 0.1, 40);
	// Down on the floor with them, where the camera was.
	camera.position.set(0, 0.62, 5.1);
	camera.lookAt(0, 1.02, 0);

	const atlas = await new TextureLoader().loadAsync(CITY_URL);
	atlas.colorSpace = SRGBColorSpace;
	atlas.anisotropy = 8;
	const buildings = city(atlas);
	scene.add(buildings);

	const floor = new Mesh(
		new PlaneGeometry(24, 26),
		new MeshStandardMaterial({ color: 0x17171a, roughness: 0.7 }),
	);
	floor.rotation.x = -Math.PI / 2;
	floor.position.z = -4;
	floor.receiveShadow = true;
	scene.add(floor);

	// One hot work lamp up and to the left, and what the basement gave back.
	const lamp = new SpotLight(0xffd09a, 150, 22, 0.62, 0.55, 1.75);
	lamp.position.set(-3.1, 5.4, 5);
	lamp.target.position.set(0.3, 0.7, -1);
	lamp.castShadow = true;
	lamp.shadow.mapSize.set(1024, 1024);
	lamp.shadow.bias = -0.0006;
	lamp.shadow.normalBias = 0.02;
	lamp.shadow.radius = 5;
	lamp.shadow.camera.near = 2;
	lamp.shadow.camera.far = 18;
	const far_lamp = new SpotLight(0xffb676, 90, 16, 0.8, 0.9, 1.7);
	far_lamp.position.set(1.4, 4.6, -3.2);
	far_lamp.target.position.set(-0.6, 0.8, -8.5);
	const edge = new SpotLight(0x79b7ff, 26, 14, 0.7, 0.8, 1.6);
	edge.position.set(4, 3.2, -1.6);
	edge.target.position.set(0.6, 1, 0);
	const room = new AmbientLight(0x8fa3c4, 0.42);
	scene.add(lamp, lamp.target, far_lamp, far_lamp.target, edge, edge.target, room);

	const clay_textures = clayTextures();
	const clay = new MeshStandardMaterial({
		map: clay_textures.map,
		bumpMap: clay_textures.bump,
		bumpScale: 2.4,
		roughness: 0.78,
	});
	const monster = new Mesh(new BufferGeometry(), clay);
	monster.castShadow = monster.receiveShadow = true;
	scene.add(monster);

	const plastic = new MeshStandardMaterial({ color: 0x2c8a37, roughness: 0.38 });
	const man = soldier(plastic);
	man.position.set(-1.62, 0, 0.95);
	man.scale.setScalar(1.18);
	man.rotation.y = 0.1;
	scene.add(man);

	let pose: Pose = structuredClone(FIRST_POSE);
	let takes = 0;
	const settle = () => {
		monster.position.set(pose.x, 0, pose.z);
		sculpt(monster.geometry, pose, takes);
	};

	// ---- drawing: only when something changed
	let frame = 0;
	let destroyed = false;
	const draw = () => {
		frame = 0;
		if (destroyed) return;
		scene.background = sky;
		renderer.render(scene, camera);
	};
	const redraw = () => {
		if (!frame && !destroyed) frame = requestAnimationFrame(draw);
	};

	function resize() {
		const width = canvas.clientWidth;
		if (!width) return;
		const scale = Math.min(2, devicePixelRatio);
		renderer.setSize(
			Math.min(1600, width * scale),
			(Math.min(1600, width * scale) * SHOT_HEIGHT) / SHOT_WIDTH,
			false,
		);
		draw();
	}

	// ---- the visitor's hands
	const raycaster = new Raycaster();
	const pointer = new Vector2();
	const plane = new Plane();
	const from = new Vector3();
	const to = new Vector3();
	let grip: Grip | undefined;
	let grip_pointer: number | undefined;

	const aim = (clientX: number, clientY: number) => {
		const rect = canvas.getBoundingClientRect();
		pointer.set(
			((clientX - rect.left) / rect.width) * 2 - 1,
			1 - ((clientY - rect.top) / rect.height) * 2,
		);
		raycaster.setFromCamera(pointer, camera);
	};
	/** Which part of the monster is under the pointer, and exactly where. */
	const reach = (clientX: number, clientY: number, slack = 0) => {
		aim(clientX, clientY);
		const hit = raycaster.intersectObject(monster)[0];
		if (hit) return hit.point;
		if (!slack) return;
		// A fingertip is wider than an arm: look around it too.
		for (let i = 0; i < 8; i++) {
			const angle = (i / 8) * Math.PI * 2;
			aim(clientX + Math.cos(angle) * slack, clientY + Math.sin(angle) * slack);
			const near = raycaster.intersectObject(monster)[0];
			if (near) return near.point;
		}
	};
	const gripAt = (point: Vector3): Grip => {
		const x = point.x - pose.x;
		const lean = bend(SHOULDER.y, pose.lean);
		const near = (side: -1 | 1, hand: Point) =>
			Math.hypot(
				x - (side * SHOULDER.x + lean + hand.x),
				point.y - (SHOULDER.y + hand.y),
			) < 0.33;
		if (near(-1, pose.left)) return 'left';
		if (near(1, pose.right)) return 'right';
		return point.y > 1.22 ? 'head' : 'body';
	};

	const down = (e: PointerEvent) => {
		if (e.button !== 0 || grip) return;
		const point = reach(e.clientX, e.clientY, e.pointerType === 'touch' ? 16 : 0);
		if (!point) return;
		grip = gripAt(point);
		grip_pointer = e.pointerId;
		// Drag on a sheet of glass standing where it was touched.
		plane.setFromNormalAndCoplanarPoint(new Vector3(0, 0, 1), point);
		aim(e.clientX, e.clientY);
		raycaster.ray.intersectPlane(plane, from);
		canvas.setPointerCapture(e.pointerId);
		canvas.dataset.grip = 'held';
		onGrab(true);
	};
	const move = (e: PointerEvent) => {
		if (!grip) {
			if (e.pointerType !== 'touch') {
				if (reach(e.clientX, e.clientY)) canvas.dataset.grip = 'over';
				else delete canvas.dataset.grip;
			}
			return;
		}
		if (e.pointerId !== grip_pointer) return;
		aim(e.clientX, e.clientY);
		if (!raycaster.ray.intersectPlane(plane, to)) return;
		const dx = to.x - from.x;
		const dy = to.y - from.y;
		from.copy(to);
		if (grip === 'body') {
			pose.x = clamp(pose.x + dx, -1.15, 1.75);
			// Up the screen is up the street.
			pose.z = clamp(pose.z - dy * 1.6, -2.6, 0.7);
		} else if (grip === 'head') {
			pose.lean = clamp(pose.lean + dx, -0.62, 0.62);
		} else {
			const hand = pose[grip];
			const side = grip === 'left' ? -1 : 1;
			hand.x = side * clamp(side * (hand.x + dx), -0.02, 0.62);
			hand.y = clamp(hand.y + dy, -0.62, 0.72);
			// The clay only stretches so far.
			const length = Math.hypot(hand.x, hand.y);
			if (length > 0.74) {
				hand.x *= 0.74 / length;
				hand.y *= 0.74 / length;
			}
		}
		settle();
		redraw();
		onMove();
	};
	const up = (e: PointerEvent) => {
		if (e.pointerId !== grip_pointer) return;
		grip = grip_pointer = undefined;
		delete canvas.dataset.grip;
		onGrab(false);
	};
	/** The page keeps scrolling under a finger, unless the finger is on the clay. */
	const holdPage = (e: TouchEvent) => {
		const [finger] = e.touches;
		if (finger && e.cancelable && reach(finger.clientX, finger.clientY, 16))
			e.preventDefault();
	};
	canvas.addEventListener('pointerdown', down);
	canvas.addEventListener('pointermove', move);
	canvas.addEventListener('pointerup', up);
	canvas.addEventListener('pointercancel', up);
	canvas.addEventListener('touchstart', holdPage, { passive: false });

	const resizer = new ResizeObserver(resize);
	resizer.observe(canvas);
	settle();
	await renderer.compileAsync(scene, camera);
	resize();

	// ---- the picture
	const copy = () => {
		const shot = document.createElement('canvas');
		shot.width = SHOT_WIDTH;
		shot.height = SHOT_HEIGHT;
		shot.getContext('2d')?.drawImage(canvas, 0, 0, SHOT_WIDTH, SHOT_HEIGHT);
		return shot;
	};
	const onScreen = (point: Vector3) => {
		point.project(camera);
		return { x: point.x / 2 + 0.5, y: 0.5 - point.y / 2 };
	};
	/** Leaves a figure's shadow in the picture and takes the figure out. */
	const ghost = (material: Material, hidden: boolean) => {
		material.colorWrite = !hidden;
		material.depthWrite = !hidden;
	};

	return {
		take() {
			if (destroyed) return;
			scene.background = sky;
			ghost(clay, true);
			ghost(plastic, true);
			renderer.render(scene, camera);
			const set = copy();
			ghost(clay, false);
			ghost(plastic, false);

			scene.background = null;
			renderer.setClearColor(new Color(0), 0);
			buildings.visible = floor.visible = false;
			renderer.render(scene, camera);
			const figures = copy();
			buildings.visible = floor.visible = true;

			const shot: Shot = {
				set,
				figures,
				chest: onScreen(new Vector3(pose.x + bend(0.95, pose.lean), 0.95, pose.z + 0.3)),
				muzzle: onScreen(man.localToWorld(new Vector3(0.36, 0.405, 0.02))),
			};
			// It has been touched between frames, so it never sits quite the same.
			takes += 1;
			settle();
			draw();
			return shot;
		},
		reset() {
			pose = structuredClone(FIRST_POSE);
			takes = 0;
			settle();
			draw();
		},
		nudge(x, lean) {
			pose.x = clamp(pose.x + x, -1.15, 1.75);
			pose.lean = clamp(pose.lean + lean, -0.62, 0.62);
			settle();
			redraw();
			onMove();
		},
		destroy() {
			destroyed = true;
			cancelAnimationFrame(frame);
			resizer.disconnect();
			canvas.removeEventListener('pointerdown', down);
			canvas.removeEventListener('pointermove', move);
			canvas.removeEventListener('pointerup', up);
			canvas.removeEventListener('pointercancel', up);
			canvas.removeEventListener('touchstart', holdPage);
			scene.traverse((node) => {
				if (!(node instanceof Mesh)) return;
				node.geometry.dispose();
				node.material.dispose();
			});
			for (const texture of [atlas, sky, clay_textures.map, clay_textures.bump])
				texture.dispose();
			lamp.shadow.dispose();
			renderer.dispose();
			renderer.forceContextLoss();
		},
	};
}
