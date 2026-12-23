<script lang="ts">
	import { tick } from 'svelte';

	let {
		trigger = 0,
		origin = { x: 0.5, y: 0.45 },
		phase = 'idle',
		bracing = false,
	}: {
		trigger?: number;
		origin?: { x: number; y: number };
		/** the hero's phase, so the canvas is allocated a beat before the boom */
		phase?: string;
		/** the held breath right before the boom, when the flash is drawn */
		bracing?: boolean;
	} = $props();

	let canvas = $state<HTMLCanvasElement | null>(null);
	let flashing = $state(false);
	let lastTrigger = 0;

	// The canvas and its two wrapper layers cost nothing until `pumping` — a
	// 0×0 backing store and `display: none` layers until then, fitted once
	// (DPR ≤ 1) a beat before the boom, released again once the last particle
	// dies. A full-hero canvas the visitor may never trigger is otherwise
	// retained GPU memory and a compositing layer on every frame of the page.
	let live = $state(false);
	let dpr = 1;

	type Particle = {
		x: number;
		y: number;
		vx: number;
		vy: number;
		size: number;
		rot: number;
		vRot: number;
		sprite: HTMLCanvasElement;
		shape: 'spark' | 'chunk' | 'smoke';
		life: number;
		maxLife: number;
		gravity: number;
		drag: number;
	};

	let particles: Particle[] = [];
	let raf = 0;
	let lastTime = 0;
	let running = false;
	let ringLife = 0;
	let ringX = 0;
	let ringY = 0;

	// pre-rendered sprite atlases — built once, drawn many times.
	// blur/shadow is BAKED INTO the bitmap rather than applied per-frame.
	let sparkSprites: HTMLCanvasElement[] = [];
	let chunkSprites: HTMLCanvasElement[] = [];
	let smokeSprite: HTMLCanvasElement | null = null;

	function makeCanvas(w: number, h: number): HTMLCanvasElement {
		const c = document.createElement('canvas');
		c.width = w;
		c.height = h;
		return c;
	}

	function buildSparkSprite(color: string): HTMLCanvasElement {
		const size = 24;
		const c = makeCanvas(size, size);
		const ctx = c.getContext('2d')!;
		// bright core
		const core = ctx.createRadialGradient(
			size / 2,
			size / 2,
			0,
			size / 2,
			size / 2,
			size / 4,
		);
		core.addColorStop(0, '#ffffff');
		core.addColorStop(1, color);
		ctx.fillStyle = core;
		ctx.beginPath();
		ctx.arc(size / 2, size / 2, size / 4, 0, Math.PI * 2);
		ctx.fill();
		// halo (additive so overlapping particles brighten)
		ctx.globalCompositeOperation = 'lighter';
		const halo = ctx.createRadialGradient(
			size / 2,
			size / 2,
			0,
			size / 2,
			size / 2,
			size / 2,
		);
		halo.addColorStop(0, color);
		halo.addColorStop(0.4, color);
		halo.addColorStop(1, 'rgba(0,0,0,0)');
		ctx.fillStyle = halo;
		ctx.fillRect(0, 0, size, size);
		return c;
	}

	function buildChunkSprite(color: string): HTMLCanvasElement {
		const w = 16;
		const h = 12;
		const c = makeCanvas(w, h);
		const ctx = c.getContext('2d')!;
		ctx.fillStyle = color;
		ctx.fillRect(0, 0, w, h);
		// top highlight
		ctx.fillStyle = 'rgba(255,255,255,0.22)';
		ctx.fillRect(0, 0, w, 3);
		// bottom shade
		ctx.fillStyle = 'rgba(0,0,0,0.28)';
		ctx.fillRect(0, h - 3, w, 3);
		return c;
	}

	function buildSmokeSprite(): HTMLCanvasElement {
		const size = 96;
		const c = makeCanvas(size, size);
		const ctx = c.getContext('2d')!;
		// soft radial gradient (replaces filter:blur per frame)
		const g = ctx.createRadialGradient(
			size / 2,
			size / 2,
			0,
			size / 2,
			size / 2,
			size / 2,
		);
		g.addColorStop(0, 'rgba(140,140,150,0.55)');
		g.addColorStop(0.45, 'rgba(110,110,120,0.32)');
		g.addColorStop(0.85, 'rgba(80,80,90,0.08)');
		g.addColorStop(1, 'rgba(80,80,90,0)');
		ctx.fillStyle = g;
		ctx.fillRect(0, 0, size, size);
		return c;
	}

	/**
	 * THE PALETTE IS THE BUTTON'S.
	 *
	 * The debris used to be brand confetti — #00f2c3, #a8a0ff, #6c63ff — which
	 * reads as celebration, the wrong emotional colour for the gag, and has no
	 * causal link to the thing that broke. These are sampled from the button
	 * instead: the translucent white skin, its cool shaded underside, and the
	 * near-black #052028 of its label. Heat is the only warm thing in the
	 * frame, so it reads as heat.
	 */
	const SPARK_COLORS = ['#ffffff', '#fff8c0', '#ffe9b0', '#ffd934', '#ff9d40'];
	const CHUNK_COLORS = [
		'#ffffff',
		'#f3f6fa',
		'#dfe6ef',
		'#c3ccd9',
		'#8f9bab',
		'#052028',
		'#0d3440',
	];

	function ensureSprites() {
		if (sparkSprites.length === 0) {
			sparkSprites = SPARK_COLORS.map((col) => buildSparkSprite(col));
		}
		if (chunkSprites.length === 0) {
			chunkSprites = CHUNK_COLORS.map((col) => buildChunkSprite(col));
		}
		if (!smokeSprite) {
			smokeSprite = buildSmokeSprite();
		}
	}

	function rand(min: number, max: number) {
		return min + Math.random() * (max - min);
	}

	// cached so `loop()` never forces a layout flush on a frame that is already
	// the most expensive one in the shot
	let view_w = 0;
	let view_h = 0;

	/** size the backing store to the canvas box, DPR capped at 1 */
	function fitCanvas() {
		if (!canvas) return;
		dpr = Math.min(window.devicePixelRatio || 1, 1);
		const rect = canvas.getBoundingClientRect();
		view_w = rect.width;
		view_h = rect.height;
		canvas.width = Math.floor(rect.width * dpr);
		canvas.height = Math.floor(rect.height * dpr);
		const ctx = canvas.getContext('2d');
		if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	}

	/** back to a 0×0 backing store */
	function releaseCanvas() {
		if (!canvas) return;
		canvas.width = 0;
		canvas.height = 0;
	}

	function spawnBurst() {
		if (!canvas) return;
		// A reduced-motion user asked not to be shown this. The hero's
		// short-circuit still ticks the trigger so the aftermath copy appears —
		// so the guard has to live here, at the thing that actually moves.
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		ensureSprites();

		const cx = view_w * origin.x;
		const cy = view_h * origin.y;

		particles = [];
		ringLife = 0;
		ringX = cx;
		ringY = cy;

		// SPARKS — ~80 (was 160). Smaller, no per-frame shadow.
		for (let i = 0; i < 80; i++) {
			const angle = rand(0, Math.PI * 2);
			const speed = rand(280, 760);
			particles.push({
				x: cx,
				y: cy,
				vx: Math.cos(angle) * speed,
				vy: Math.sin(angle) * speed - rand(20, 120),
				size: rand(6, 14),
				rot: 0,
				vRot: 0,
				sprite: sparkSprites[(Math.random() * sparkSprites.length) | 0],
				shape: 'spark',
				life: 0,
				maxLife: rand(0.7, 1.3),
				gravity: rand(380, 620),
				drag: 0.93,
			});
		}

		// CHUNKS — ~50 (was 75)
		for (let i = 0; i < 50; i++) {
			const angle = rand(-Math.PI, 0);
			const speed = rand(160, 460);
			particles.push({
				x: cx + rand(-30, 30),
				y: cy + rand(-20, 20),
				vx: Math.cos(angle) * speed,
				vy: Math.sin(angle) * speed - rand(80, 220),
				size: rand(0.55, 1.4),
				rot: rand(0, Math.PI * 2),
				vRot: rand(-12, 12),
				sprite: chunkSprites[(Math.random() * chunkSprites.length) | 0],
				shape: 'chunk',
				life: 0,
				maxLife: rand(1.3, 2.2),
				gravity: rand(520, 760),
				drag: 0.985,
			});
		}

		// SMOKE — ~24 (was 50). Drawn from a pre-rendered sprite (no blur per frame).
		for (let i = 0; i < 24; i++) {
			const angle = rand(0, Math.PI * 2);
			const speed = rand(40, 140);
			particles.push({
				x: cx + rand(-24, 24),
				y: cy + rand(-24, 24),
				vx: Math.cos(angle) * speed,
				vy: Math.sin(angle) * speed * 0.4 - rand(20, 90),
				size: rand(0.9, 1.7),
				rot: rand(0, Math.PI * 2),
				vRot: rand(-0.8, 0.8),
				sprite: smokeSprite!,
				shape: 'smoke',
				life: 0,
				maxLife: rand(1.8, 2.8),
				gravity: -20,
				drag: 0.985,
			});
		}

		flashing = true;
		setTimeout(() => (flashing = false), 220);

		if (!running) {
			lastTime = performance.now();
			running = true;
			raf = requestAnimationFrame(loop);
		}
	}

	function loop(now: number) {
		if (!canvas) return;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;

		// Clamped at 0: the first frame's rAF timestamp is the frame's START, which
		// on a slow frame predates the `performance.now()` spawnBurst stored — a
		// negative step drove the ring's radius below zero, `arc()` threw, and the
		// loop died on its first frame (measured on a 4×-throttled phone profile).
		const dt = Math.max(0, Math.min(0.05, (now - lastTime) / 1000));
		lastTime = now;

		ctx.clearRect(0, 0, view_w, view_h);

		// shockwave ring (single, drawn first under everything else)
		ringLife += dt;
		if (ringLife < 0.72) {
			const t = ringLife / 0.72;
			const r = 10 + t * 280;
			ctx.save();
			ctx.globalAlpha = (1 - t) * 0.85;
			ctx.lineWidth = 12 * (1 - t) + 1;
			ctx.strokeStyle = 'rgba(255,236,150,1)';
			ctx.beginPath();
			ctx.arc(ringX, ringY, r, 0, Math.PI * 2);
			ctx.stroke();
			ctx.globalAlpha = (1 - t) * 0.35;
			ctx.lineWidth = 28 * (1 - t) + 1;
			ctx.strokeStyle = 'rgba(255,180,80,0.5)';
			ctx.beginPath();
			ctx.arc(ringX, ringY, r * 0.96, 0, Math.PI * 2);
			ctx.stroke();
			ctx.restore();
		}

		// draw smoke first (behind), then chunks, then sparks (additive)
		let alive = 0;

		// pass 1: smoke
		for (const p of particles) {
			if (p.shape !== 'smoke') continue;
			p.life += dt;
			if (p.life >= p.maxLife) continue;
			alive++;
			p.vx *= p.drag;
			p.vy = p.vy * p.drag + p.gravity * dt;
			p.x += p.vx * dt;
			p.y += p.vy * dt;
			p.rot += p.vRot * dt;
			const t = p.life / p.maxLife;
			const fade = 1 - t;
			const scl = p.size * (1 + t * 1.6);
			// one setTransform — dpr · translate · rotate — instead of a
			// save/translate/rotate/restore per particle
			const cos = Math.cos(p.rot) * dpr;
			const sin = Math.sin(p.rot) * dpr;
			ctx.globalAlpha = fade * 0.7;
			ctx.setTransform(cos, sin, -sin, cos, p.x * dpr, p.y * dpr);
			const s = 96 * scl;
			ctx.drawImage(p.sprite, -s / 2, -s / 2, s, s);
		}
		// one reset per pass
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.globalAlpha = 1;

		// pass 2: chunks
		for (const p of particles) {
			if (p.shape !== 'chunk') continue;
			if (p.life >= p.maxLife) continue;
			p.life += dt;
			if (p.life >= p.maxLife) continue;
			alive++;
			p.vx *= p.drag;
			p.vy = p.vy * p.drag + p.gravity * dt;
			p.x += p.vx * dt;
			p.y += p.vy * dt;
			p.rot += p.vRot * dt;
			const t = p.life / p.maxLife;
			// one setTransform — dpr · translate · rotate · scale
			const k = dpr * p.size;
			const cos = Math.cos(p.rot) * k;
			const sin = Math.sin(p.rot) * k;
			ctx.globalAlpha = 1 - t;
			ctx.setTransform(cos, sin, -sin, cos, p.x * dpr, p.y * dpr);
			ctx.drawImage(p.sprite, -8, -6);
		}
		// one reset per pass
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.globalAlpha = 1;

		// pass 3: sparks (additive blending makes them feel hot without shadowBlur)
		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		for (const p of particles) {
			if (p.shape !== 'spark') continue;
			if (p.life >= p.maxLife) continue;
			p.life += dt;
			if (p.life >= p.maxLife) continue;
			alive++;
			p.vx *= p.drag;
			p.vy = p.vy * p.drag + p.gravity * dt;
			p.x += p.vx * dt;
			p.y += p.vy * dt;
			const t = p.life / p.maxLife;
			const fade = 1 - t;
			const s = p.size * (0.4 + fade * 0.8);
			ctx.globalAlpha = Math.min(1, fade * 1.4);
			ctx.drawImage(p.sprite, p.x - s / 2, p.y - s / 2, s, s);
		}
		ctx.restore();

		if (alive > 0 || ringLife < 0.72) {
			raf = requestAnimationFrame(loop);
		} else {
			running = false;
			ctx.clearRect(0, 0, view_w, view_h);
			// the last particle is gone — release the backing store and take the
			// layers out of rendering again
			releaseCanvas();
			live = false;
		}
	}

	$effect(() => {
		if (trigger > lastTrigger) {
			lastTrigger = trigger;
			// already fitted at `pumping` — no fit on the boom frame
			spawnBurst();
		}
	});

	$effect(() => {
		if (!canvas) return;
		// A canvas element starts with a 300×150 backing store; drop it until
		// `pumping`.
		releaseCanvas();
		// PRE-WARM. `boom` was the only phase dropping frames — mean 27.3ms with
		// one interval at 81.7ms — because thirteen offscreen sprite canvases
		// were being rasterised on the money frame. Build them at mount, when
		// nothing is moving.
		ensureSprites();
		const onResize = () => {
			if (live) fitCanvas();
		};
		window.addEventListener('resize', onResize);
		return () => {
			window.removeEventListener('resize', onResize);
			cancelAnimationFrame(raf);
		};
	});

	// Allocate when `pumping` starts, one beat before the boom. The layers
	// come back first (`live`), then the fit measures them once the DOM has
	// the class.
	$effect(() => {
		if (phase !== 'pumping') return;
		live = true;
		tick().then(() => {
			if (live) fitCanvas();
		});
	});
</script>

<!-- The wash sits BEHIND the character (z 4, the mascot is z 6) and the debris
     in front of him (z 8). At one shared layer the wash hid the entire 820ms
     flee for its first ~400ms — an exit nobody could see. A blast should
     silhouette a character, not erase him. -->
<div class="layer behind" class:live aria-hidden="true">
	<div class="flash" class:primed={bracing} class:on={flashing}></div>
</div>
<div class="layer front" class:live aria-hidden="true">
	<canvas bind:this={canvas}></canvas>
</div>

<style>
	.layer {
		position: absolute;
		inset: 0;
		pointer-events: none;
		overflow: hidden;
	}
	.behind {
		z-index: 4;
	}
	.front {
		z-index: 8;
	}
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.flash {
		position: absolute;
		inset: 0;
		/* tighter and dimmer than it was: a blast that covers the whole viewport
		   at high alpha is a white-out, not a flash */
		background: radial-gradient(
			ellipse at var(--ox, 50%) var(--oy, 45%),
			rgba(255, 250, 220, 0.95) 0%,
			rgba(255, 200, 120, 0.6) 14%,
			rgba(255, 80, 30, 0.26) 30%,
			transparent 56%
		);
		opacity: 0;
		transition: opacity 220ms ease-out;
	}
	/* Too faint to see, but not 0: the browser skips drawing what is fully
	   transparent, and would do it on the boom frame instead. */
	.flash.primed {
		opacity: 0.003;
	}
	.flash.on {
		opacity: 1;
		transition: opacity 60ms ease-in;
	}
	/* both layers stay out of rendering until `pumping`, and leave again once
	   the last particle has died */
	.layer:not(.live) {
		display: none;
	}
</style>
