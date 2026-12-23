/**
 * The robot from Exposure (2011), live in 3D.
 *
 * The mesh, the rig and both performances are read out of the film's own 3ds
 * Max scenes: `transform` is the camera folding out into the robot, `overheat`
 * is what it does in the film when they turn every light in the house on it.
 *
 * The film matched its robot to a handheld camera. Here it drives itself: the
 * point between its wheels only moves the way they face, and they turn by however
 * far they went, whatever moved them.
 *
 * This module is imported only when the scene is near the screen, so three.js
 * stays out of the page's initial load.
 */
import {
	ACESFilmicToneMapping,
	AmbientLight,
	AnimationMixer,
	CanvasTexture,
	DirectionalLight,
	Group,
	Matrix4,
	Mesh,
	MeshPhysicalMaterial,
	Object3D,
	PCFShadowMap,
	PerspectiveCamera,
	Quaternion,
	Scene,
	Sprite,
	SpriteMaterial,
	SRGBColorSpace,
	TextureLoader,
	Vector3,
	VideoTexture,
	WebGLRenderer,
	type AnimationAction,
	type Material,
	type Texture,
} from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createRobotIdle, type RobotIdle } from './robot-idle.ts';
import { createRobotLook } from './robot-look.ts';
import { breather } from './scroll-rest.ts';

/** What the robot is up to. Only `standing` takes orders. */
export type RobotMood = 'folded' | 'moving' | 'standing' | 'burnt';

export interface RobotStageOptions {
	canvas: HTMLCanvasElement;
	/** Every rendered frame the exposure changed, 0–1. */
	onExposure: (exposure: number) => void;
	onMood: (mood: RobotMood) => void;
	still: boolean;
}

export interface RobotStage {
	/** Scroll position through the pin, 0–1. */
	setProgress(progress: number): void;
	/** Pour light on it, or stop. */
	setHolding(holding: boolean): void;
	/** Render only while the stage can be seen. */
	setVisible(visible: boolean): void;
	destroy(): void;
}

const MODEL_URL = '/story/robot.bin';
const LENS_URL = '/story/robot-lens.jpg';
const SCREEN_URL = '/story/robot-screen.mp4';

/** Seconds of light it can take, and seconds to cool off again. */
const HOLD_S = 3.2;
const COOL_S = 1.6;
/** The fold back into a camera, and how long it lies there before it tries again. */
const FOLD_S = 1.9;
const REST_S = 2.2;

/** The scroll range the transformation plays over; the rest is time to play. */
const SCRUB_FROM = 0.06;
const SCRUB_TO = 0.78;

const FOV = 24;
const SMOKE_PUFFS = 14;
/** Where in the transformation its eyes are shut. */
const BLINK_AT_S = 88 / 30;
/** From the axle to the floor, in meters. */
const WHEEL_RADIUS = 0.04307;
/**
 * What the camera takes in, in meters: enough for the raised arms on a wide
 * screen, or for the arms thrown out on a narrow one. It never changes, so the
 * robot stays the same size from the first frame to the last.
 */
const VIEW_TALL = 0.61;
const VIEW_WIDE = 0.52;
/** The height it aims at. */
const VIEW_MIDDLE = 0.21;
/** How long a still pointer stays interesting. */
const ATTENTION_S = 3.5;
/** As far as the head turns, in radians, before the hood would hit the shoulders. */
const MOST_TURN = 0.8;

const AXLE = new Vector3(0, 1, 0);

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
/**
 * Scroll to clip time. Standing up is over in a third of the clip, so it gets more
 * of the scroll, and the quiet stretches before and after it get less.
 */
const paced = (t: number) => t + 0.085 * Math.sin(2 * Math.PI * t);
/** Frame-rate independent easing toward a target. */
const damp = (from: number, to: number, rate: number, dt: number) =>
	mix(from, to, 1 - Math.exp(-rate * dt));

/** The download is kept across visits; each stage parses its own copy. */
let model_bytes: Promise<ArrayBuffer> | undefined;
export function loadModel(): Promise<ArrayBuffer> {
	model_bytes ??= fetch(MODEL_URL)
		.then((res) => {
			if (!res.ok || !res.body) throw { status: res.status, message: 'No robot model' };
			// Stored gzipped: the CDN does not compress binary models.
			return new Response(
				res.body.pipeThrough(new DecompressionStream('gzip')),
			).arrayBuffer();
		})
		.catch((err) => {
			model_bytes = undefined;
			throw err;
		});
	return model_bytes;
}

function smokeTexture() {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 128;
	const ctx = canvas.getContext('2d');
	if (ctx) {
		const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
		for (let i = 0; i <= 12; i++) {
			const t = i / 12;
			gradient.addColorStop(t, `rgb(255 255 255 / ${smooth(1 - t) * 0.5})`);
		}
		ctx.fillStyle = gradient;
		ctx.fillRect(0, 0, 128, 128);
	}
	const texture = new CanvasTexture(canvas);
	texture.colorSpace = SRGBColorSpace;
	return texture;
}

export async function createRobotStage(options: RobotStageOptions): Promise<RobotStage> {
	const { canvas, onExposure, onMood, still } = options;
	const touch = matchMedia('(pointer: coarse)').matches;

	const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
	renderer.toneMapping = ACESFilmicToneMapping;
	renderer.setClearColor(0x000000, 0);
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = PCFShadowMap;

	// The page may be scrolling by now, so the work is done in steps with room for
	// a frame between them.
	await breather();
	let gltf: GLTF;
	try {
		gltf = await new GLTFLoader().parseAsync((await loadModel()).slice(0), '');
	} catch (err) {
		renderer.dispose();
		throw err;
	}

	await breather();

	const scene = new Scene();
	const camera = new PerspectiveCamera(FOV, 1, 0.1, 10);

	const smoke_group = new Group();
	scene.add(smoke_group);
	const shading = createRobotLook({
		renderer,
		scene,
		camera,
		extras: smoke_group,
		touch,
	});
	await breather();

	const key = new DirectionalLight(0xffffff, 3);
	key.position.set(0.55, 1.5, 1.25);
	key.castShadow = true;
	key.shadow.mapSize.setScalar(touch ? 1024 : 2048);
	key.shadow.radius = 3;
	key.shadow.bias = -0.0006;
	key.shadow.normalBias = 0.0024;
	Object.assign(key.shadow.camera, {
		left: -0.3,
		right: 0.3,
		top: 0.3,
		bottom: -0.3,
		near: 1,
		far: 3,
	});
	key.target.position.set(0, 0.14, 0);
	const rim = new DirectionalLight(0x7a72ff, 3);
	rim.position.set(-1.6, 0.7, -1.2);
	const kick = new DirectionalLight(0x35e6ff, 1.7);
	kick.position.set(1.7, 0.4, -1.3);
	/** The house lights: off until you hold the button. */
	const flood = new AmbientLight(0xfff6e4, 0);
	scene.add(key, key.target, rim, kick, flood);

	// ---- materials
	const textures: Texture[] = [];
	const lens_texture = new TextureLoader().load(LENS_URL);
	lens_texture.colorSpace = SRGBColorSpace;
	lens_texture.flipY = false;
	textures.push(lens_texture);

	const video = document.createElement('video');
	video.src = SCREEN_URL;
	video.muted = true;
	video.loop = true;
	video.playsInline = true;
	video.preload = 'auto';
	const video_texture = new VideoTexture(video);
	video_texture.colorSpace = SRGBColorSpace;
	video_texture.flipY = false;
	// The LCD is hinged: upright on the robot is sideways on the camera.
	video_texture.center.set(0.5, 0.5);
	video_texture.rotation = Math.PI / 2;
	textures.push(video_texture);

	let screen_material: MeshPhysicalMaterial | undefined;
	let lens_material: MeshPhysicalMaterial | undefined;
	const turntable = new Group();
	turntable.add(gltf.scene);
	scene.add(turntable);
	gltf.scene.traverse((node) => {
		if (!(node instanceof Mesh)) return;
		// The rig throws parts far outside their resting bounds.
		node.frustumCulled = false;
		node.castShadow = node.receiveShadow = true;
		const plain: Material = node.material;
		const is_wheel = node.parent?.name.startsWith('wheels');
		const material = shading.finish(is_wheel ? 'wheel' : plain.name);
		plain.dispose();
		node.material = material;
		if (material.name === 'screen') {
			screen_material = material;
			// The boot screen's blue, until (or instead of) the video.
			material.emissive.set(0x0a6cff);
			material.emissiveIntensity = 0.9;
		}
		if (material.name === 'lens') {
			lens_material = material;
			material.emissive.set(0xffffff);
			material.emissiveMap = lens_texture;
			material.emissiveIntensity = 0.9;
		}
	});
	video.addEventListener(
		'playing',
		() => {
			if (!screen_material) return;
			screen_material.emissive.set(0xffffff);
			screen_material.emissiveMap = video_texture;
			screen_material.needsUpdate = true;
		},
		{ once: true },
	);

	// ---- the two performances
	const mixer = new AnimationMixer(gltf.scene);
	const clipAction = (name: string): AnimationAction => {
		const clip = gltf.animations.find((entry) => entry.name === name);
		if (!clip) throw { status: 500, message: `The robot is missing its ${name} clip` };
		const action = mixer.clipAction(clip);
		action.play();
		action.paused = true;
		return action;
	};
	const transform = clipAction('transform');
	const overheat = clipAction('overheat');
	const transform_s = transform.getClip().duration;
	const overheat_s = overheat.getClip().duration;

	let head: Object3D | undefined;
	let idle: RobotIdle | undefined;
	/** Joints as the clip left them, before the idling and the gaze are added. */
	const posed: { node: Object3D; position: Vector3; quaternion: Quaternion }[] = [];

	const pose = (transform_time: number, overheat_time: number, weight: number) => {
		transform.time = clamp(transform_time, 0, transform_s - 0.001);
		overheat.time = clamp(overheat_time, 0, overheat_s - 0.001);
		transform.setEffectiveWeight(1 - weight);
		overheat.setEffectiveWeight(weight);
		// The mixer skips values that have not changed since it last wrote them, so
		// every joint moved since has to be handed back or the offsets would pile up.
		for (const { node, position, quaternion } of posed) {
			node.position.copy(position);
			node.quaternion.copy(quaternion);
		}
		mixer.update(0);
		for (const { node, position, quaternion } of posed) {
			position.copy(node.position);
			quaternion.copy(node.quaternion);
		}
	};

	// ---- the head: find the lens, and which way it looks when standing
	const lens_normal = new Vector3();
	const lens_center = new Vector3();
	gltf.scene.traverse((node) => {
		if (!(node instanceof Mesh) || node.material.name !== 'lens') return;
		const positions = node.geometry.getAttribute('position');
		const normals = node.geometry.getAttribute('normal');
		const point = new Vector3();
		for (let i = 0; i < positions.count; i++) {
			lens_center.add(point.fromBufferAttribute(positions, i));
			lens_normal.add(point.fromBufferAttribute(normals, i));
		}
		lens_center.divideScalar(positions.count);
		lens_normal.normalize();
		// Mesh space to the rig node that turns the whole head.
		let joint: Object3D = node;
		while (joint.parent && !joint.name.startsWith('lense_hood')) {
			joint.updateMatrix();
			lens_center.applyMatrix4(joint.matrix);
			lens_normal.transformDirection(joint.matrix);
			joint = joint.parent;
		}
		head = joint;
	});

	// ---- the hood's two flaps are its eyelids; the clip blinks them near the end
	const lids = ['lense_hood-_bottom_flap_68', 'lense_hood-_top_flap_69'].flatMap(
		(name) => {
			const node = gltf.scene.getObjectByName(name);
			return node ? [{ node, shut: new Quaternion() }] : [];
		},
	);
	pose(BLINK_AT_S, 0, 0);
	for (const { node, shut } of lids) shut.copy(node.quaternion);
	pose(transform_s, 0, 0);
	idle = createRobotIdle({ root: gltf.scene, head, lids });
	/** The barrel behind the lens. It isn't attached to the hood, so it is carried. */
	const barrel = gltf.scene.getObjectByName('body-_far_front004_37');
	for (const node of [...idle.joints, ...(barrel ? [barrel] : [])])
		posed.push({
			node,
			position: node.position.clone(),
			quaternion: node.quaternion.clone(),
		});

	/** Everything the lens rings do once they are wheels. `at` is where each last stood. */
	const wheels = idle.wheels.map((node) => ({
		node,
		rolled: 0,
		at: undefined as Vector3 | undefined,
	}));

	// ---- smoke
	const smoke_texture = smokeTexture();
	textures.push(smoke_texture);
	const puffs = Array.from({ length: SMOKE_PUFFS }, (_, i) => {
		const sprite = new Sprite(
			new SpriteMaterial({
				map: smoke_texture,
				transparent: true,
				depthWrite: false,
				opacity: 0,
				color: 0x9a9cb4,
			}),
		);
		smoke_group.add(sprite);
		return { sprite, offset: i / SMOKE_PUFFS, sway: Math.sin(i * 12.9898) };
	});
	/** 0–1: how hard it is smoking. */
	let smoke = 0;

	// ---- state
	let progress = 0;
	let holding = false;
	let visible = false;
	let destroyed = false;
	let frame = 0;
	let last = 0;
	let clock = 0;

	/** Seconds into the transformation. */
	let unfold = 0;
	let exposure = 0;
	let reported_exposure = -1;
	let overheat_weight = 0;
	let mood: RobotMood | undefined;
	/** Set while the burn-out plays: seconds since the lights won. */
	let burnt: number | undefined;
	let burnt_from = 0;

	let spin = 0;
	let spin_speed = 0;
	let tilt = 0;
	let tilt_target = 0;
	let dragging: number | undefined;
	let drag_x = 0;
	let drag_y = 0;

	/** Pointer in canvas space, −1 to 1, when there is one to look at. */
	let look: { x: number; y: number } | undefined;
	let looked_at = -Infinity;
	/** 0–1: how much it is left to its own devices. */
	let idling = 0;
	const gaze = new Quaternion();

	const setMood = (next: RobotMood) => {
		if (next === mood) return;
		mood = next;
		onMood(next);
	};

	// ---- scratch
	const head_position = new Vector3();
	const head_forward = new Vector3();
	const wanted = new Vector3();
	const turn = new Quaternion();
	const head_world = new Quaternion();
	const parent_world = new Quaternion();
	const NO_TURN = new Quaternion();
	const carried = new Matrix4();
	const to_barrel = new Matrix4();
	const axle = new Vector3();
	const ground = new Vector3();

	/**
	 * Turns each wheel by the distance it has just covered. The clips only say where
	 * the wheels are, so scrolling back, dragging, idling and overheating all roll.
	 */
	function rollWheels(dt: number) {
		for (const wheel of wheels) {
			const { node, at } = wheel;
			node.updateWorldMatrix(true, false);
			axle.setFromMatrixColumn(node.matrixWorld, 1).normalize();
			ground.setFromMatrixPosition(node.matrixWorld);
			const height = ground.y - WHEEL_RADIUS;
			if (at && height < 0.0015)
				wheel.rolled -=
					((ground.x - at.x) * axle.z - (ground.z - at.z) * axle.x) /
					(Math.hypot(axle.x, axle.z) * WHEEL_RADIUS);
			// Up on the lens again: a ring, which has a right way round.
			else {
				const whole = Math.round(wheel.rolled / (2 * Math.PI)) * 2 * Math.PI;
				wheel.rolled = damp(wheel.rolled, whole, height * 1500, dt);
			}
			wheel.at = (at ?? new Vector3()).copy(ground);
			node.quaternion.multiply(turn.setFromAxisAngle(AXLE, wheel.rolled));
		}
	}

	/** Turns the head after the clip has posed it, so it can look at the pointer. */
	function aimHead(dt: number, strength: number) {
		if (!head?.parent) return;
		gltf.scene.updateWorldMatrix(true, true);
		head.getWorldQuaternion(head_world);
		head_position.copy(lens_center).applyMatrix4(head.matrixWorld);
		head_forward.copy(lens_normal).applyQuaternion(head_world).normalize();

		turn.identity();
		const watching = look && clock - looked_at < ATTENTION_S;
		if ((watching || idle?.glance) && strength > 0.001) {
			if (look && watching) {
				// A point in the air between the robot and the visitor.
				wanted
					.set(look.x, look.y, 0.5)
					.unproject(camera)
					.sub(camera.position)
					.normalize();
				const reach = head_position.distanceTo(camera.position) * 0.72;
				wanted.multiplyScalar(reach).add(camera.position).sub(head_position).normalize();
			} else if (idle?.glance)
				wanted.copy(idle.glance).applyQuaternion(turntable.quaternion).normalize();
			const angle = head_forward.angleTo(wanted);
			// Turned too far away to see the visitor: it gives up and faces forward.
			const interest = 1 - smooth(clamp((angle - 1.5) / 0.7, 0, 1));
			turn.setFromUnitVectors(head_forward, wanted);
			const most = MOST_TURN / Math.max(angle, MOST_TURN);
			turn.slerp(NO_TURN, 1 - most * interest * strength);
		}
		gaze.slerp(turn, 1 - Math.exp(-9 * dt));

		head.parent.getWorldQuaternion(parent_world);
		// world = gaze · old world, written back as a local rotation.
		head.quaternion.copy(parent_world.invert().multiply(gaze).multiply(head_world));

		const rest = posed.find(({ node }) => node === head);
		if (!barrel?.parent || !rest) return;
		// Whatever the head has done since the clip posed it, the barrel does too.
		head.updateMatrix();
		carried
			.compose(rest.position, rest.quaternion, head.scale)
			.premultiply(head.parent.matrixWorld)
			.invert()
			.premultiply(head.matrix)
			.premultiply(to_barrel.copy(head.parent.matrixWorld));
		barrel.updateMatrix();
		barrel.matrix
			.premultiply(barrel.parent.matrixWorld)
			.premultiply(carried)
			.premultiply(to_barrel.copy(barrel.parent.matrixWorld).invert())
			.decompose(barrel.position, barrel.quaternion, barrel.scale);
	}

	function frameCamera() {
		const aspect = (canvas.clientWidth || 1) / (canvas.clientHeight || 1);
		const half = Math.tan((FOV * Math.PI) / 360);
		const distance = Math.max(VIEW_TALL, VIEW_WIDE / aspect) / (2 * half);
		const lift = 0.16 + tilt;
		camera.aspect = aspect;
		camera.position.set(
			0,
			VIEW_MIDDLE + Math.sin(lift) * distance,
			Math.cos(lift) * distance,
		);
		camera.lookAt(0, VIEW_MIDDLE, 0);
		camera.updateProjectionMatrix();
	}

	/** Resolution, turned down a notch when frames run late. */
	let detail = 1;
	function resize() {
		const width = canvas.clientWidth;
		const height = canvas.clientHeight;
		if (!width || !height) return;
		const ratio = Math.min(devicePixelRatio, touch ? 1.75 : 2) * detail;
		renderer.setPixelRatio(ratio);
		renderer.setSize(width, height, false);
		shading.resize(width, height, ratio);
	}

	function step(dt: number) {
		clock += dt;
		const wants = paced(clamp((progress - SCRUB_FROM) / (SCRUB_TO - SCRUB_FROM), 0, 1));

		if (burnt === undefined) {
			unfold = still ? transform_s : damp(unfold, wants * transform_s, 9, dt);
			if (Math.abs(unfold - wants * transform_s) < 0.002) unfold = wants * transform_s;
			const standing = unfold > transform_s * 0.985;
			const pouring = holding && standing;
			exposure = clamp(exposure + (pouring ? dt / HOLD_S : -dt / COOL_S), 0, 1);
			overheat_weight = damp(overheat_weight, exposure > 0 ? 1 : 0, 12, dt);
			setMood(standing ? 'standing' : unfold < 0.05 ? 'folded' : 'moving');
			if (exposure >= 1) {
				burnt = 0;
				burnt_from = overheat_weight;
				holding = false;
				setMood('burnt');
			}
			smoke = damp(smoke, exposure > 0.45 ? (exposure - 0.45) * 1.6 : 0, 2.5, dt);
		} else {
			burnt += dt;
			const fold = clamp((burnt - 0.35) / FOLD_S, 0, 1);
			const wake = clamp((burnt - 0.35 - FOLD_S - REST_S) / transform_s, 0, 1);
			exposure = 1 - smooth(clamp((burnt - 0.2) / 1.5, 0, 1));
			overheat_weight = burnt_from * (1 - smooth(clamp(burnt / 0.7, 0, 1)));
			unfold = wake > 0 ? wake * wants * transform_s : (1 - smooth(fold)) * transform_s;
			smoke = damp(smoke, wake > 0 ? 0 : 1, 1.6, dt);
			// Back under the scroll's control once it has caught up with it.
			if (wake >= 1) burnt = undefined;
		}

		// Burnt out, it goes limp from wherever the lights left it.
		const heat = burnt === undefined ? exposure : 1;
		pose(unfold, smooth(heat) * 0.12 + heat * (overheat_s - 0.12), overheat_weight);

		if (dragging === undefined) {
			spin += spin_speed * dt;
			spin_speed = damp(spin_speed, 0, 2.6, dt);
			tilt_target = damp(tilt_target, 0, 1.5, dt);
		}
		tilt = damp(tilt, tilt_target, 10, dt);
		turntable.rotation.y = spin - 0.32;

		const open = unfold / transform_s;
		frameCamera();
		// The flailing is the film's own; it stops idling and gazing for that.
		const free = smooth(clamp((open - 0.9) / 0.1, 0, 1)) * (1 - overheat_weight);
		if (!still) {
			idling = damp(
				idling,
				mood === 'standing' && !holding ? 1 : 0,
				holding ? 9 : 2.2,
				dt,
			);
			idle?.apply(dt, idling * free);
		}
		rollWheels(dt);
		aimHead(dt, free);

		// One smooth ramp into white, never a flicker.
		const burn = exposure ** 2.2;
		renderer.toneMappingExposure = 1.05 + burn * 11;
		flood.intensity = burn * 9;
		if (screen_material) screen_material.emissiveIntensity = 0.9 + burn * 6;
		if (lens_material) lens_material.emissiveIntensity = 0.9 + burn * 8;
		if (exposure !== reported_exposure) {
			reported_exposure = exposure;
			onExposure(exposure);
		}

		for (const { sprite, offset, sway } of puffs) {
			const life = (clock * 0.28 + offset) % 1;
			const top = mix(0.1, 0.3, open);
			sprite.position.set(
				sway * 0.05 + Math.sin(clock * 0.6 + offset * 9) * 0.025 * life,
				top + life * 0.24,
				0.03 + sway * 0.02,
			);
			sprite.scale.setScalar(0.05 + life * 0.16);
			sprite.material.opacity = smoke * smooth(Math.sin(Math.PI * life)) * 0.34;
			sprite.visible = sprite.material.opacity > 0.004;
		}
	}

	/** Late frames for a second or so: first the mirror image goes, then pixels. */
	let late = 0;
	function keepUp(dt: number) {
		late = clamp(late + (dt > 0.024 ? dt : -dt), 0, 1.2);
		if (late < 1.2) return;
		late = 0;
		if (!simple) {
			simple = true;
			shading.simplify();
		} else if (detail > 0.6) {
			detail -= 0.2;
			resize();
		}
	}
	let simple = false;

	function render(now: number) {
		frame = 0;
		if (destroyed || !visible) return;
		const dt = clamp((now - last) / 1000, 0, 0.05);
		last = now;
		step(dt);
		shading.render(exposure ** 2.2);
		if (dt > 0) keepUp(dt);
		frame = requestAnimationFrame(render);
	}
	function wakeUp() {
		if (destroyed || !visible || frame) return;
		last = performance.now();
		frame = requestAnimationFrame(render);
	}

	// ---- the visitor's hands
	const onDown = (e: PointerEvent) => {
		if (e.button !== 0 || dragging !== undefined) return;
		dragging = e.pointerId;
		drag_x = e.clientX;
		drag_y = e.clientY;
		spin_speed = 0;
		canvas.setPointerCapture(e.pointerId);
		canvas.toggleAttribute('data-grabbing', true);
		onLook(e);
	};
	const onMove = (e: PointerEvent) => {
		if (e.pointerId !== dragging) return;
		const dx = e.clientX - drag_x;
		const dy = e.clientY - drag_y;
		drag_x = e.clientX;
		drag_y = e.clientY;
		const turned = dx * 0.0085;
		spin += turned;
		// A running average of the last few moves, so the release carries on.
		spin_speed = mix(spin_speed, turned * 60, 0.35);
		if (e.pointerType === 'mouse')
			tilt_target = clamp(tilt_target + dy * 0.004, -0.2, 0.7);
	};
	let moved_at = 0;
	const onUp = (e: PointerEvent) => {
		if (e.pointerId !== dragging) return;
		dragging = undefined;
		canvas.toggleAttribute('data-grabbing', false);
		// Held still before letting go: it was placed, not thrown.
		if (performance.now() - moved_at > 90) spin_speed = 0;
		spin_speed = clamp(spin_speed, -9, 9);
		if (e.pointerType !== 'mouse') look = undefined;
	};
	const onLook = (e: PointerEvent) => {
		moved_at = performance.now();
		if (!visible) return;
		looked_at = clock;
		idle?.interrupt();
		const rect = canvas.getBoundingClientRect();
		look = {
			x: clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -2.2, 1.4),
			y: clamp(1 - ((e.clientY - rect.top) / rect.height) * 2, -1.2, 1.2),
		};
	};
	const onGone = () => (look = undefined);
	canvas.addEventListener('pointerdown', onDown);
	canvas.addEventListener('pointermove', onMove);
	canvas.addEventListener('pointerup', onUp);
	canvas.addEventListener('pointercancel', onUp);
	window.addEventListener('pointermove', onLook, { passive: true });
	document.documentElement.addEventListener('pointerleave', onGone);

	const resizer = new ResizeObserver(() => {
		resize();
		// A resized canvas is blank until the next frame draws it.
		if (visible && !destroyed) shading.render(exposure ** 2.2);
	});
	resizer.observe(canvas);
	resize();
	await breather();
	step(0);
	// Compile off the main thread's critical path, so the first frame is not a hitch.
	await shading.compile();

	return {
		setProgress(next) {
			progress = next;
		},
		setHolding(next) {
			holding = next && burnt === undefined;
		},
		setVisible(next) {
			visible = next;
			if (next) {
				video.play().catch(() => {});
				wakeUp();
			} else {
				video.pause();
				holding = false;
			}
		},
		destroy() {
			destroyed = true;
			cancelAnimationFrame(frame);
			resizer.disconnect();
			canvas.removeEventListener('pointerdown', onDown);
			canvas.removeEventListener('pointermove', onMove);
			canvas.removeEventListener('pointerup', onUp);
			canvas.removeEventListener('pointercancel', onUp);
			window.removeEventListener('pointermove', onLook);
			document.documentElement.removeEventListener('pointerleave', onGone);
			video.pause();
			video.removeAttribute('src');
			video.load();
			scene.traverse((node) => {
				if (node instanceof Mesh) {
					node.geometry.dispose();
				}
				if (node instanceof Sprite) node.material.dispose();
			});
			for (const texture of textures) texture.dispose();
			shading.dispose();
			key.dispose();
			renderer.dispose();
			// Phones cap live contexts and are slow to collect dropped ones.
			renderer.forceContextLoss();
		},
	};
}
