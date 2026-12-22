<script lang="ts">
	import type { Kind } from '#lib/games/boxy.ts';
	import { drawSquare, type Look, type Place } from '#lib/games/boxy-art.ts';

	/**
	 * The family, drifting around behind Boxy McSquares' menus. They have the
	 * whole screen, and bounce off its edges and off everything on the menu, so
	 * nothing is ever behind the words or the buttons.
	 */

	let {
		menu,
		corner,
		place,
	}: {
		/** The menu on screen, if any. Its children are what gets bounced off. */
		menu?: HTMLElement;
		/** One more thing to bounce off, outside the menu. */
		corner?: HTMLElement;
		place: Place;
	} = $props();

	// Shares of the screen's size, the square root of its area, so the scene is
	// as full and as quick on a phone as on a desktop.
	const SIZE = 0.15;
	const SPEED = 0.085;
	/** Space kept around each menu item, as a share of a square. */
	const MARGIN = 0.12;
	/** Room a square needs beside an item, in squares, to be worth going in. */
	const ALLEY = 1.6;
	const ENTRANCE_MS = 380;
	const STAGGER_MS = 45;
	const EXIT_MS = 160;
	const SQUASH_MS = 190;

	/** Boxy, each of the characters, and some relatives. */
	const FAMILY: { kind: Kind; scale: number }[] = [
		{ kind: 'plain', scale: 1.05 },
		{ kind: 'plain', scale: 0.9 },
		{ kind: 'grin', scale: 1.15 },
		{ kind: 'plain', scale: 0.85 },
		{ kind: 'shades', scale: 1 },
		{ kind: 'plain', scale: 1.1 },
		{ kind: 'scaredy', scale: 0.95 },
		{ kind: 'plain', scale: 0.8 },
	];

	interface Drifter extends Look {
		scale: number;
		/** Center, in CSS pixels. */
		x: number;
		y: number;
		/** Direction and pace, in screen sizes a second. */
		vx: number;
		vy: number;
		entered_at: number;
		bounced_at: number;
		sideways: boolean;
		look_x: number;
		look_y: number;
	}
	interface Block {
		left: number;
		top: number;
		right: number;
		bottom: number;
	}

	let canvas = $state<HTMLCanvasElement>();
	let family: Drifter[] = [];
	let blocks: Block[] = [];
	let width = 0;
	let height = 0;
	let pointer: { x: number; y: number } | null = null;

	/** Back-out: overshoots, then settles at 1. */
	function backOut(t: number) {
		const k = t - 1;
		return 1 + 2.70158 * k * k * k + 1.70158 * k * k;
	}

	function measure(items: HTMLElement) {
		blocks = [];
		const typical = Math.sqrt(width * height) * SIZE;
		const margin = typical * MARGIN;
		const alley = typical * ALLEY;
		for (const el of corner ? [corner, ...items.children] : items.children) {
			// Offsets, not the bounding box: a button being pressed isn't moving.
			if (!(el instanceof HTMLElement) || !el.offsetWidth) continue;
			const block = {
				left: el.offsetLeft - margin,
				top: el.offsetTop - margin,
				right: el.offsetLeft + el.offsetWidth + margin,
				bottom: el.offsetTop + el.offsetHeight + margin,
			};
			// Closed off where a square would only rattle against the edge.
			if (block.left < alley) block.left = -Infinity;
			if (width - block.right < alley) block.right = Infinity;
			if (block.top < alley) block.top = -Infinity;
			if (height - block.bottom < alley) block.bottom = Infinity;
			blocks.push(block);
		}
	}

	function blocked(x: number, y: number, half: number) {
		return blocks.some(
			(b) =>
				x > b.left - half &&
				x < b.right + half &&
				y > b.top - half &&
				y < b.bottom + half,
		);
	}

	/** Somewhere open, as far from the others as a few guesses can find. */
	function settle(s: Drifter, others: Drifter[], entered_at: number) {
		const half = s.size / 2;
		let best = -1;
		s.entered_at = Infinity;
		for (let found = 0, i = 0; i < 400 && found < 24; i++) {
			const x = half + Math.random() * (width - s.size);
			const y = half + Math.random() * (height - s.size);
			if (blocked(x, y, half)) continue;
			found++;
			const room = Math.min(
				...others.map((other) => Math.hypot(other.x - x, other.y - y)),
				1e6,
			);
			if (room <= best) continue;
			best = room;
			s.x = x;
			s.y = y;
			s.entered_at = entered_at;
		}
	}

	function gather(now: number) {
		if (family.length === 0) {
			const hue = Math.random() * 360;
			family = FAMILY.map((member, i) => {
				// Never close to level or upright, which looks stuck.
				const angle =
					((0.2 + Math.random() * 0.6 + Math.floor(Math.random() * 4)) * Math.PI) / 2;
				const pace = SPEED * (0.8 + Math.random() * 0.4);
				return {
					...member,
					face: i === 0 ? 0 : Math.floor(Math.random() * 2 ** 32),
					size: 0,
					// All around the wheel, with neighbors in the list far apart.
					hue: (hue + i * 135) % 360,
					shade: Math.random() * 2 - 1,
					x: 0,
					y: 0,
					vx: Math.cos(angle) * pace,
					vy: Math.sin(angle) * pace,
					entered_at: 0,
					bounced_at: -Infinity,
					sideways: false,
					look_x: 0,
					look_y: 0,
				};
			});
		}
		resize();
		family.forEach((s, i) => settle(s, family.slice(0, i), now + i * STAGGER_MS));
	}

	function resize() {
		for (const s of family) s.size = Math.sqrt(width * height) * SIZE * s.scale;
	}

	function move(s: Drifter, seconds: number, now: number) {
		const half = s.size / 2;
		const unit = Math.sqrt(width * height);
		const x = s.x + s.vx * unit * seconds;
		if (x < half || x > width - half || blocked(x, s.y, half)) {
			s.vx = -s.vx;
			s.bounced_at = now;
			s.sideways = true;
		} else s.x = x;
		const y = s.y + s.vy * unit * seconds;
		if (y < half || y > height - half || blocked(s.x, y, half)) {
			s.vy = -s.vy;
			s.bounced_at = now;
			s.sideways = false;
		} else s.y = y;
	}

	function draw(ctx: CanvasRenderingContext2D, now: number, presence: number) {
		const ratio = ctx.canvas.width / width;
		ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
		ctx.clearRect(0, 0, width, height);
		for (const [i, s] of family.entries()) {
			const age = (now - s.entered_at) / ENTRANCE_MS;
			if (age <= 0) continue;
			const scale = (age >= 1 ? 1 : Math.max(backOut(age), 0)) * presence;
			const t = (now - s.bounced_at) / SQUASH_MS;
			const squash = t < 1 ? Math.sin(t * Math.PI) * (s.sideways ? -0.07 : 0.07) : 0;

			// Eyes on the pointer, or on where they're going.
			const dx = pointer ? pointer.x - s.x : s.vx;
			const dy = pointer ? pointer.y - s.y : s.vy;
			const distance = pointer
				? Math.max(Math.hypot(dx, dy), s.size * 0.7)
				: Math.hypot(dx, dy) / 0.8;
			s.look_x += (dx / distance - s.look_x) * 0.15;
			s.look_y += (dy / distance - s.look_y) * 0.15;
			drawSquare(
				ctx,
				s,
				{
					mood: 'calm',
					look_x: s.look_x,
					look_y: s.look_y,
					blink: (now + i * 791) % 3700 < 130,
				},
				{
					x: s.x,
					y: s.y,
					scale_x: scale * (1 + squash),
					scale_y: scale * (1 - squash),
					now,
					place,
				},
			);
		}
	}

	$effect(() => {
		const el = canvas;
		const ctx = el?.getContext('2d');
		if (!el || !ctx) return;
		const observer = new ResizeObserver(([entry]) => {
			({ width, height } = entry.contentRect);
			const ratio = Math.min(devicePixelRatio, 2);
			el.width = Math.round(width * ratio);
			el.height = Math.round(height * ratio);
			resize();
		});
		observer.observe(el);
		return () => observer.disconnect();
	});

	$effect(() => {
		const ctx = canvas?.getContext('2d');
		const items = menu;
		if (!canvas || !ctx) return;
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		let raf = 0;
		let last = performance.now();
		let gathered = false;
		let left_at = 0;
		let on_screen = true;

		const frame = (now: number) => {
			raf = requestAnimationFrame(frame);
			const seconds = Math.min(now - last, 50) / 1000;
			last = now;
			if (!on_screen || !width) return;
			if (!items) {
				// The menu closed: everyone's out of the way at once.
				left_at ||= now;
				const presence = calm ? 0 : 1 - (now - left_at) / EXIT_MS;
				if (presence <= 0) {
					ctx.clearRect(0, 0, width, height);
					cancelAnimationFrame(raf);
				} else draw(ctx, now, presence);
				return;
			}
			measure(items);
			if (!gathered) {
				gathered = true;
				gather(calm ? -1e6 : now);
			}
			for (const s of family) {
				if (now < s.entered_at && s.entered_at !== Infinity) continue;
				const half = s.size / 2;
				// The menu or the window changed under them.
				const stranded =
					s.entered_at === Infinity ||
					s.x < half ||
					s.x > width - half ||
					s.y < half ||
					s.y > height - half ||
					blocked(s.x, s.y, half);
				if (stranded) {
					settle(
						s,
						family.filter((other) => other !== s),
						calm ? -1e6 : now,
					);
				} else if (!calm) move(s, seconds, now);
			}
			draw(ctx, now, 1);
		};
		raf = requestAnimationFrame(frame);
		// Nothing to draw while the visitor is reading below.
		const visible = new IntersectionObserver(
			([entry]) => (on_screen = entry.isIntersecting),
		);
		visible.observe(canvas);
		return () => {
			cancelAnimationFrame(raf);
			visible.disconnect();
		};
	});

	function look(e: PointerEvent) {
		if (!canvas) return;
		const rect = canvas.getBoundingClientRect();
		pointer = { x: e.clientX - rect.left, y: e.clientY - rect.top };
	}

	if (import.meta.env.DEV) {
		// Read by the browser check, to see that nobody's behind the menu.
		$effect(() => {
			const debug = window as Window & { __drift?: () => unknown };
			debug.__drift = () => ({ family, blocks, width, height });
			return () => delete debug.__drift;
		});
	}
</script>

<svelte:window onpointermove={look} />

<canvas bind:this={canvas} aria-hidden="true"></canvas>

<style>
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
</style>
