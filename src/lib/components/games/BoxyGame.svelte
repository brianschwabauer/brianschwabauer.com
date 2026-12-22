<script lang="ts">
	import { untrack } from 'svelte';
	import { Button } from '@delightstack/components/actions';
	import { confetti } from '@delightstack/components/feedback';
	import { ripple } from '@delightstack/utilities';
	import {
		ARENA_H,
		ARENA_W,
		CORNER,
		MAX_SQUARES,
		Run,
		TICKS_PER_SECOND,
		type Ball,
		type Debut,
		type Square,
		type Trick,
		type Twist,
	} from '#lib/games/boxy.ts';
	import {
		DAY,
		drawBall,
		drawSquare,
		faceColor,
		PLACES,
		type Mood,
		type Place,
	} from '#lib/games/boxy-art.ts';
	import { Sound } from '#lib/games/boxy-sound.ts';
	import BoxyDrift from './BoxyDrift.svelte';

	/**
	 * Boxy McSquares, playable. The rules live in `#lib/games/boxy.ts`; this
	 * draws them, feeds them taps, plays the sounds and keeps the best score.
	 */

	let {
		more,
		autostart = false,
		onclose,
	}: {
		/** A link to the game's story, shown while nobody's playing. */
		more?: { href: string; label: string };
		/** Skip the title screen: Play was already pressed. */
		autostart?: boolean;
		/** Set when the game is over another page: leaves it. */
		onclose?: () => void;
	} = $props();

	const STORE_KEY = 'boxy-mcsquares';
	const TICK_MS = 1000 / TICKS_PER_SECOND;
	/** Most ticks run to catch up after a stall. */
	const MAX_CATCH_UP = 12;
	/** The full arena stays on screen this long before the score covers it. */
	const OVER_DELAY_MS = 1100;
	const POP_MS = 240;
	const SHAKE_MS = 320;
	const SHOCK_MS = 650;
	const HOP_MS = 260;
	const SQUASH_MS = 170;
	const LAUGH_MS = 1000;
	const EXIT_MS = 700;
	const ENTRANCE_TICKS = 24;
	/** After a pause the pile is back this long before it moves. A tap ends the wait. */
	const RESUME_MS = 700;
	/** Faces give the answer away until this wave; then you're on your own. */
	const POKER_FACES_FROM = 4;
	/** Everyone panics when this few squares fit. */
	const DANGER_ROOM = 6;

	/** Said the first time you ever reach that wave. */
	const DEBUT_LINES: Record<Debut, { title: string; text: string }> = {
		grin: { title: 'Big Grin', text: 'Splits in two when you tap him.' },
		shades: { title: 'Shades', text: 'Climbs back on top of the pile.' },
		scaredy: { title: 'Scaredy', text: 'Bolts when you rescue a neighbor.' },
		boss: { title: 'Dr. Curvy', text: 'He chases your taps. Don’t hit him!' },
		crew: { title: 'Dr. Curvy’s crew', text: 'Don’t tap the circles.' },
	};
	const TWIST_NAMES: Record<Twist, string> = {
		tiny: 'Tiny McSquares!',
		giants: 'Giants!',
		conga: 'Conga line!',
		gravity: 'Gravity!',
		big: 'Big Boxy!',
		whirl: 'Whirlpool!',
	};
	const TRICK_LINES: Record<Trick, string> = {
		chase: 'And he’s after your finger.',
		decoys: 'And he brought fakes.',
		bounce: 'And he’s bouncing off the walls.',
	};

	let canvas = $state<HTMLCanvasElement>();
	let clock_bar = $state<HTMLDivElement>();
	let streak_bar = $state<HTMLSpanElement>();
	let menu = $state<HTMLDivElement>();
	let corner = $state<HTMLDivElement>();

	let status = $state<'ready' | 'playing' | 'paused' | 'over'>('ready');
	let show_result = $state(false);
	let new_best = $state(false);
	let best = $state(0);
	let muted = $state(false);
	/** The furthest wave ever reached: everyone up to there has been introduced. */
	let seen = 0;
	let place = $state.raw<Place>(DAY);
	/** Where the run goes next, last first. */
	let route: Place[] = [];

	// The run's numbers, copied out after each frame for the page to show.
	let score = $state(0);
	let rescued = $state(0);
	let wave = $state(1);
	let pile = $state(0);
	let multiplier = $state(1);
	let best_streak = $state(0);
	/** The heap's at the bottom, where the multiplier usually sits. */
	let heaped = $state(false);

	interface Banner {
		title: string;
		text?: string;
		/** How long it stays, in milliseconds. */
		ms: number;
	}
	let banner = $state.raw<Banner | null>(null);
	let banner_timer: ReturnType<typeof setTimeout> | undefined;

	const sound = new Sound();
	let run: Run | null = null;
	let over_timer: ReturnType<typeof setTimeout> | undefined;
	let calm = false;
	/** When the pile starts moving again, in performance.now() milliseconds. */
	let moves_at = 0;

	// What's still animating after the rules have moved on. Times are
	// performance.now() milliseconds.
	interface Chunk {
		x: number;
		y: number;
		vx: number;
		vy: number;
		size: number;
	}
	interface Label {
		text: string;
		x: number;
		y: number;
		at: number;
		size: number;
		color: string;
	}
	let pops: { square: Square; at: number; chunks: Chunk[] }[] = [];
	let labels: Label[] = [];
	let rings: { x: number; y: number; at: number }[] = [];
	let exits: { ball: Ball; at: number }[] = [];
	let shakes = new Map<number, number>();
	let outlines = new Map<number, number>();
	let hops = new Map<number, number>();
	let laughed_at = -Infinity;
	let jolted_at = -Infinity;
	/** What everyone's eyes follow, and where they've got to. */
	const gaze = { x: ARENA_W / 2, y: ARENA_H / 2, to_x: ARENA_W / 2, to_y: ARENA_H / 2 };

	const covered = $derived(
		status === 'ready' || status === 'paused' || (status === 'over' && show_result),
	);

	function deal() {
		run = new Run(crypto.getRandomValues(new Uint32Array(1))[0], seen);
		pops = [];
		labels = [];
		rings = [];
		exits = [];
		shakes = new Map();
		outlines = new Map();
		hops = new Map();
		laughed_at = jolted_at = -Infinity;
		moves_at = 0;
		calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		sync();
	}

	function start() {
		clearTimeout(over_timer);
		show_result = false;
		new_best = false;
		sound.unlock();
		deal();
		// Your first run is on home ground. After that it could start anywhere.
		route = [];
		if (seen === 0) place = DAY;
		else travel();
		status = 'playing';
		// On its own page there's more below.
		if (!onclose) scrollTo({ top: 0, behavior: 'instant' });
		if (best === 0) {
			say({
				title: 'Dr. Curvy trapped the McSquares!',
				text: 'Tap any square nothing is covering.',
				ms: 6000,
			});
		} else {
			announceWave();
		}
	}

	/** On to the next place, in a new order each time around. */
	function travel() {
		if (route.length === 0) {
			const others = PLACES.filter((p) => p !== place);
			for (let i = others.length - 1; i > 0; i--) {
				const j = Math.floor(Math.random() * (i + 1));
				[others[i], others[j]] = [others[j], others[i]];
			}
			route = others;
		}
		place = route.pop() ?? DAY;
	}

	function pause() {
		if (status === 'playing') status = 'paused';
	}

	function resume() {
		sound.unlock();
		moves_at = performance.now() + RESUME_MS;
		status = 'playing';
	}

	function finish() {
		if (!run) return;
		status = 'over';
		say(null);
		sound.over();
		const beaten = run.score > best;
		const first = best === 0;
		if (beaten) {
			new_best = true;
			best = run.score;
			save();
		}
		over_timer = setTimeout(() => {
			show_result = true;
			// Beating a real score of your own is the one thing worth confetti.
			if (beaten && !first && !calm) confetti.burst();
		}, OVER_DELAY_MS);
	}

	function save() {
		try {
			localStorage.setItem(STORE_KEY, JSON.stringify({ best, muted, seen }));
		} catch {
			// Storage is blocked: the best lasts until the page closes.
		}
	}

	function toggleSound() {
		muted = !muted;
		sound.muted = muted;
		save();
		if (!muted) {
			sound.unlock();
			sound.rescue(3);
		}
	}

	function say(next: Banner | null) {
		clearTimeout(banner_timer);
		banner = next;
		if (next) banner_timer = setTimeout(() => (banner = null), next.ms);
	}

	function announceWave() {
		if (!run) return;
		const { debut, boss, twist, trick } = run.settings;
		if (debut) say({ ...DEBUT_LINES[debut], ms: 3000 });
		else if (boss)
			say({ title: 'Dr. Curvy’s back!', text: TRICK_LINES[trick], ms: 2200 });
		else if (twist) say({ title: TWIST_NAMES[twist], ms: 1500 });
		else say({ title: `Wave ${run.wave}`, ms: 900 });
	}

	function sync() {
		if (!run) return;
		score = run.score;
		rescued = run.rescued;
		wave = run.wave;
		pile = run.squares.length;
		multiplier = run.multiplier;
		best_streak = run.best_streak;
		heaped = run.settings.twist === 'gravity';
	}

	function arenaPoint(e: PointerEvent, el: HTMLCanvasElement) {
		const rect = el.getBoundingClientRect();
		return {
			x: ((e.clientX - rect.left) / rect.width) * ARENA_W,
			y: ((e.clientY - rect.top) / rect.height) * ARENA_H,
		};
	}

	function look(e: PointerEvent) {
		if (!canvas) return;
		const point = arenaPoint(e, canvas);
		gaze.to_x = point.x;
		gaze.to_y = point.y;
	}

	function tap(e: PointerEvent) {
		if (status !== 'playing' || !run || !canvas) return;
		if (e.pointerType === 'mouse' && e.button !== 0) return;
		look(e);
		moves_at = 0;
		const { x, y } = arenaPoint(e, canvas);
		run.tap(x, y);
		drainEvents(x, y);
	}

	/** `x`, `y`: the tap that caused them, for the labels that belong to it. */
	function drainEvents(x = ARENA_W / 2, y = ARENA_H / 2) {
		if (!run) return;
		const now = performance.now();
		const events = run.events;
		run.events = [];
		let blasted = 0;
		for (const event of events) {
			if (event.type === 'rescue') {
				popSquare(event.square, now, event.points);
				sound.rescue(event.streak + blasted, blasted * 0.045);
				if (event.blast) blasted++;
				if (best === 0 && run.rescued === 4 && run.wave === 1) say(null);
			} else if (event.type === 'split') {
				sound.split();
			} else if (event.type === 'climb') {
				hops.set(event.square.id, now);
				if (status === 'playing') sound.climb();
			} else if (event.type === 'blast') {
				rings.push({ x: event.x, y: event.y, at: now });
				jolted_at = now;
				sound.blast();
				addLabel('Blast!', event.x, event.y - 90, now, 120, '#fff');
			} else if (event.type === 'miss') {
				if (event.square) shakes.set(event.square.id, now);
				for (const s of event.covered_by) outlines.set(s.id, now);
				if (event.ball) {
					laughed_at = now;
					sound.laugh();
				}
				sound.miss();
				if (!event.free) {
					jolted_at = now;
					laughed_at = now;
					addLabel('+2', x, y - 60, now, 100, 'oklch(0.72 0.2 25)');
				}
			} else if (event.type === 'late') {
				if (status === 'playing') sound.late();
			} else if (event.type === 'cleared') {
				const boss = event.balls.some((ball) => ball.boss);
				for (const ball of event.balls) exits.push({ ball, at: now });
				if (boss) {
					sound.bossBeaten();
					// That's this place freed.
					travel();
				} else sound.cleared(event.perfect);
				const bonus = `+${count(event.bonus)}`;
				say({
					title: boss
						? 'Dr. Curvy got away!'
						: event.skips
							? 'Too easy!'
							: event.perfect
								? 'Perfect!'
								: 'Cleared!',
					text: event.skips ? `${bonus} · Skipping wave ${run.wave + 1}` : bonus,
					ms: 1100,
				});
			} else if (event.type === 'wave') {
				announceWave();
				if (run.wave > seen) {
					seen = run.wave;
					save();
				}
				if (run.settings.boss) sound.boss();
			} else {
				finish();
			}
		}
		sync();
	}

	function addLabel(
		text: string,
		x: number,
		y: number,
		at: number,
		size: number,
		color: string,
	) {
		// Kept clear of the edges, where half of it would be cut off.
		const reach = text.length * size * 0.3;
		labels.push({
			text,
			x: Math.min(Math.max(x, reach), ARENA_W - reach),
			y: Math.max(y, size * 1.6),
			at,
			size,
			color,
		});
	}

	function popSquare(square: Square, at: number, points: number) {
		const { size } = square;
		const chunks: Chunk[] = [];
		for (let i = 0; i < (calm ? 0 : 12); i++) {
			const angle = Math.random() * Math.PI * 2;
			const speed = size * (1.5 + Math.random() * 3);
			chunks.push({
				x: Math.cos(angle) * size * 0.25,
				y: Math.sin(angle) * size * 0.25,
				vx: Math.cos(angle) * speed,
				vy: Math.sin(angle) * speed,
				size: size * (0.08 + Math.random() * 0.1),
			});
		}
		pops.push({ square, at, chunks });
		addLabel(`+${points}`, square.x, square.y, at, 64, '#fff');
	}

	/** Back-out: overshoots, then settles at 1. */
	function backOut(t: number) {
		const k = t - 1;
		return 1 + 2.70158 * k * k * k + 1.70158 * k * k;
	}

	/** 0 to 1 and back over `ms`; 0 when it isn't happening. */
	function pulse(at: number | undefined, now: number, ms: number) {
		const t = (now - (at ?? -Infinity)) / ms;
		return t < 0 || t >= 1 ? 0 : Math.sin(t * Math.PI);
	}

	function moodOf(s: Square, now: number, danger: boolean): Mood {
		if (!run) return 'calm';
		if (now - (shakes.get(s.id) ?? -Infinity) < SHOCK_MS) return 'shocked';
		if (danger || run.over) return 'worried';
		if (run.wave >= POKER_FACES_FROM) return 'calm';
		return s.last_open === run.tick ? 'hopeful' : 'worried';
	}

	/** `blend` is how far between the last two ticks this frame falls, 0 to 1. */
	function draw(ctx: CanvasRenderingContext2D, now: number, blend: number) {
		if (!run) return;
		const scale = ctx.canvas.width / ARENA_W;
		ctx.setTransform(scale, 0, 0, ctx.canvas.height / ARENA_H, 0, 0);
		ctx.clearRect(0, 0, ARENA_W, ARENA_H);
		const jolt = calm ? 0 : Math.max(1 - (now - jolted_at) / 260, 0);
		if (jolt > 0)
			ctx.translate(Math.sin(now / 11) * 11 * jolt, Math.cos(now / 13) * 9 * jolt);

		gaze.x += (gaze.to_x - gaze.x) * 0.25;
		gaze.y += (gaze.to_y - gaze.y) * 0.25;
		const danger = run.squares.length >= MAX_SQUARES - DANGER_ROOM;

		for (const s of run.squares) {
			let x = s.prev_x + (s.x - s.prev_x) * blend;
			const y = s.prev_y + (s.y - s.prev_y) * blend;
			const age = (run.tick - s.born + blend) / ENTRANCE_TICKS;
			let scale_x = age >= 1 ? 1 : Math.max(backOut(age), 0);
			let scale_y = scale_x;

			if (!calm) {
				const shaken = now - (shakes.get(s.id) ?? -Infinity);
				if (shaken < SHAKE_MS) x += Math.sin(shaken / 18) * 16 * (1 - shaken / SHAKE_MS);

				const hop = pulse(hops.get(s.id), now, HOP_MS) * 0.16;
				scale_x += hop;
				scale_y += hop;

				const bumped = ((run.tick - s.bumped + blend) * TICK_MS) / SQUASH_MS;
				const squash = bumped < 1 ? Math.sin(Math.max(bumped, 0) * Math.PI) * 0.09 : 0;
				scale_x *= 1 + (s.bumped_sideways ? -squash : squash);
				scale_y *= 1 + (s.bumped_sideways ? squash : -squash);
			}

			const dx = gaze.x - x;
			const dy = gaze.y - y;
			const distance = Math.max(Math.hypot(dx, dy), s.size * 0.7);
			drawSquare(
				ctx,
				s,
				{
					mood: moodOf(s, now, danger),
					look_x: dx / distance,
					look_y: dy / distance,
					blink: (now + s.id * 791) % 3700 < 130,
				},
				{
					x,
					y,
					scale_x,
					scale_y,
					outline:
						now - (outlines.get(s.id) ?? -Infinity) < SHOCK_MS ? '#fff' : undefined,
					now,
					place,
				},
			);
		}

		for (const ball of run.balls) {
			const x = ball.prev_x + (ball.x - ball.prev_x) * blend;
			const y = ball.prev_y + (ball.y - ball.prev_y) * blend;
			const distance = Math.max(Math.hypot(gaze.x - x, gaze.y - y), ball.radius);
			const laughing = now - laughed_at < LAUGH_MS;
			drawBall(ctx, ball, {
				x,
				y:
					y +
					(laughing && !calm && (ball.boss || ball.decoy) ? Math.sin(now / 38) * 7 : 0),
				scale: 1,
				roll: calm ? 0 : x / ball.radius,
				look_x: (gaze.x - x) / distance,
				look_y: (gaze.y - y) / distance,
				laughing,
			});
		}

		exits = exits.filter((exit) => now - exit.at < EXIT_MS);
		for (const { ball, at } of exits) {
			// Let down like a balloon, spinning off the top.
			const t = (now - at) / EXIT_MS;
			ctx.save();
			ctx.translate(ball.x, ball.y - (calm ? 0 : t * t * 900));
			if (!calm) ctx.rotate(t * t * 9);
			ctx.globalAlpha = 1 - t * t;
			drawBall(ctx, ball, {
				x: 0,
				y: 0,
				scale: 1 - t * 0.85,
				roll: 0,
				look_x: 0,
				look_y: 1,
				laughing: false,
			});
			ctx.restore();
		}

		for (const ring of rings) {
			const t = Math.min((now - ring.at) / 420, 1);
			ctx.beginPath();
			ctx.arc(ring.x, ring.y, 60 + (1 - (1 - t) ** 3) * 900, 0, Math.PI * 2);
			ctx.lineWidth = 50 * (1 - t);
			ctx.strokeStyle = `rgb(255 255 255 / ${0.85 * (1 - t)})`;
			if (t < 1) ctx.stroke();
		}
		rings = rings.filter((ring) => now - ring.at < 420);

		pops = pops.filter((pop) => now - pop.at < POP_MS * 2);
		for (const { square, at, chunks } of pops) {
			const t = (now - at) / POP_MS;
			if (t < 1) {
				// A happy swell, then gone.
				const swell = t < 0.4 ? 1 + t * 0.4 : 1.16 * (1 - ((t - 0.4) / 0.6) ** 2);
				drawSquare(
					ctx,
					square,
					{ mood: 'joy', look_x: 0, look_y: 0, blink: false },
					{ x: square.x, y: square.y, scale_x: swell, scale_y: swell, now, place },
				);
			}
			const seconds = (now - at) / 1000;
			ctx.globalAlpha = Math.max(1 - t / 2, 0);
			ctx.fillStyle = faceColor(square, place);
			for (const c of chunks) {
				ctx.beginPath();
				ctx.roundRect(
					square.x + c.x + c.vx * seconds - c.size / 2,
					square.y + c.y + c.vy * seconds - c.size / 2,
					c.size,
					c.size,
					c.size * CORNER,
				);
				ctx.fill();
			}
			ctx.globalAlpha = 1;
		}

		labels = labels.filter((label) => now - label.at < 700);
		ctx.textAlign = 'center';
		ctx.lineJoin = 'round';
		for (const label of labels) {
			const t = (now - label.at) / 700;
			const y = label.y - (calm ? 0 : t * 80);
			ctx.font = `900 ${label.size}px "Nunito Sans", sans-serif`;
			ctx.globalAlpha = 1 - t ** 3;
			ctx.lineWidth = label.size * 0.22;
			ctx.strokeStyle = 'oklch(0.22 0.09 275)';
			ctx.strokeText(label.text, label.x, y);
			ctx.fillStyle = label.color;
			ctx.fillText(label.text, label.x, y);
			ctx.globalAlpha = 1;
		}
	}

	$effect(() => {
		try {
			const stored: unknown = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null');
			if (stored && typeof stored === 'object') {
				if ('best' in stored && typeof stored.best === 'number') best = stored.best;
				if ('seen' in stored && typeof stored.seen === 'number') seen = stored.seen;
				if ('muted' in stored) sound.muted = muted = stored.muted === true;
			}
		} catch {
			// Nothing stored, or storage is blocked.
		}
		if (autostart) untrack(start);
		return () => {
			clearTimeout(over_timer);
			clearTimeout(banner_timer);
			sound.destroy();
			// Leaving in the middle of a run: what it scored still counts.
			if (run && run.score > best) {
				best = run.score;
				save();
			}
		};
	});

	// A swipe that starts beside the arena mustn't scroll the game away.
	$effect(() => {
		if (status !== 'playing') return;
		document.documentElement.style.overflow = 'hidden';
		return () => {
			document.documentElement.style.overflow = '';
		};
	});

	// The frame loop. Ticks only run while playing; drawing carries on until a
	// menu hides the arena, so the last pops finish.
	$effect(() => {
		const el = canvas;
		const ctx = el?.getContext('2d');
		if (!el || !ctx) return;
		let raf = 0;
		let last = performance.now();
		let owed = 0;
		let on_screen = true;
		const frame = (now: number) => {
			raf = requestAnimationFrame(frame);
			const elapsed = now - last;
			last = now;
			if (!run || !on_screen || covered) return;
			if (status === 'playing' && now >= moves_at) {
				owed = Math.min(owed + elapsed, TICK_MS * MAX_CATCH_UP);
				while (owed >= TICK_MS && !run.over) {
					owed -= TICK_MS;
					run.step();
				}
			}
			if (status === 'playing') {
				drainEvents();
				const left = run.pouring ? 1 : run.clock / run.settings.clock;
				if (clock_bar) clock_bar.style.scale = `${Math.max(left, 0)} 1`;
				if (streak_bar) {
					streak_bar.style.scale = `${Math.max(run.streak_left / (1.2 * TICKS_PER_SECOND), 0)} 1`;
				}
			}
			draw(ctx, now, run.over ? 1 : Math.min(owed / TICK_MS, 1));
		};
		raf = requestAnimationFrame(frame);

		const resize = new ResizeObserver(([entry]) => {
			const box = entry.devicePixelContentBoxSize?.[0];
			el.width = box?.inlineSize ?? entry.contentRect.width * devicePixelRatio;
			el.height = box?.blockSize ?? entry.contentRect.height * devicePixelRatio;
		});
		resize.observe(el);
		// Nothing to draw while the visitor is reading below.
		const visible = new IntersectionObserver(
			([entry]) => (on_screen = entry.isIntersecting),
		);
		visible.observe(el);
		return () => {
			cancelAnimationFrame(raf);
			resize.disconnect();
			visible.disconnect();
		};
	});

	if (import.meta.env.DEV) {
		// Read by the browser check: where the squares are, to tap them.
		$effect(() => {
			const debug = window as Window & { __boxy?: () => Run | null };
			debug.__boxy = () => run;
			return () => delete debug.__boxy;
		});
	}

	function onKeydown(e: KeyboardEvent) {
		if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
		if (e.key === 'Escape' || e.key === 'p') {
			if (status === 'playing') pause();
			else if (status === 'paused') resume();
			else if (e.key === 'Escape' && covered) onclose?.();
		} else if (e.key === 'm') {
			toggleSound();
		}
	}

	const count = (n: number) => n.toLocaleString('en-US');
</script>

<svelte:window onblur={pause} onkeydown={onKeydown} />
<svelte:document onvisibilitychange={() => document.hidden && pause()} />

<section
	class="game"
	class:page={!onclose}
	class:covered
	data-place={place.name}
	aria-label="Boxy McSquares">
	<div class="backdrop" aria-hidden="true">
		{#each { length: 9 }, i (i)}<i></i>{/each}
	</div>
	{#key place}
		<div class="flecks" aria-hidden="true">
			{#each { length: 24 }, i (i)}<i style:--n={i}></i>{/each}
		</div>
	{/key}

	{#if onclose}
		<div class="close" bind:this={corner}>
			<Button
				icon
				class="boxy-chunk blue"
				tooltip="Close"
				aria-label="Close"
				onclick={onclose}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="m6 6 12 12M18 6 6 18" />
				</svg>
			</Button>
		</div>
	{/if}

	<header data-md="skip">
		<p class="score">
			<strong>{count(score)}</strong>
			<span>Wave {wave}</span>
		</p>
		<div
			class="pile"
			class:danger={pile >= MAX_SQUARES - DANGER_ROOM}
			role="meter"
			aria-label="Squares in the arena"
			aria-valuemin="0"
			aria-valuemax={MAX_SQUARES}
			aria-valuenow={pile}>
			{#each { length: MAX_SQUARES }, i (i)}
				<i class:filled={i < pile}></i>
			{/each}
		</div>
		<Button
			icon
			class="boxy-chunk blue"
			tooltip="Pause"
			aria-label="Pause"
			disabled={status !== 'playing'}
			onclick={pause}>
			<svg viewBox="0 0 24 24" aria-hidden="true">
				<rect x="5.5" y="4" width="4.5" height="16" rx="1.5" fill="currentColor" />
				<rect x="14" y="4" width="4.5" height="16" rx="1.5" fill="currentColor" />
			</svg>
		</Button>
	</header>

	<div class="clock" aria-hidden="true">
		<div bind:this={clock_bar}></div>
	</div>

	<div class="arena">
		<canvas
			bind:this={canvas}
			aria-label="Game arena. Tap the squares."
			class:full={status === 'over'}
			onpointerdown={tap}
			onpointermove={look}
			oncontextmenu={(e) => e.preventDefault()}>
		</canvas>

		{#if multiplier > 1 && status === 'playing'}
			{#key multiplier}
				<p
					class="multiplier"
					class:raised={heaped}
					data-md="skip"
					style:--heat={multiplier}>
					×{multiplier}
					<span bind:this={streak_bar}></span>
				</p>
			{/key}
		{/if}

		{#if banner && status !== 'paused'}
			{#key banner}
				<p class="banner" data-md="skip" role="status">
					<strong>{banner.title}</strong>
					{#if banner.text}<span>{banner.text}</span>{/if}
				</p>
			{/key}
		{/if}
	</div>

	<BoxyDrift {menu} {corner} {place} />

	{#if covered}
		<div class="menu" class:title={status === 'ready'} bind:this={menu}>
			{#if status === 'ready'}
				<svelte:element this={onclose ? 'h2' : 'h1'} class="logo">
					<img
						src="/games/boxy-mcsquares/logo.svg"
						alt="Boxy McSquares"
						width="1520"
						height="970" />
				</svelte:element>
			{:else if status === 'paused'}
				<h2>Paused</h2>
				<p class="best">{count(score)} · Wave {wave}</p>
			{:else}
				{#if new_best}<p class="new-best">New best!</p>{/if}
				<h2 class="result">{count(score)}</h2>
				<dl>
					<div>
						<dt>Wave</dt>
						<dd>{wave}</dd>
					</div>
					<div>
						<dt>Rescued</dt>
						<dd>{rescued}</dd>
					</div>
					<div>
						<dt>Best streak</dt>
						<dd>{best_streak}</dd>
					</div>
				</dl>
			{/if}

			{#if status === 'paused'}
				<Button class="boxy-chunk big" onclick={resume}>Resume</Button>
			{:else}
				<Button class="boxy-chunk big" onclick={start}>
					{status === 'over' ? 'Play again' : 'Play'}
				</Button>
			{/if}

			{#if best > 0 && status !== 'paused' && !new_best}
				<p class="best">Best {count(best)}</p>
			{/if}

			<div class="extras">
				{#if status === 'paused'}
					<Button
						icon
						class="boxy-chunk orange"
						tooltip="Restart"
						aria-label="Restart"
						onclick={start}>
						<svg viewBox="0 0 24 24" aria-hidden="true">
							<path d="M5 12a7 7 0 1 0 2.4-5.3M7.8 2.8v4.4h4.4" />
						</svg>
					</Button>
				{/if}
				<Button
					icon
					class="boxy-chunk {muted ? 'gray' : 'green'}"
					tooltip={muted ? 'Sound is off' : 'Sound is on'}
					aria-label="Sound"
					active={!muted}
					onclick={toggleSound}>
					<svg viewBox="0 0 24 24" aria-hidden="true">
						<path d="M4 9.5v5h3.5L12 19V5L7.5 9.5z" fill="currentColor" />
						{#if muted}
							<path d="m16 9.5 5 5m0-5-5 5" />
						{:else}
							<path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.3a8 8 0 0 1 0 11.4" />
						{/if}
					</svg>
				</Button>
				{#if !onclose}
					<Button
						icon
						href="/"
						class="boxy-chunk blue"
						tooltip="Brian Schwabauer’s site"
						aria-label="Brian Schwabauer’s site">
						<svg viewBox="0 0 24 24" aria-hidden="true">
							<path d="M4 11.5 12 4.5l8 7M6.5 10v9h11v-9" />
						</svg>
					</Button>
				{/if}
			</div>

			{#if more}
				<a class="more" href={more.href} {@attach ripple()}>
					{more.label}
					<svg viewBox="0 0 24 24" aria-hidden="true">
						<path d={onclose ? 'M5 12h14m-6-6 6 6-6 6' : 'M12 5v14m-6-6 6 6 6-6'} />
					</svg>
				</a>
			{/if}
		</div>
	{/if}
</section>

<style>
	/* No scrollbar: it would come and go with every run, shifting the arena. The
	   link on the title screen says there's more below. */
	:global(html:has(.game.page)) {
		background: #d5e2ff;
		scrollbar-gutter: auto;
		scrollbar-width: none;
	}
	/* What shows past the edge when a phone overscrolls. */
	:global(html:has(.game.page[data-place='night'])) {
		background: #1c2150;
	}
	:global(html:has(.game.page[data-place='candy'])) {
		background: #ffdcee;
	}
	:global(html:has(.game.page[data-place='sea'])) {
		background: #0f6f8c;
	}
	:global(html:has(.game.page[data-place='sunset'])) {
		background: #ffb48a;
	}

	.game {
		/* The arena is as large as the screen allows at 9:16, under the bar. */
		--gutter: var(--space-3);
		--bar: 3.25rem;
		--clock: 8px;
		--gap: var(--space-2);
		--navy: oklch(0.32 0.17 270);
		/* The place: its sky, the words on it, the arena, and the soft shapes. */
		--sky: #d5e2ff;
		--text: var(--navy);
		--pip: oklch(0.6 0.2 268);
		--cheer: oklch(0.52 0.24 325);
		--panel: rgb(255 255 255 / 0.6);
		--width: min(
			100vw - var(--gutter) * 2,
			(100svh - var(--gutter) * 2 - var(--bar) - var(--clock) - var(--gap) * 2) * 9 / 16
		);
		position: relative;
		isolation: isolate;
		overflow: hidden;
		display: grid;
		justify-content: center;
		align-content: center;
		grid-template-columns: var(--width);
		grid-template-rows: var(--bar) var(--clock) auto;
		gap: var(--gap);
		min-height: 100svh;
		padding: var(--gutter);
		background: var(--sky);
		color: var(--text);
		transition:
			background-color 900ms ease,
			color 900ms ease;
		color-scheme: light;
		font-family: 'Nunito Sans', var(--font-sans);
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
	}

	/* Out-of-focus squares, from the 2018 mockups. */
	.backdrop {
		position: absolute;
		inset: 0;
		z-index: -1;

		i {
			position: absolute;
			width: 15rem;
			aspect-ratio: 1;
			border-radius: 3rem;
			background: var(--c);
			filter: blur(18px);
			opacity: 0.9;
			transition: background-color 900ms ease;
			&:nth-child(1) {
				--c: var(--soft-1);
				inset: 4% auto auto 3%;
			}
			&:nth-child(2) {
				--c: var(--soft-2);
				inset: -5% auto auto 62%;
			}
			&:nth-child(3) {
				--c: var(--soft-3);
				inset: 16% auto auto 78%;
			}
			&:nth-child(4) {
				--c: var(--soft-4);
				inset: 24% auto auto 15%;
			}
			&:nth-child(5) {
				--c: var(--soft-5);
				inset: 47% auto auto -4%;
			}
			&:nth-child(6) {
				--c: var(--soft-6);
				inset: 45% auto auto 88%;
			}
			&:nth-child(7) {
				--c: var(--soft-7);
				inset: 66% auto auto 70%;
			}
			&:nth-child(8) {
				--c: var(--soft-8);
				inset: 72% auto auto 8%;
			}
			&:nth-child(9) {
				--c: var(--soft-9);
				inset: 80% auto auto 84%;
			}
		}
	}

	/* What's in the air: stars, sprinkles or bubbles. Square ones. */
	.flecks {
		position: absolute;
		inset: 0;
		z-index: -1;
		overflow: hidden;
		animation: appear 900ms ease;

		i {
			/* Scattered by stepping around the unit square at irrational strides. */
			--x: calc(mod(var(--n) * 0.618 + 0.13, 1) * 100%);
			--y: calc(mod(var(--n) * 0.414 + 0.07, 1) * 100%);
			--size: calc(4px + mod(var(--n) * 7, 5) * 1px);
			display: none;
			position: absolute;
			left: var(--x);
			top: var(--y);
			width: var(--size);
			height: var(--size);
			border-radius: 25%;
		}
	}

	[data-place='night'] .flecks i {
		display: block;
		background: #fff;
		animation: twinkle calc(2.4s + mod(var(--n) * 1.7, 3) * 1s) ease-in-out
			calc(var(--n) * -0.7s) infinite alternate;
	}
	@keyframes twinkle {
		from {
			opacity: 0.85;
		}
		to {
			opacity: 0.2;
		}
	}

	[data-place='candy'] .flecks i {
		display: block;
		width: 22px;
		height: 7px;
		border-radius: 4px;
		background: oklch(0.75 0.15 calc(var(--n) * 137));
		opacity: 0.7;
		rotate: calc(var(--n) * 47deg);
	}

	[data-place='sea'] .flecks i {
		display: block;
		--size: calc(10px + mod(var(--n) * 7, 5) * 5px);
		top: 100%;
		border: 2px solid rgb(255 255 255 / 0.45);
		background: rgb(255 255 255 / 0.1);
		animation: rise calc(11s + mod(var(--n) * 3.7, 9) * 1s) linear calc(var(--n) * -1.9s)
			infinite;
	}
	@keyframes rise {
		to {
			transform: translateY(-110svh) rotate(120deg);
		}
	}

	.game {
		--soft-1: #b6f5c3;
		--soft-2: #ffd9ae;
		--soft-3: #e6b8ff;
		--soft-4: #ffb9b9;
		--soft-5: #b3ecff;
		--soft-6: #fff0a8;
		--soft-7: #b5c4ff;
		--soft-8: #ffbdf0;
		--soft-9: #aef3e8;
	}
	.game[data-place='night'] {
		--sky: #1c2150;
		--text: #e9ecff;
		--pip: oklch(0.76 0.13 262);
		--cheer: oklch(0.82 0.16 340);
		--panel: rgb(255 255 255 / 0.09);
		--soft-1: #2b3a86;
		--soft-2: #3d2a7a;
		--soft-3: #4a2f86;
		--soft-4: #1f4a80;
		--soft-5: #2a2f78;
		--soft-6: #5a2f7c;
		--soft-7: #24418a;
		--soft-8: #46287a;
		--soft-9: #1d5578;
	}
	.game[data-place='candy'] {
		--sky: #ffdcee;
		--text: oklch(0.36 0.17 345);
		--soft-1: #ffb3d9;
		--soft-2: #fff3b8;
		--soft-3: #c9b6ff;
		--soft-4: #ffc9a8;
		--soft-5: #b8f0e0;
		--soft-6: #ffa8c8;
		--soft-7: #fffdf0;
		--soft-8: #b9dcff;
		--soft-9: #ffb8e6;
	}
	.game[data-place='sea'] {
		--sky: #0f6f8c;
		--text: #f0fdff;
		--pip: oklch(0.92 0.11 200);
		--cheer: oklch(0.9 0.15 100);
		--panel: rgb(255 255 255 / 0.16);
		--soft-1: #1b8fa6;
		--soft-2: #0c5a80;
		--soft-3: #2aa79b;
		--soft-4: #0d6b94;
		--soft-5: #23b0a8;
		--soft-6: #0a4d74;
		--soft-7: #168a9c;
		--soft-8: #0e5f86;
		--soft-9: #33bda6;
	}
	.game[data-place='sunset'] {
		--sky: #ffb48a;
		--text: oklch(0.32 0.14 345);
		--panel: rgb(255 255 255 / 0.42);
		--soft-1: #ff8f7a;
		--soft-2: #ffd07a;
		--soft-3: #f57fa0;
		--soft-4: #ffc48a;
		--soft-5: #ff9a66;
		--soft-6: #d873b8;
		--soft-7: #ff7f8a;
		--soft-8: #ffdf94;
		--soft-9: #b56ac0;
	}

	/* A menu has the screen to itself. The game keeps its place underneath, and is
	   back at once when the menu closes. */
	.covered :is(header, .clock, .arena) {
		visibility: hidden;
		opacity: 0;
		transition:
			opacity 200ms ease,
			visibility 200ms;
	}

	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}

	/* At the screen's edge in line with the bar, over the menus too. Pause is at
	   the other end of the bar, so neither gets pressed for the other. */
	.close {
		position: absolute;
		grid-area: 1 / 1 / 2 / 2;
		inset: 0 auto 0 calc(var(--side) * -1);
		z-index: 1;
		display: grid;
		align-items: center;
	}
	/* Where the arena fills the width, the bar starts after the button. */
	.game:not(.page) {
		--side: calc((100vw - var(--gutter) * 2 - var(--width)) / 2);
		header {
			padding-inline-start: max(0px, 3rem + var(--space-3) - var(--side));
		}
	}

	.score {
		display: grid;
		min-width: 5rem;
		margin: 0;
		line-height: 1.1;

		strong {
			font-size: 1.75rem;
			font-weight: 900;
			font-variant-numeric: tabular-nums;
		}
		span {
			font-size: 0.875rem;
			font-weight: 700;
		}
	}

	/* One pip per square the arena can hold. */
	.pile {
		display: grid;
		grid-template-columns: repeat(15, 9px);
		gap: 3px;

		i {
			aspect-ratio: 1;
			border-radius: 2.5px;
			background: oklch(from var(--text) l c h / 0.2);
			transition: background 300ms ease;
		}
		.filled {
			background: var(--pip);
			transition: none;
		}
		&.danger .filled {
			background: oklch(0.6 0.23 25);
		}
	}

	/* On a narrow screen the close button's room comes out of the pile, which gets
	   a third row and, on the smallest phones, smaller pips. */
	@media (max-width: 30rem) {
		.game:not(.page) {
			.pile {
				--pip: clamp(5px, (var(--width) + var(--side) - 16.5rem) / 10 - 2px, 9px);
				grid-template-columns: repeat(10, var(--pip));
				gap: 2px;
			}
			header > :global(.boxy-chunk) {
				flex-shrink: 0;
			}
		}
	}
	@media (max-width: 22rem) {
		.game:not(.page) .score strong {
			font-size: 1.375rem;
		}
	}

	.clock {
		border-radius: var(--radius-full);
		background: oklch(from var(--text) l c h / 0.18);
		overflow: hidden;

		div {
			height: 100%;
			border-radius: inherit;
			background: #d94646;
			transform-origin: left;
		}
	}

	.arena {
		--radius: var(--radius-xl);
		position: relative;
		aspect-ratio: 9 / 16;
		border-radius: var(--radius);
		background: var(--panel);
		overflow: hidden;
		transition: background-color 900ms ease;

		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: calc(var(--radius) * 2);
		}
	}

	canvas {
		display: block;
		width: 100%;
		height: 100%;
		touch-action: none;
		cursor: pointer;
		transition: filter 500ms ease;

		&.full {
			filter: saturate(0.35);
			cursor: default;
		}
	}

	.multiplier {
		--c: oklch(0.6 0.22 calc(300 + var(--heat) * 12));
		position: absolute;
		inset: auto auto var(--space-3) var(--space-3);
		display: grid;
		gap: 4px;
		margin: 0;
		padding: 0.15em 0.5em 0.3em;
		border-radius: var(--radius-lg);
		background: var(--c);
		box-shadow: inset 0 -4px 0 oklch(from var(--c) calc(l - 0.14) c h);
		color: #fff;
		font-size: calc(1.5rem + var(--heat) * 0.1rem);
		font-weight: 900;
		line-height: 1.1;
		pointer-events: none;
		animation: pop 260ms cubic-bezier(0.34, 1.56, 0.64, 1);

		&.raised {
			inset: var(--space-3) auto auto var(--space-3);
		}
		span {
			height: 4px;
			border-radius: 2px;
			background: #fff;
			transform-origin: left;
		}
	}
	@keyframes pop {
		from {
			scale: 0.6;
		}
	}

	.banner {
		position: absolute;
		inset: 3% auto auto 50%;
		translate: -50% 0;
		display: grid;
		gap: 0.1em;
		width: max-content;
		max-width: 88%;
		margin: 0;
		padding: 0.55em 1.1em 0.75em;
		border-radius: var(--radius-xl);
		background: #fff;
		color: var(--navy);
		box-shadow: inset 0 -5px 0 oklch(0.88 0.04 270);
		text-align: center;
		text-wrap: balance;
		pointer-events: none;
		animation: drop 280ms cubic-bezier(0.34, 1.56, 0.64, 1);

		strong {
			font-size: 1.5rem;
			font-weight: 900;
			line-height: 1.15;
		}
		span {
			font-size: 1.0625rem;
			font-weight: 700;
			line-height: 1.3;
		}
	}
	@keyframes drop {
		from {
			translate: -50% -1.5rem;
			opacity: 0;
		}
	}

	.menu {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--space-4);
		/* Reads as centered a little above the true middle. */
		padding: var(--space-4) var(--space-4) 9svh;
		text-align: center;
		animation: appear 160ms cubic-bezier(0.25, 1, 0.5, 1);

		&.title {
			animation: none;
		}
	}
	@keyframes appear {
		from {
			opacity: 0;
		}
	}

	h1,
	h2 {
		margin: 0;
		font-size: 3rem;
		font-weight: 900;
		line-height: 1;
		color: inherit;
	}
	.logo img {
		display: block;
		width: min(30rem, 92vw, 74svh);
		height: auto;
	}
	.result {
		font-size: clamp(4rem, 20vw, 6.5rem);
		font-variant-numeric: tabular-nums;
		letter-spacing: -0.01em;
	}

	.new-best {
		margin: 0 0 calc(var(--space-3) * -1);
		color: var(--cheer);
		font-size: 1.75rem;
		font-weight: 900;
		animation: pop 420ms cubic-bezier(0.34, 1.56, 0.64, 1);
	}
	.best {
		margin: 0;
		font-size: 1.125rem;
		font-weight: 800;
	}

	dl {
		display: flex;
		gap: var(--space-5);
		margin: 0 0 var(--space-2);

		dt {
			font-size: 0.9375rem;
			font-weight: 700;
		}
		dd {
			margin: 0;
			font-size: 1.5rem;
			font-weight: 900;
			line-height: 1.2;
		}
	}

	.extras {
		display: flex;
		gap: var(--space-2);
	}

	.more {
		position: absolute;
		inset: auto 0 var(--space-3);
		width: fit-content;
		margin-inline: auto;
		overflow: hidden;
		display: flex;
		align-items: center;
		gap: 0.4em;
		padding: 0.6em 1em;
		border-radius: var(--radius-lg);
		color: inherit;
		font-weight: 800;
		text-decoration: none;
		white-space: nowrap;
		transition:
			background 300ms ease,
			translate 200ms ease,
			scale 200ms ease;

		&:hover {
			transition:
				translate 200ms ease,
				scale 200ms ease;
			background: oklch(from var(--text) l c h / 0.12);
		}
		&:active {
			translate: 0 2px;
			scale: 0.97;
		}
		&:focus-visible {
			outline: 3px solid var(--text);
		}
		svg {
			width: 1.1em;
			height: 1.1em;
		}
	}

	/* The mockups' buttons: square, solid, with a darker lip along the bottom
	   that gives way when pressed. */
	.game :global(.boxy-chunk) {
		--c: #d94646;
		--lip: 5px;
		--action-radius: var(--radius-lg);
		--_radius: var(--action-radius);
		--_corner-shape: squircle;
		--_corner-scale: 2;
		--color-action: var(--c);
		--color-action-active: oklch(from var(--c) calc(l + 0.06) c h);
		--color-action-disabled: oklch(from var(--c) l c h / 0.4);
		--color-bg-selected: var(--c);
		--color-action-text: #fff;
		--color-action-text-active: #fff;
		--color-action-text-disabled: #fff;
		--button-font-weight: 900;
		font-family: inherit;
	}
	.game :global(.boxy-chunk > :is(button, a)) {
		box-shadow: inset 0 calc(var(--lip) * -1) 0 oklch(from var(--c) calc(l - 0.13) c h);
	}
	.game :global(.boxy-chunk > :is(button, a):active:not(:disabled)) {
		--lip: 1px;
	}
	.game :global(.boxy-chunk > :is(button, a):focus-visible) {
		outline: 3px solid var(--text);
		outline-offset: 2px;
	}
	.game :global(.boxy-chunk.big) {
		--lip: 9px;
		--action-radius: var(--radius-xl);
		font-size: 1.875rem;
	}
	.game :global(.boxy-chunk.big > button) {
		min-width: 9.5rem;
		height: 5.5rem;
		padding: 0 1.25em 0.2em;
	}
	.game :global(.boxy-chunk.blue) {
		--c: oklch(0.55 0.2 268);
	}
	.game :global(.boxy-chunk.orange) {
		--c: oklch(0.62 0.14 58);
	}
	.game :global(.boxy-chunk.green) {
		--c: oklch(0.56 0.13 158);
	}
	.game :global(.boxy-chunk.gray) {
		--c: oklch(0.52 0.04 268);
	}

	svg {
		width: 1.4em;
		height: 1.4em;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.6;
		stroke-linecap: round;
		stroke-linejoin: round;

		rect,
		[fill='currentColor'] {
			fill: currentColor;
			stroke-width: 0;
		}
	}

	/* A short screen: smaller menus. */
	@media (max-height: 560px) {
		.menu {
			gap: var(--space-2);
			padding-block: var(--space-2);
		}
		.logo img {
			width: 48svh;
		}
		.result {
			font-size: 3.5rem;
		}
		.more {
			display: none;
		}
		.game :global(.boxy-chunk.big) {
			--lip: 6px;
			font-size: 1.375rem;
		}
		.game :global(.boxy-chunk.big > button) {
			height: 3.75rem;
		}
	}

	/* A phone on its side: the arena gets the full height, with everything that
	   sits on or above it moved to its sides. */
	@media (max-height: 560px) and (min-width: 600px) {
		.game {
			--width: calc((100svh - var(--gutter) * 2 - var(--clock) - var(--gap)) * 9 / 16);
			grid-template-columns: 1fr var(--width) 1fr;
			grid-template-rows: var(--clock) auto;
			column-gap: var(--space-4);
		}
		header {
			display: contents;
		}
		.score,
		.pile,
		header > :global(.boxy-chunk) {
			grid-row: 2;
			align-self: start;
		}
		.score {
			grid-column: 1;
			justify-self: end;
			text-align: right;
		}
		.pile {
			grid-column: 1;
			justify-self: end;
			margin-top: 3.75rem;
			grid-template-columns: repeat(10, 9px);
		}
		header > :global(.boxy-chunk) {
			grid-column: 3;
			justify-self: start;
		}
		.game:not(.page) {
			--side: 0px;
		}
		.close {
			grid-area: 2 / 1 / 3 / 2;
			align-items: start;
		}
		.clock,
		.arena {
			grid-column: 2;
		}
		.clock {
			grid-row: 1;
		}
		.arena {
			grid-row: 2;
			overflow: visible;
		}
		canvas {
			border-radius: inherit;
			corner-shape: inherit;
		}
		.multiplier,
		.multiplier.raised {
			inset: auto calc(100% + var(--space-4)) 0 auto;
		}
		.banner {
			inset: auto auto 0 calc(100% + var(--space-4));
			translate: none;
			max-width: 13rem;
			animation-name: pop;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.multiplier,
		.banner,
		.new-best,
		.flecks i {
			animation: none;
		}
	}
</style>
