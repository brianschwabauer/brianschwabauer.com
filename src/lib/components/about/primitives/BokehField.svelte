<script lang="ts">
	/**
	 * Out-of-focus highlights behind a section — what a fast lens does to points
	 * of light it isn't focused on. Show&Tour is built for photographers, so the
	 * background is a photograph's defect rather than a diagram's grid.
	 *
	 * Absolutely positioned to fill its nearest positioned ancestor, so drop it
	 * straight inside a `SectionShell` where the decorative background div would
	 * otherwise go.
	 *
	 * The field is laid out in *bands*, not across the section as a whole. Disc
	 * positions are percentages, so a single pass over a 4000px section put the
	 * same discs four times further apart than the same pass over a 1000px one —
	 * the field read as dense when it was first built against a short section and
	 * has been thinning out ever since as the sections grew. Repeating the
	 * placement once per screenful instead keeps the spacing the lens actually
	 * produces: a constant number of highlights in frame, however long the
	 * section that frame is scrolling through.
	 *
	 * The discs are drawn on one canvas rather than built from elements. As a
	 * span each, with two infinite CSS animations and a parallax translate fed
	 * from a custom property, every running disc was restyled on the main thread
	 * on every frame — about 2 ms a frame for two bands — and every scroll frame
	 * restyled them all again for the parallax. The canvas puts the same
	 * keyframes, computed from the clock, into a few dozen sprite draws.
	 */
	import { onScrollProgress } from './scrollProgress';
	import { requestScrollFrame, scrollFramePending } from '#lib/scrollFrame.ts';
	import { untrack } from 'svelte';

	let {
		/** 1 = the full field; 0.5 ≈ half the discs in each band. */
		density = 1,
		/**
		 * How the field fades out where the copy sits. Each section keeps its own
		 * copy legible its own way: a tall section with content all the way down
		 * wants a gentler mask than one with a single centred block.
		 */
		mask = 'radial-gradient(ellipse 70% 62% at 42% 50%, transparent, #000 88%)',
		/**
		 * The two lights in the scene, as `r, g, b`. Every disc picks one of them
		 * — real bokeh comes from a handful of practical sources, so a field of
		 * many hues reads as confetti rather than as one room out of focus.
		 *
		 * Saturated on purpose. The first pass used near-white tints — a very pale
		 * mint and a paler cream — which is what a highlight *clips* to in a photo,
		 * and the result read as grey smudges rather than as colour. Real bokeh
		 * takes its colour from the light source, and light sources have hues, so
		 * these are the hues with the white pulled back out of them.
		 *
		 * Both defaults are cool, because the default caller is Show&Tour and the
		 * warm second light it used to have put stray gold discs in a teal room —
		 * two lights, but not two lights that could be in the same scene. Teal and
		 * ice blue still read as two distinct sources without leaving the section's
		 * colour.
		 */
		tints = ['0, 255, 198', '96, 206, 255'],
		/**
		 * Camera flashes going off in the field — for the awards-show section.
		 * Off by default; a press pit is not what a photographer's portfolio
		 * background is doing.
		 */
		flashes = false,
	}: {
		density?: number;
		mask?: string;
		tints?: [string, string] | string[];
		flashes?: boolean;
	} = $props();

	let bg_el = $state<HTMLElement | null>(null);
	let canvas_el = $state<HTMLCanvasElement | null>(null);
	/** Set by the first draw: the canvas fades in then, so the discs don't pop. */
	let ready = $state(false);
	/**
	 * How many screenfuls tall the section is — the number of times the placement
	 * repeats. Starts at 2 rather than 1 so the server-rendered bands (and their
	 * flashes) are already in the right ballpark for a typical section, and the
	 * correction on mount is a band appearing, not the field doubling.
	 */
	let bands = $state(2);

	/*
	 * Phones can't afford the full field: every disc is a sprite blended into a
	 * canvas several screens of field wide, up to 4 bands × ~48 of them a draw,
	 * and that fill rate is a desktop budget. On small screens the band count
	 * caps at 2 and the density halves. The cap is applied where the values are
	 * consumed rather than where they're measured, so a rotation across the
	 * breakpoint re-clamps without a re-measure.
	 */
	let small_screen = $state(false);
	$effect(() => {
		const mq = window.matchMedia('(max-width: 768px)');
		const sync = () => (small_screen = mq.matches);
		sync();
		mq.addEventListener('change', sync);
		return () => mq.removeEventListener('change', sync);
	});
	const shown_bands = $derived(small_screen ? Math.min(2, bands) : bands);

	/**
	 * One screenful of lens. x/y are percentages *of a band*, size is px at the
	 * widest, tint indexes `tints`, and twinkle/delay are the shimmer's period
	 * and phase — no two share a period, so the field never beats in unison.
	 *
	 * Sizes and spacing are hand-placed rather than generated: real bokeh clumps
	 * and leaves gaps, and an even scatter reads as wallpaper. The clumps here
	 * are deliberate — a tight knot of small discs around 12/30 and another
	 * around 80/60, each with one big disc anchoring it, because highlights come
	 * from clusters of practical lights rather than from a spray.
	 */
	const BOKEH = [
		// Upper-left knot.
		{ x: 6, y: 11, size: 210, tint: 0, opacity: 0.5, twinkle: 7.5, delay: -8 },
		{ x: 13, y: 5, size: 54, tint: 1, opacity: 0.46, twinkle: 4.4, delay: -19 },
		{ x: 2, y: 22, size: 88, tint: 1, opacity: 0.38, twinkle: 6.9, delay: -2 },
		{ x: 17, y: 19, size: 42, tint: 0, opacity: 0.54, twinkle: 5.1, delay: -33 },
		{ x: 15, y: 32, size: 96, tint: 1, opacity: 0.42, twinkle: 5.2, delay: -22 },
		{ x: 8, y: 38, size: 38, tint: 0, opacity: 0.48, twinkle: 8.7, delay: -12 },
		{ x: 24, y: 27, size: 128, tint: 0, opacity: 0.26, twinkle: 10.2, delay: -40 },
		// Left edge, falling away.
		{ x: 3, y: 58, size: 148, tint: 0, opacity: 0.3, twinkle: 9.1, delay: -3 },
		{ x: 12, y: 66, size: 46, tint: 1, opacity: 0.44, twinkle: 6.2, delay: -28 },
		{ x: 21, y: 77, size: 64, tint: 1, opacity: 0.5, twinkle: 6.4, delay: -35 },
		{ x: 5, y: 84, size: 34, tint: 0, opacity: 0.52, twinkle: 4.8, delay: -16 },
		{ x: 11, y: 91, size: 122, tint: 0, opacity: 0.24, twinkle: 11.3, delay: -14 },
		// Across the top.
		{ x: 34, y: 7, size: 74, tint: 1, opacity: 0.34, twinkle: 8.2, delay: -27 },
		{ x: 43, y: 16, size: 40, tint: 0, opacity: 0.4, twinkle: 5.6, delay: -6 },
		{ x: 51, y: 9, size: 106, tint: 1, opacity: 0.22, twinkle: 12.1, delay: -37 },
		{ x: 62, y: 5, size: 118, tint: 0, opacity: 0.26, twinkle: 12.4, delay: -17 },
		{ x: 70, y: 13, size: 48, tint: 1, opacity: 0.44, twinkle: 7.3, delay: -24 },
		// Right-hand knot.
		{ x: 78, y: 20, size: 236, tint: 0, opacity: 0.44, twinkle: 9.7, delay: -5 },
		{ x: 88, y: 14, size: 52, tint: 1, opacity: 0.42, twinkle: 5.9, delay: -31 },
		{ x: 71, y: 43, size: 82, tint: 1, opacity: 0.46, twinkle: 5.8, delay: -30 },
		{ x: 82, y: 48, size: 36, tint: 0, opacity: 0.5, twinkle: 4.6, delay: -9 },
		{ x: 92, y: 36, size: 138, tint: 1, opacity: 0.28, twinkle: 10.6, delay: -19 },
		{ x: 86, y: 65, size: 190, tint: 0, opacity: 0.34, twinkle: 7.1, delay: -44 },
		{ x: 76, y: 71, size: 44, tint: 1, opacity: 0.48, twinkle: 6.7, delay: -21 },
		{ x: 96, y: 86, size: 88, tint: 0, opacity: 0.4, twinkle: 13.2, delay: -11 },
		// Along the bottom.
		{ x: 46, y: 94, size: 172, tint: 0, opacity: 0.2, twinkle: 6.8, delay: -41 },
		{ x: 37, y: 84, size: 32, tint: 1, opacity: 0.46, twinkle: 5.4, delay: -13 },
		{ x: 58, y: 88, size: 58, tint: 0, opacity: 0.36, twinkle: 9.4, delay: -46 },
		{ x: 68, y: 92, size: 58, tint: 1, opacity: 0.52, twinkle: 6.1, delay: -25 },
		// The mid-field, kept sparse — this is where the copy sits, and the mask
		// clears it anyway, but a disc or two drifting behind text sells depth.
		{ x: 40, y: 52, size: 66, tint: 1, opacity: 0.2, twinkle: 11.8, delay: -34 },
		{ x: 55, y: 64, size: 30, tint: 0, opacity: 0.28, twinkle: 7.8, delay: -18 },
		/*
		 * Second pass, filling the field out. The gaps these close were all in the
		 * band between the edge knots and the centre — the field read as two
		 * clusters with a hole rather than as a scene. Kept small and mostly dim:
		 * what a denser field needs is more *little* highlights between the big
		 * ones, not more big ones.
		 */
		{ x: 28, y: 4, size: 28, tint: 1, opacity: 0.5, twinkle: 4.1, delay: -7 },
		{ x: 19, y: 46, size: 58, tint: 1, opacity: 0.3, twinkle: 8.9, delay: -26 },
		{ x: 31, y: 62, size: 26, tint: 0, opacity: 0.42, twinkle: 5.7, delay: -39 },
		{ x: 26, y: 88, size: 84, tint: 0, opacity: 0.28, twinkle: 10.9, delay: -4 },
		{ x: 41, y: 33, size: 22, tint: 1, opacity: 0.46, twinkle: 4.9, delay: -15 },
		{ x: 49, y: 76, size: 40, tint: 1, opacity: 0.34, twinkle: 7.6, delay: -43 },
		{ x: 61, y: 27, size: 34, tint: 0, opacity: 0.4, twinkle: 6.3, delay: -20 },
		{ x: 64, y: 57, size: 52, tint: 0, opacity: 0.26, twinkle: 12.7, delay: -36 },
		{ x: 89, y: 55, size: 24, tint: 1, opacity: 0.48, twinkle: 5.3, delay: -1 },
		{ x: 94, y: 8, size: 68, tint: 0, opacity: 0.3, twinkle: 9.9, delay: -29 },
		{ x: 98, y: 62, size: 106, tint: 1, opacity: 0.22, twinkle: 11.1, delay: -48 },
		{ x: 84, y: 96, size: 42, tint: 0, opacity: 0.38, twinkle: 6.6, delay: -10 },
		{ x: 1, y: 45, size: 30, tint: 1, opacity: 0.44, twinkle: 7.2, delay: -23 },
		{ x: 9, y: 74, size: 76, tint: 1, opacity: 0.24, twinkle: 13.8, delay: -45 },
		/*
		 * The near plane. These sit closest to the lens, so they are much larger,
		 * much softer (a nearer defocus spreads the same light over more area, so
		 * the rim all but disappears — see `NEAR_RIM`), dimmer, slower to breathe,
		 * and they travel furthest on the parallax. Two of the four are placed
		 * deliberately off the edge of the frame: foreground bokeh is almost never
		 * politely contained, and a disc that runs off the side is what stops the
		 * field reading as a row of circles.
		 */
		{
			x: -6,
			y: 31,
			size: 520,
			tint: 1,
			opacity: 0.3,
			twinkle: 18.3,
			delay: -6,
			near: true,
		},
		{
			x: 57,
			y: 3,
			size: 430,
			tint: 0,
			opacity: 0.24,
			twinkle: 15.8,
			delay: -31,
			near: true,
		},
		{
			x: 104,
			y: 70,
			size: 470,
			tint: 1,
			opacity: 0.26,
			twinkle: 21.4,
			delay: -47,
			near: true,
		},
		{
			x: 28,
			y: 97,
			size: 380,
			tint: 0,
			opacity: 0.22,
			twinkle: 16.9,
			delay: -12,
			near: true,
		},
	];

	/** Two flashes per band, so a screenful pops every few seconds at most. */
	const FLASHES = [
		{ x: 24, y: 22, period: 9.3, delay: -2.1 },
		{ x: 79, y: 63, period: 13.7, delay: -8.4 },
	];

	/*
	 * Thinning is a fixed stride, never a random sample: the placement is
	 * hand-tuned, so a subset has to be the same subset on every render. The
	 * stride keeps the far/near mix intact — the near plane is at the end of the
	 * array and every other index still lands on two of the four.
	 */
	const discs = $derived.by(() => {
		const d = small_screen ? density / 2 : density;
		if (d >= 1) return BOKEH;
		const stride = Math.max(2, Math.round(1 / Math.max(0.01, d)));
		const kept = BOKEH.filter((_, i) => i % stride === 0);
		return kept.some((d) => d.near) ? kept : [...kept, BOKEH.findLast((d) => d.near)!];
	});

	/*
	 * Per-band variation, so the repeat doesn't read as a tiled pattern. Every
	 * value is derived from the band index by integer hash — deterministic, so
	 * server and client agree, and stable across re-renders, so a resize that
	 * adds a band doesn't reshuffle the ones already on screen.
	 *
	 * Odd bands mirror horizontally, and every band gets its own small x nudge
	 * and size scaling. Mirroring alone would give an obvious A/B/A/B rhythm;
	 * the nudge and the scale break it.
	 */
	const hash = (n: number) => ((n * 2654435761) % 4294967296) / 4294967296;
	const band_list = $derived(
		Array.from({ length: shown_bands }, (_, b) => ({
			b,
			mirror: b % 2 === 1,
			dx: (hash(b + 1) - 0.5) * 14,
			scale: 0.86 + hash(b + 7) * 0.3,
		})),
	);

	/**
	 * Every disc in the field, band maths applied, in the order the spans used
	 * to stack (band by band, then array order) so overlaps composite the same.
	 * x is a percentage of the field's width, y a fraction of its height.
	 */
	const placed = $derived(
		band_list.flatMap((band) =>
			discs.map((ball) => ({
				x: (band.mirror ? 100 - ball.x : ball.x) + band.dx,
				y: (band.b + ball.y / 100) / shown_bands,
				size: Math.round(ball.size * band.scale),
				tint: ball.tint,
				near: ball.near === true,
				opacity: ball.opacity,
				twinkle: ball.twinkle,
				delay: ball.delay,
			})),
		),
	);

	/*
	 * A defocused highlight is not a glow: it is a disc, slightly dimmer in the
	 * middle than at its rim, that ends. The bright ring at 86–94% is what
	 * separates the two, and it is why this reads as a lens rather than as a
	 * light behind the page.
	 *
	 * Roughly doubled from the first pass. At the old alphas the rim — the one
	 * feature that separates a defocused disc from a glow — was under 15%
	 * opacity on a near-black background, which is to say invisible.
	 *
	 * [offset along the radius, alpha] — the stops of what was the spans'
	 * `radial-gradient(circle closest-side, …)`.
	 */
	const RIM = [
		[0, 0.09],
		[0.68, 0.13],
		[0.86, 0.27],
		[0.94, 0.16],
		[1, 0],
	];
	/*
	 * The near plane. Push a highlight further out of focus and the disc doesn't
	 * just grow — the same light is spread over a much larger area, so it dims,
	 * and the crisp rim smears into nothing. Keeping the far discs' hard ring on
	 * something this size would read as a drawn circle sitting on the page, which
	 * is exactly what we don't want this close to the copy.
	 */
	const NEAR_RIM = [
		[0, 0.062],
		[0.62, 0.08],
		[0.82, 0.115],
		[0.93, 0.055],
		[1, 0],
	];

	/*
	 * Each disc is a pre-rendered sprite, one set per light and plane, at a few
	 * sizes: drawing the smallest one at least as large as the disc keeps every
	 * draw a downscale of at most 2×, so the rim stays crisp without rebuilding a
	 * gradient per disc per frame.
	 */
	const SPRITE_SIZES = [64, 128, 256, 512];
	let sprites = new Map<string, HTMLCanvasElement>();
	function spriteFor(tint: number, near: boolean, px: number) {
		const size =
			SPRITE_SIZES.find((s) => s >= px) ?? SPRITE_SIZES[SPRITE_SIZES.length - 1];
		const key = `${tint}|${near}|${size}`;
		let sprite = sprites.get(key);
		if (sprite) return sprite;
		sprite = document.createElement('canvas');
		sprite.width = sprite.height = size;
		const ctx = sprite.getContext('2d')!;
		const r = size / 2;
		const gradient = ctx.createRadialGradient(r, r, 0, r, r, r);
		const rgb = tints[tint] ?? tints[0];
		for (const [at, alpha] of near ? NEAR_RIM : RIM)
			gradient.addColorStop(at, `rgba(${rgb}, ${alpha})`);
		ctx.fillStyle = gradient;
		ctx.fillRect(0, 0, size, size);
		sprites.set(key, sprite);
		return sprite;
	}

	/*
	 * Twinkle, at rest — a candle out of focus. Two animations, because a flame
	 * has two speeds: a slow breath as the flame leans and the disc swells, and
	 * a faster shimmer riding on top of it, 5.7 times quicker on the same phase.
	 *
	 * The breath's keyframes are deliberately at uneven offsets and uneven
	 * amounts: an evenly-spaced fade in and out is a pulsing UI dot, which is
	 * the one thing this must not look like.
	 *
	 * The shimmer rides *on top of* the breath: its keyframes are small opacity
	 * deltas added to whatever the breath is doing, as `animation-composition:
	 * add` did when these were CSS. On this dark background a brightness bump and
	 * an opacity bump are the same visible thing, and the amplitudes match the
	 * original `filter: brightness()` amounts (×0.892 / ×1.126) at the disc's
	 * resting opacity.
	 *
	 * Both are sampled from the clock exactly as the CSS ran them: an
	 * `ease-in-out` across each keyframe interval, not across the whole cycle.
	 */
	const TWINKLE_AT = [0, 0.09, 0.17, 0.31, 0.44, 0.58, 0.69, 0.83, 1];
	const TWINKLE_OPACITY = [1, 0.892, 1.054, 0.784, 0.937, 1.198, 1.045, 0.847, 1];
	const TWINKLE_SCALE = [1, 0.991, 1.008, 0.971, 0.996, 1.031, 1.012, 0.98, 1];
	const FLICKER_AT = [0, 0.3, 0.64, 1];
	const FLICKER_OPACITY = [0, -0.108, 0.126, 0];
	const FLICKER_SPEED = 5.7;

	/** `cubic-bezier(0.42, 0, 0.58, 1)` — CSS's `ease-in-out` — at progress `x`. */
	function easeInOut(x: number) {
		if (x <= 0) return 0;
		if (x >= 1) return 1;
		const X1 = 0.42;
		const X2 = 0.58;
		const curve = (t: number, p1: number, p2: number) =>
			3 * (1 - t) * (1 - t) * t * p1 + 3 * (1 - t) * t * t * p2 + t * t * t;
		// Newton on x(t) = x, falling back to bisection where the slope is flat
		// (the curve is monotonic, so the bracket always holds the root).
		let t = x;
		let lo = 0;
		let hi = 1;
		for (let i = 0; i < 12; i++) {
			const err = curve(t, X1, X2) - x;
			if (Math.abs(err) < 1e-6) break;
			if (err > 0) hi = t;
			else lo = t;
			const slope =
				3 * (1 - t) * (1 - t) * X1 + 6 * (1 - t) * t * (X2 - X1) + 3 * t * t * (1 - X2);
			const next = t - err / slope;
			t = slope > 1e-6 && next > lo && next < hi ? next : (lo + hi) / 2;
		}
		return curve(t, 0, 1);
	}

	/** A keyframe table at cycle progress `p`, eased per interval. */
	function sample(at: number[], values: number[], p: number) {
		let i = 1;
		while (i < at.length - 1 && p > at[i]) i++;
		const local = (p - at[i - 1]) / (at[i] - at[i - 1]);
		return values[i - 1] + (values[i] - values[i - 1]) * easeInOut(local);
	}

	/*
	 * The canvas is a window onto the field, not the whole field: at up to four
	 * screens tall and full width, a field-sized canvas would be well past what
	 * a GPU should re-blend on every scroll frame. The window is two viewports
	 * tall, centred on the viewport, and re-anchored on a 128px grid so most
	 * scroll frames leave it where it is.
	 *
	 * It is positioned in the field, not stuck to the viewport. A sticky or
	 * fixed canvas would have to be redrawn for every pixel of scroll, and on a
	 * frame where the main thread is late the discs would slip against the page.
	 * Absolutely positioned, it scrolls with the page on the compositor, so the
	 * discs stay locked to the copy however late the next draw is — and half a
	 * viewport of overscan on each side covers the lag before an edge could show.
	 *
	 * The discs are defocused highlights, so the backing store is capped at
	 * about 4 megapixels rather than following the device pixel ratio all the
	 * way: the softness that costs is invisible on a blur.
	 */
	const ANCHOR_GRID = 128;
	const MAX_BACKING_PX = 4_000_000;
	/** About 30 draws a second for the twinkle when nothing is scrolling. */
	const TWINKLE_MS = 1000 / 30;

	let ctx: CanvasRenderingContext2D | null = null;
	/** The field's box and the viewport, from the last scroll frame. */
	let field = { view_top: 0, w: 0, h: 0, vh: 0 };
	/** −0.5 when the field is still below the fold, +0.5 once it has left the top. */
	let shift = 0;
	let anchor = -1;
	/** The window's CSS height, as last written. */
	let win_css_h = 0;
	let drawn_shift = NaN;
	let drawn_at = -Infinity;
	let motion = true;

	/**
	 * Draw the window if anything it shows has changed — or always, with
	 * `force`. Writes only (canvas size, transform, pixels): it runs in the
	 * scroll frame's write phase, where a layout read would cost every other
	 * subscriber a fresh layout.
	 */
	function draw(force: boolean) {
		const canvas = canvas_el;
		const { view_top, w, h, vh } = field;
		if (!canvas || w <= 0 || h <= 0 || vh <= 0) return;
		const win_h = Math.min(h, 2 * vh);
		const scale = Math.min(
			window.devicePixelRatio || 1,
			Math.sqrt(MAX_BACKING_PX / (w * win_h)),
		);
		const bw = Math.max(1, Math.round(w * scale));
		const bh = Math.max(1, Math.round(win_h * scale));
		const centred = view_top + vh / 2 - win_h / 2;
		const next_anchor = Math.max(
			0,
			Math.min(h - win_h, Math.round(centred / ANCHOR_GRID) * ANCHOR_GRID),
		);
		const now = performance.now();
		const resized = canvas.width !== bw || canvas.height !== bh || win_h !== win_css_h;
		const changed =
			resized ||
			next_anchor !== anchor ||
			(motion && (shift !== drawn_shift || now - drawn_at >= TWINKLE_MS));
		if (!force && !changed) return;

		if (resized) {
			// Assigning the size clears the canvas even when it is unchanged, which
			// is fine: everything below redraws it.
			canvas.width = bw;
			canvas.height = bh;
			win_css_h = win_h;
			canvas.style.height = `${win_h}px`;
		}
		// The move and the redraw land in the same frame, so a re-anchor is
		// invisible: the discs end up exactly where they were on the page.
		if (next_anchor !== anchor || resized) {
			anchor = next_anchor;
			canvas.style.transform = `translateY(${anchor}px)`;
		}
		ctx ??= canvas.getContext('2d');
		if (!ctx) return;
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.clearRect(0, 0, bw, bh);
		// From here on, field coordinates in CSS px.
		const sx = bw / w;
		const sy = bh / win_h;
		ctx.setTransform(sx, 0, 0, sy, 0, -anchor * sy);
		const t = now / 1000;
		for (const disc of placed) {
			/*
			 * Travel scales with diameter, because a bigger blur circle is a nearer
			 * one and near things cross the frame faster than far ones. That
			 * relationship — not the movement on its own — is what reads as depth.
			 * Negative, so the discs run *ahead* of the page as it scrolls up, the
			 * way foreground does.
			 */
			const cy = disc.y * h + (motion ? shift * disc.size * -0.633 : 0);
			// Half the diameter at the breath's widest (1.031), with room.
			const reach = disc.size * 0.52;
			if (cy + reach < anchor || cy - reach > anchor + win_h) continue;
			let alpha = disc.opacity;
			let grow = 1;
			if (motion) {
				const local = t - disc.delay;
				const breath = (local / disc.twinkle) % 1;
				const shimmer = (local / (disc.twinkle / FLICKER_SPEED)) % 1;
				alpha =
					disc.opacity * sample(TWINKLE_AT, TWINKLE_OPACITY, breath) +
					disc.opacity * sample(FLICKER_AT, FLICKER_OPACITY, shimmer);
				grow = sample(TWINKLE_AT, TWINKLE_SCALE, breath);
			}
			alpha = Math.min(1, Math.max(0, alpha));
			if (alpha <= 0) continue;
			const size = disc.size * grow;
			ctx.globalAlpha = alpha;
			ctx.drawImage(
				spriteFor(disc.tint, disc.near, size * sx),
				(disc.x / 100) * w - size / 2,
				cy - size / 2,
				size,
				size,
			);
		}
		ctx.globalAlpha = 1;
		drawn_shift = shift;
		drawn_at = now;
		if (!ready) ready = true;
	}

	// A new set of lights is a new set of sprites; a new placement (bands
	// measured, a breakpoint crossed) is a redraw.
	$effect(() => {
		void tints;
		sprites = new Map();
		void placed;
		untrack(() => draw(true));
	});

	/*
	 * Parallax, driven from the scroll position rather than from a CSS
	 * `view()` timeline. The timeline version was wired correctly — the right
	 * subject, the right keyframes — but its `currentTime` never left `null`,
	 * because the subject lives inside a section with `content-visibility: auto`
	 * and a skipped subtree has no layout for a view timeline to measure. This
	 * is also how `Parallax.svelte` already does it elsewhere on the page, and it
	 * works in Safari, which has no scroll-driven animations at all.
	 *
	 * The shared scroll frame hands over the field's rect, and the draw happens
	 * right there in its write phase: one draw per scroll frame, with the
	 * re-anchor and the pixels landing together. Between scrolls a loop of its
	 * own keeps the twinkle going at about 30 draws a second — and only while
	 * the field is near the viewport and the page is visible, so a field the
	 * reader has scrolled past costs nothing at all.
	 */
	$effect(() => {
		if (!bg_el) return;
		const el = bg_el;
		const measure_bands = () => {
			const h = el.getBoundingClientRect().height;
			// One band per screenful, rounded rather than ceiled: a section 2.4
			// screens tall wants its placement stretched slightly over two bands,
			// not squashed into three. Never fewer than one — and never more than
			// four: past that a very tall section was buying hundreds of discs.
			// The bands tile 0–100% of the section whatever their count, so a
			// capped band simply covers more than one screenful and the placement
			// stretches with it; coverage stays even, with no gaps.
			if (h > 0)
				bands = Math.min(4, Math.max(1, Math.round(h / Math.max(1, window.innerHeight))));
		};

		// Neither the twinkle nor the parallax survives reduced motion — the
		// field is still there, just held. It is still redrawn when the window
		// re-anchors, which is the page scrolling, not the field moving.
		const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
		motion = !reduce.matches;

		const unsubscribe = onScrollProgress(el, (rect, _reason, frame) => {
			field = { view_top: -rect.top, w: rect.width, h: rect.height, vh: frame.vh };
			if (motion) {
				const travel = frame.vh + rect.height;
				const raw =
					travel > 0 ? (frame.vh / 2 - (rect.top + rect.height / 2)) / travel : 0;
				// ±0.5 spans the field's whole pass through the viewport; past that the
				// ratio keeps growing, and twenty sections away it reached ±15 — a
				// travel of thousands of pixels on discs nobody can see.
				shift = Math.max(-0.5, Math.min(0.5, raw));
			}
			draw(false);
		});

		// A resize changes the band count and the window's size: measure, then
		// ask the scroll frame for a fresh rect to draw against. The observer's
		// first delivery is also the first measurement — it comes before paint,
		// and only once the section is actually laid out.
		const ro = new ResizeObserver(() => {
			measure_bands();
			requestScrollFrame();
		});
		ro.observe(el);

		let near = false;
		let timer = 0;
		let raf = 0;
		const running = () => motion && near && document.visibilityState === 'visible';
		const tick = () => {
			raf = 0;
			if (!running()) return;
			// A scroll frame is coming later in this same frame: its draw carries the
			// twinkle too, so drawing here as well would be the frame's second draw.
			if (!scrollFramePending()) draw(true);
			schedule();
		};
		// Time-gated, so the idle field asks for ~30 frames a second rather than
		// every vsync: wait out most of the interval, then take the next frame.
		const schedule = () => {
			if (timer || raf || !running()) return;
			timer = window.setTimeout(
				() => {
					timer = 0;
					raf = requestAnimationFrame(tick);
				},
				Math.max(0, TWINKLE_MS - 1000 / 120),
			);
		};
		const stop = () => {
			clearTimeout(timer);
			cancelAnimationFrame(raf);
			timer = raf = 0;
		};
		const sync = () => (running() ? schedule() : stop());
		const io = new IntersectionObserver(
			(entries) => {
				near = entries[entries.length - 1].isIntersecting;
				sync();
			},
			// The scroll frame's own margin, so the loop and the scroll draws start
			// and stop together.
			{ rootMargin: '25% 0px' },
		);
		io.observe(el);
		document.addEventListener('visibilitychange', sync);

		return () => {
			unsubscribe();
			ro.disconnect();
			io.disconnect();
			document.removeEventListener('visibilitychange', sync);
			stop();
		};
	});

	/*
	 * Bands away from the viewport hold their flashes. A running flash keeps
	 * ticking however far off screen its band is, and a field is several
	 * screens tall — so most of that work was going to bulbs nobody could see.
	 * A held band resumes mid-phase before it scrolls back into view.
	 */
	let band_io: IntersectionObserver | null = null;
	function holdWhenAway(el: HTMLElement) {
		if (typeof IntersectionObserver === 'undefined') return;
		band_io ??= new IntersectionObserver(
			(entries) => {
				for (const entry of entries)
					(entry.target as HTMLElement).toggleAttribute(
						'data-away',
						!entry.isIntersecting,
					);
			},
			// Lead enough to cover a flash's bloom and flare past its band's edge.
			{ rootMargin: '240px 0px' },
		);
		band_io.observe(el);
		return {
			destroy() {
				band_io?.unobserve(el);
			},
		};
	}
</script>

<div bind:this={bg_el} class="bg" aria-hidden="true" style:mask-image={mask}>
	<canvas bind:this={canvas_el} class:ready></canvas>
	{#each band_list as band (band.b)}
		<div
			class="band"
			use:holdWhenAway
			style:--top="{(band.b * 100) / shown_bands}%"
			style:--height="{100 / shown_bands}%">
			{#if flashes}
				{#each FLASHES as f, i (i)}
					<span
						class="flash"
						style:--x="{(band.mirror ? 100 - f.x : f.x) + band.dx}%"
						style:--y="{f.y}%"
						style:--period="{f.period + band.b * 1.7}s"
						style:--delay="{f.delay - band.b * 3.4}s">
					</span>
				{/each}
			{/if}
		</div>
	{/each}
	<span class="grain"></span>
</div>

<style>
	.bg {
		position: absolute;
		inset: 0;
		overflow: clip;
		pointer-events: none;
		/* The mask is a prop: densest at the edges and clear behind the copy is
		   the default — the same thing a photographer does by putting the subject
		   in the plane of focus — but a section with copy all the way down needs
		   to make that trade differently. */
	}
	/* The window onto the field (see the script). Height and the translate that
	   anchors it are written by each draw; until the first one there is nothing
	   to show, and the fade keeps the discs from popping in after hydration. */
	canvas {
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		height: 0;
		opacity: 0;
		transition: opacity 400ms ease;
		&.ready {
			opacity: 1;
		}
	}
	/* One screenful of placement. Percentage positions inside resolve against
	   this rather than against the whole section, which is what keeps the
	   spacing constant however tall the section grows. */
	.band {
		position: absolute;
		top: var(--top);
		left: 0;
		right: 0;
		height: var(--height);
	}
	/* See holdWhenAway. :global because the attribute is set from script —
	   Svelte would drop a scoped selector it can't see matched in the markup. */
	.band:global([data-away]) .flash {
		animation-play-state: paused;
	}

	/*
	 * A flashbulb somewhere in the crowd. The whole event is over in about 4% of
	 * the cycle — a press pit is not a strobe, it is long dark stretches with the
	 * occasional pop — and the periods are coprime-ish and offset per band so two
	 * never land together.
	 */
	.flash {
		position: absolute;
		left: var(--x);
		top: var(--y);
		width: 3px;
		aspect-ratio: 1;
		margin: -1.5px;
		border-radius: 50%;
		opacity: 0;
		background: #fff;
		/* The bloom does the work — the source itself is a couple of pixels. */
		box-shadow:
			0 0 6px 3px rgba(255, 255, 255, 0.9),
			0 0 26px 12px rgba(255, 244, 214, 0.5),
			0 0 70px 34px rgba(255, 226, 150, 0.22);
		animation: pop var(--period) linear var(--delay) infinite;
		/* Promote to its own layer: the pop only varies opacity/scale, and without
		   this the static 3-layer shadow was re-rasterized on every frame of it. */
		will-change: transform, opacity;
	}
	/* The horizontal flare an anamorphic-ish lens throws off a point that
	   bright. Scales with the pop, so it arrives and leaves with it. */
	.flash::before {
		content: '';
		position: absolute;
		top: 50%;
		left: 50%;
		width: 180px;
		height: 2px;
		translate: -50% -50%;
		background: linear-gradient(
			90deg,
			transparent,
			rgba(255, 240, 200, 0.55) 42%,
			rgba(255, 255, 255, 0.8) 50%,
			rgba(255, 240, 200, 0.55) 58%,
			transparent
		);
		filter: blur(1px);
	}
	@keyframes pop {
		0%,
		100% {
			opacity: 0;
			scale: 0.4;
		}
		/* Rise is faster than the fall — a bulb dumps its charge, then the
		   phosphor and the eye both take a moment to let go. Keyframe stops
		   must stay ≥ 1%: the minifier strips the leading zero from 0.6% and
		   kit's inlineStyleThreshold re-parse rejects the bare `.6%`. */
		1% {
			opacity: 1;
			scale: 1.15;
		}
		2% {
			opacity: 0.85;
			scale: 1;
		}
		4% {
			opacity: 0;
			scale: 0.8;
		}
	}

	/* Film grain over the whole thing, so the bokeh sits in an image instead of
	   floating on a flat panel. */
	.grain {
		position: absolute;
		inset: 0;
		opacity: 0.3;
		mix-blend-mode: overlay;
		background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='180' height='180' filter='url(%23n)'/%3E%3C/svg%3E");
	}
	/* The flashes go entirely under reduced motion: a bulb firing is the one
	   thing here that can't be expressed as a still. (The discs hold still in
	   the script.) */
	@media (prefers-reduced-motion: reduce) {
		.flash {
			display: none;
		}
	}
</style>
