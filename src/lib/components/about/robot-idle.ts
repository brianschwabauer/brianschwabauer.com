/**
 * What the Exposure robot does while nobody is telling it to do anything.
 *
 * It has two wheels, so it is never quite still: it balances, and it breathes.
 * On top of that it gets bored, and every few seconds picks something to do, such
 * as looking around, tilting its head or studying a hand. The balance comes from
 * noise and the rest from chance, so there is no loop to notice.
 *
 * Everything is added to the pose the clip left, and joints move on springs, so
 * a gesture can be dropped halfway for the next one.
 */
import { Matrix4, Object3D, Quaternion, Vector3 } from 'three';

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const between = (min: number, max: number) => min + Math.random() * (max - min);
const either = () => (Math.random() < 0.5 ? -1 : 1);

/** Smooth random wandering, −1 to 1, that never repeats. */
function wander() {
	let from = 0;
	let to = between(-1, 1);
	let t = 0;
	return (step: number) => {
		t += step;
		while (t >= 1) {
			t -= 1;
			from = to;
			to = between(-1, 1);
		}
		return from + (to - from) * t * t * (3 - 2 * t);
	};
}

/** A joint's offset from the clip, on a spring. */
class Spring {
	value = 0;
	target = 0;
	#speed = 0;
	constructor(
		readonly stiffness: number,
		/** 1 settles without overshoot; less than 1 wobbles into place. */
		readonly damping: number,
	) {}
	step(dt: number) {
		// Small fixed steps: a dropped frame must not make it explode.
		for (let left = dt; left > 0; left -= 1 / 120) {
			const h = Math.min(left, 1 / 120);
			const pull = (this.target - this.value) * this.stiffness;
			this.#speed +=
				(pull - this.#speed * 2 * this.damping * Math.sqrt(this.stiffness)) * h;
			this.value += this.#speed * h;
		}
		return this.value;
	}
}

const ACROSS = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);
const AHEAD = new Vector3(0, 0, 1);

type Side = 'left' | 'right';
type Joint =
	| `${Side}_swing`
	| `${Side}_out`
	| `${Side}_elbow`
	| `${Side}_wrist`
	| 'head_tilt'
	| 'head_nod'
	| 'lean'
	| 'turn'
	| 'roll'
	| 'rise';

export interface RobotIdle {
	/** Every node this moves. Hand them back as the clip left them before posing again. */
	joints: Object3D[];
	/** The two wheels. This only moves them; whoever poses the robot rolls them. */
	wheels: Object3D[];
	/** Where it is looking, as a direction from its head, or nothing in particular. */
	glance: Vector3 | undefined;
	/** `amount` fades the whole performance in and out, 0–1. */
	apply(dt: number, amount: number): void;
	/** Something caught its eye: drop what it was doing. */
	interrupt(): void;
}

export function createRobotIdle(options: {
	/** The model's root. Offsets are worked out in its space: +z is ahead. */
	root: Object3D;
	head: Object3D | undefined;
	/** The hood's flaps, with the turn that shuts each one. */
	lids: { node: Object3D; shut: Quaternion }[];
}): RobotIdle {
	const { root, head, lids } = options;
	const find = (name: string) => {
		const node = root.getObjectByName(name);
		if (!node) throw { status: 500, message: `The robot is missing ${name}` };
		return node;
	};
	const body = find('body_1');
	const wheels = [find('wheels-_zoom001_63'), find('wheels-_focus002_21')];
	const arms = [
		['robot_arm2_41', 'robot_arm8_42', 'robot_arm6_44'],
		['robot_left_arm2_27', 'robot_left_arm8_31', 'robot_left_arm6_33'],
	].map((names) => {
		const [shoulder, elbow, wrist] = names.map(find);
		// Sides are the visitor's, whatever the parts were called in the film.
		const x = placement(elbow, new Matrix4()).elements[12];
		const side: Side = x < placement(body, new Matrix4()).elements[12] ? 'left' : 'right';
		return { shoulder, elbow, wrist, side };
	});

	const springs: Record<Joint, Spring> = {
		left_swing: new Spring(38, 0.62),
		left_out: new Spring(34, 0.7),
		left_elbow: new Spring(46, 0.62),
		left_wrist: new Spring(60, 0.6),
		right_swing: new Spring(38, 0.62),
		right_out: new Spring(34, 0.7),
		right_elbow: new Spring(46, 0.62),
		right_wrist: new Spring(60, 0.6),
		head_tilt: new Spring(70, 0.62),
		head_nod: new Spring(60, 0.7),
		lean: new Spring(30, 0.55),
		turn: new Spring(26, 0.72),
		roll: new Spring(22, 0.7),
		rise: new Spring(40, 0.8),
	};

	// ---- being alive
	const balance_slow = wander();
	const balance_quick = wander();
	const arm_drift = [wander(), wander()];
	const head_drift = wander();
	let breath = Math.random();
	let breath_s = 3.8;
	let breath_depth = 1;

	// ---- blinking
	let next_blink = between(0.8, 2.5);
	let blink: number | undefined;
	let blink_again = false;
	const BLINK_S = 0.24;

	// ---- getting bored
	const rest = () => {
		for (const joint of Object.keys(springs) as Joint[]) springs[joint].target = 0;
		idle.glance = undefined;
	};
	const look = (x: number, y: number) => (idle.glance = new Vector3(x, y, 1).normalize());
	/** Each sets targets and answers how long to hold them, in seconds. */
	const GESTURES: Record<string, () => number> = {
		glance() {
			look(either() * between(0.35, 1), between(-0.25, 0.4));
			springs.turn.target = Math.sign(idle.glance?.x ?? 0) * between(0, 0.08);
			return between(0.9, 2.4);
		},
		both_ways() {
			const side = either();
			look(side * between(0.6, 1.1), between(-0.1, 0.25));
			after(between(0.8, 1.4), () => look(-side * between(0.5, 1), between(-0.15, 0.2)));
			return between(2, 3);
		},
		puzzled() {
			const side = either();
			springs.head_tilt.target = side * between(0.16, 0.3);
			springs.lean.target = between(0.01, 0.04);
			look(0, between(-0.05, 0.1));
			return between(1, 2.2);
		},
		study_hand() {
			const side: Side = Math.random() < 0.5 ? 'left' : 'right';
			const way = side === 'left' ? -1 : 1;
			springs[`${side}_swing`].target = -between(0.45, 0.7);
			springs[`${side}_elbow`].target = -between(0.5, 0.8);
			look(way * 0.55, -0.62);
			const turn = between(0.4, 0.8);
			after(0.6, () => (springs[`${side}_wrist`].target = turn));
			after(1.3, () => (springs[`${side}_wrist`].target = -turn * 0.7));
			return between(2.2, 3.2);
		},
		shift() {
			springs.turn.target = either() * between(0.06, 0.13);
			springs.roll.target = between(-0.012, 0.014);
			springs.left_swing.target = between(-0.16, 0.12);
			springs.right_swing.target = between(-0.16, 0.12);
			return between(1.6, 3.4);
		},
		stretch() {
			springs.left_out.target = springs.right_out.target = between(0.16, 0.3);
			springs.rise.target = 0.004;
			springs.lean.target = -0.05;
			springs.head_nod.target = -0.14;
			after(0.7, () => (blink = 0));
			return between(0.9, 1.4);
		},
		slump() {
			springs.head_nod.target = between(0.14, 0.24);
			springs.lean.target = 0.05;
			springs.left_swing.target = springs.right_swing.target = -between(0.05, 0.14);
			springs.rise.target = -0.0025;
			return between(1.3, 2.2);
		},
		flex() {
			const side: Side = Math.random() < 0.5 ? 'left' : 'right';
			const turn = either() * between(0.3, 0.6);
			springs[`${side}_wrist`].target = turn;
			after(0.35, () => (springs[`${side}_wrist`].target = -turn));
			springs[`${side}_elbow`].target = -between(0.1, 0.3);
			return between(0.8, 1.2);
		},
	};
	const recent: string[] = [];
	let queue: { at: number; act: () => void }[] = [];
	let clock = 0;
	let next_gesture = between(1.2, 2.4);
	let resting = true;
	const after = (seconds: number, act: () => void) =>
		queue.push({ at: clock + seconds, act });

	function choose() {
		const fresh = Object.keys(GESTURES).filter((name) => !recent.includes(name));
		const name = fresh[Math.floor(Math.random() * fresh.length)];
		recent.push(name);
		if (recent.length > 3) recent.shift();
		return GESTURES[name]();
	}

	// ---- scratch
	const turn = new Quaternion();
	const parent_turn = new Quaternion();
	const matrix = new Matrix4();
	const parent_matrix = new Matrix4();
	const moved = new Matrix4();
	const step_matrix = new Matrix4();
	const axle = new Vector3();
	const scale = new Vector3();

	/** A node's placement within the model. */
	function placement(node: Object3D | null, into: Matrix4) {
		into.identity();
		for (let at = node; at && at !== root; at = at.parent) {
			at.updateMatrix();
			into.premultiply(at.matrix);
		}
		return into;
	}
	/** Turns a joint about one of the model's own axes, wherever its parents are. */
	function bend(node: Object3D, axis: Vector3, angle: number) {
		if (Math.abs(angle) < 1e-5) return;
		parent_turn.setFromRotationMatrix(placement(node.parent, parent_matrix));
		turn.setFromAxisAngle(axis, angle).multiply(parent_turn);
		node.quaternion.premultiply(parent_turn.invert().multiply(turn));
	}

	const idle: RobotIdle = {
		joints: [
			body,
			...wheels,
			...arms.flatMap(({ shoulder, elbow, wrist }) => [shoulder, elbow, wrist]),
			...lids.map(({ node }) => node),
			...(head ? [head] : []),
		],
		wheels,
		glance: undefined,
		interrupt() {
			if (resting) return;
			queue = [];
			rest();
			resting = true;
			next_gesture = between(1.5, 3.5);
		},
		apply(dt, amount) {
			clock += dt;
			if (amount > 0.6) {
				for (const { act } of queue.filter(({ at }) => at <= clock)) act();
				queue = queue.filter(({ at }) => at > clock);
				next_gesture -= dt;
				if (next_gesture <= 0) {
					if (resting) next_gesture = choose();
					else {
						rest();
						// Sometimes it goes straight on to something else, sometimes it waits.
						next_gesture = Math.random() < 0.25 ? 0.15 : between(1.4, 5.5);
					}
					resting = !resting;
				}
				next_blink -= dt;
				if (next_blink <= 0 && blink === undefined) {
					blink = 0;
					blink_again = Math.random() < 0.22;
					next_blink = between(1.8, 6.5);
				}
			} else if (!resting) idle.interrupt();

			for (const spring of Object.values(springs)) spring.step(dt);
			breath += dt / breath_s;
			if (breath >= 1) {
				breath -= 1;
				breath_s = between(3.1, 4.7);
				breath_depth = between(0.7, 1.25);
			}
			// In a little quicker than out, and a pause at the bottom.
			const filled =
				breath < 0.4
					? 0.5 - 0.5 * Math.cos((breath / 0.4) * Math.PI)
					: 0.5 + 0.5 * Math.cos(clamp((breath - 0.4) / 0.48, 0, 1) * Math.PI);
			const air = (filled - 0.35) * breath_depth;
			const sway = balance_slow(dt * 0.42) * 0.7 + balance_quick(dt * 1.15) * 0.3;
			const drift = [arm_drift[0](dt * 0.3), arm_drift[1](dt * 0.26)];
			const nod = head_drift(dt * 0.35);
			if (blink !== undefined) {
				blink += dt / BLINK_S;
				if (blink >= 1) {
					blink = blink_again ? -0.35 : undefined;
					blink_again = false;
				}
			}
			if (amount < 0.001) return;

			// ---- the wheels drive under it and the body leans the other way
			const travel = (sway * 0.007 + springs.roll.value) * amount;
			const lean = (sway * -0.03 + air * -0.014 + springs.lean.value) * amount;
			const rise = (air * 0.0028 + springs.rise.value) * amount;
			const heading = springs.turn.value * amount;
			const parked = wheels.map((wheel) => placement(wheel, new Matrix4()));
			axle.set(0, 0, 0);
			for (const each of parked) {
				axle.x += each.elements[12] / 2;
				axle.y += each.elements[13] / 2;
				axle.z += each.elements[14] / 2;
			}
			// Across the floor: about the point between the wheels.
			const ride = new Matrix4()
				.makeTranslation(axle.x, 0, axle.z + travel)
				.multiply(step_matrix.makeRotationY(heading))
				.multiply(matrix.makeTranslation(-axle.x, 0, -axle.z));
			placement(body, moved);
			moved
				.premultiply(matrix.makeTranslation(-axle.x, -axle.y, -axle.z))
				.premultiply(matrix.makeRotationX(lean))
				.premultiply(matrix.makeTranslation(axle.x, axle.y + rise, axle.z))
				.premultiply(ride);
			moved
				.premultiply(placement(body.parent, parent_matrix).invert())
				.decompose(body.position, body.quaternion, scale);
			for (const [i, wheel] of wheels.entries())
				parked[i]
					.premultiply(ride)
					.premultiply(placement(wheel.parent, parent_matrix).invert())
					.decompose(wheel.position, wheel.quaternion, scale);

			// ---- the arms hang from the shoulders, so they answer the lean late
			for (const [i, { shoulder, elbow, wrist, side }] of arms.entries()) {
				const way = side === 'left' ? -1 : 1;
				const swing =
					drift[i] * 0.05 - lean * 0.9 + springs[`${side}_swing`].value * amount;
				const out = air * 0.055 + drift[i] * 0.02 + springs[`${side}_out`].value;
				bend(shoulder, ACROSS, swing * (amount < 1 ? amount : 1));
				bend(shoulder, AHEAD, way * out * amount);
				bend(elbow, ACROSS, (drift[i] * -0.06 + springs[`${side}_elbow`].value) * amount);
				bend(wrist, UP, (drift[1 - i] * 0.08 + springs[`${side}_wrist`].value) * amount);
			}

			if (head) {
				// It keeps its eye level while the body tips under it.
				bend(head, ACROSS, (nod * 0.025 + springs.head_nod.value) * amount - lean * 0.8);
				bend(head, AHEAD, springs.head_tilt.value * amount);
			}
			const shut =
				blink === undefined || blink < 0 ? 0 : Math.sin(blink * Math.PI) ** 0.7;
			if (shut > 0)
				for (const { node, shut: closed } of lids)
					node.quaternion.slerp(closed, shut * amount);
		},
	};
	return idle;
}
