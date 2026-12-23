<script lang="ts">
	/**
	 * One second of Calamity, animated by the visitor: pull the clay monster into a
	 * pose, take a picture, twelve times. It plays back at twelve frames a second
	 * with explosions put in behind the figures, the way the film was finished.
	 */
	import { ripple } from '@delightstack/utilities';
	import { whenScrollRests } from '../scroll-rest.ts';
	import type { Shot, StopMotionStage } from '../stop-motion-stage.ts';

	const FRAMES = 12;
	const FPS = 12;
	/** How many times the second plays before it rests on its last frame. */
	const LOOPS = 4;
	const WIDTH = 960;
	const HEIGHT = 540;

	let { failed = $bindable(false) }: { failed?: boolean } = $props();

	let host = $state<HTMLElement>();
	let canvas = $state<HTMLCanvasElement>();
	let screen = $state<HTMLCanvasElement>();
	let stage = $state.raw<StopMotionStage>();
	let near = $state(false);

	let shots = $state.raw<Shot[]>([]);
	let moved = $state(false);
	let grabbing = $state(false);
	let playing = $state(false);
	/** The finished second has been seen at least once. */
	let watched = $state(false);
	/** Counts pictures taken, to replay the shutter's blink. */
	let blinks = $state(0);

	const finished = $derived(shots.length === FRAMES);

	$effect(() => {
		if (!host) return;
		const loader = new IntersectionObserver(([entry]) => (near = entry.isIntersecting), {
			rootMargin: '120% 0px',
		});
		loader.observe(host);
		return () => loader.disconnect();
	});

	$effect(() => {
		if (!near || !canvas || failed) return;
		const target = canvas;
		let left = false;
		let created: StopMotionStage | undefined;
		let cancelWait = () => {};
		const rest = new Promise<void>((resolve) => {
			cancelWait = whenScrollRests(resolve);
		});
		import('../stop-motion-stage.ts')
			.then(async ({ createStopMotionStage }) => {
				await rest;
				if (left) return;
				return createStopMotionStage({
					canvas: target,
					onMove: () => {
						moved = true;
						stop();
					},
					onGrab: (held) => (grabbing = held),
				});
			})
			.then((made) => {
				if (!made) return;
				if (left) return made.destroy();
				created = made;
				stage = made;
			})
			.catch(() => {
				if (!left) failed = true;
			});
		return () => {
			left = true;
			cancelWait();
			created?.destroy();
			stage = undefined;
			grabbing = false;
			stop();
		};
	});

	function take() {
		if (finished) return;
		stop();
		const shot = stage?.take();
		if (!shot) return;
		shots = [...shots, shot];
		blinks += 1;
		if (shots.length === FRAMES) play();
	}
	function startOver() {
		stop();
		shots = [];
		moved = false;
		watched = false;
		stage?.reset();
	}

	// ---- playback
	let timer: ReturnType<typeof setInterval> | undefined;
	function stop() {
		clearInterval(timer);
		timer = undefined;
		playing = false;
	}
	$effect(() => stop);

	function play() {
		stop();
		const ctx = screen?.getContext('2d');
		if (!ctx || !shots.length) return;
		playing = true;
		const loops = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : LOOPS;
		let tick = 0;
		const step = () => {
			if (tick >= shots.length * loops) {
				if (finished) watched = true;
				stop();
				return;
			}
			if (finished && tick >= shots.length) watched = true;
			composite(ctx, shots[tick % shots.length], tick % shots.length);
			tick += 1;
		};
		step();
		timer = setInterval(step, 1000 / FPS);
	}

	// ---- the effects, drawn between the two layers of every picture
	function dice(seed: number) {
		let n = (seed * 7919 + 13) % 2147483647;
		return () => {
			n = (n * 16807) % 2147483647;
			return n / 2147483647;
		};
	}
	type Ctx = CanvasRenderingContext2D;
	function puff(ctx: Ctx, x: number, y: number, r: number, stops: [number, string][]) {
		const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
		for (const [at, color] of stops) gradient.addColorStop(at, color);
		ctx.fillStyle = gradient;
		ctx.beginPath();
		ctx.arc(x, y, r, 0, Math.PI * 2);
		ctx.fill();
	}
	/** A fireball that opens, burns down to orange, and leaves smoke. `age` in frames. */
	function explosion(
		ctx: Ctx,
		x: number,
		y: number,
		size: number,
		age: number,
		seed: number,
	) {
		if (age < 0) return;
		const random = dice(seed);
		const heat = Math.max(0, 1 - age / 5.5);
		const grown = 1 - (1 - Math.min(1, (age + 1) / 5)) ** 2.2;
		for (let i = 0; i < 16; i++) {
			const angle = random() * Math.PI * 2;
			const out = random() ** 0.6 * size * grown;
			const px = x + Math.cos(angle) * out;
			const py = y + Math.sin(angle) * out * 0.8 - age * size * 0.07;
			const r = size * (0.32 + random() * 0.42) * (0.55 + grown * 0.6);
			const dark = 18 + random() * 26;
			const smoke = Math.min(0.62, age * 0.14);
			puff(ctx, px, py - size * 0.12, r * 1.15, [
				[0, `rgb(${dark} ${dark * 0.86} ${dark * 0.8} / ${smoke})`],
				[0.45, `rgb(${dark} ${dark * 0.86} ${dark * 0.8} / ${smoke * 0.72})`],
				[0.78, `rgb(${dark} ${dark * 0.86} ${dark * 0.8} / ${smoke * 0.2})`],
				[1, `rgb(${dark} ${dark * 0.86} ${dark * 0.8} / 0)`],
			]);
			if (random() > heat * 1.25) continue;
			ctx.globalCompositeOperation = 'screen';
			const core = r * (0.5 + heat * 0.5);
			puff(ctx, px, py, core, [
				[
					0,
					`rgb(255 ${Math.round(150 + heat * 95)} ${Math.round(60 + heat * 130)} / ${0.3 + heat * 0.62})`,
				],
				[0.35, `rgb(255 ${Math.round(110 + heat * 60)} 34 / ${0.2 + heat * 0.6})`],
				[0.7, `rgb(190 44 8 / ${heat * 0.34})`],
				[1, 'rgb(120 16 0 / 0)'],
			]);
			ctx.globalCompositeOperation = 'source-over';
		}
		// Bits of city.
		ctx.fillStyle = '#120d0a';
		for (let i = 0; i < 22; i++) {
			const angle = -Math.PI * random();
			const speed = size * (0.35 + random() * 0.55);
			const px = x + Math.cos(angle) * speed * (age + 1) * 0.42;
			const py =
				y + Math.sin(angle) * speed * (age + 1) * 0.42 + age * age * size * 0.035;
			const s = 2 + random() * 6;
			ctx.save();
			ctx.translate(px, py);
			ctx.rotate(random() * 6 + age);
			ctx.fillRect(-s / 2, -s / 2, s, s * 0.7);
			ctx.restore();
		}
	}
	function gunfire(ctx: Ctx, shot: Shot, frame: number) {
		if (frame % 2) return;
		const random = dice(frame + 40);
		const a = { x: shot.muzzle.x * WIDTH, y: shot.muzzle.y * HEIGHT };
		const b = {
			x: shot.chest.x * WIDTH - 34 + random() * 30,
			y: shot.chest.y * HEIGHT - 40 + random() * 80,
		};
		ctx.globalCompositeOperation = 'screen';
		puff(ctx, a.x + 8, a.y, 22, [
			[0, 'rgb(255 246 205 / 0.95)'],
			[0.35, 'rgb(255 196 84 / 0.6)'],
			[1, 'rgb(255 120 20 / 0)'],
		]);
		const from = 0.18 + random() * 0.2;
		const line = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
		line.addColorStop(from, 'rgb(255 214 120 / 0)');
		line.addColorStop(from + 0.3, 'rgb(255 236 170 / 0.95)');
		line.addColorStop(from + 0.34, 'rgb(255 236 170 / 0)');
		ctx.strokeStyle = line;
		ctx.lineWidth = 3;
		ctx.beginPath();
		ctx.moveTo(a.x, a.y);
		ctx.lineTo(b.x, b.y);
		ctx.stroke();
		ctx.globalCompositeOperation = 'source-over';
		// Clay where it lands.
		puff(ctx, b.x, b.y, 17, [
			[0, 'rgb(255 224 160 / 0.9)'],
			[0.4, 'rgb(226 134 74 / 0.55)'],
			[1, 'rgb(150 84 50 / 0)'],
		]);
		ctx.fillStyle = '#8a5434';
		for (let i = 0; i < 7; i++) {
			const angle = Math.PI * (0.6 + random() * 0.9);
			const out = 10 + random() * 26;
			ctx.fillRect(b.x + Math.cos(angle) * out, b.y - Math.sin(angle) * out, 3, 3);
		}
	}
	function composite(ctx: Ctx, shot: Shot, frame: number) {
		ctx.globalCompositeOperation = 'source-over';
		ctx.drawImage(shot.set, 0, 0);
		// Only the finished second gets its effects; a test play shows the pictures.
		if (finished) {
			explosion(ctx, WIDTH * 0.36, HEIGHT * 0.5, 74, frame - 1, 3);
			explosion(ctx, WIDTH * 0.8, HEIGHT * 0.3, 120, frame - 5, 8);
			explosion(ctx, shot.chest.x * WIDTH - 60, HEIGHT * 0.44, 150, frame - 8, 21);
		}
		ctx.drawImage(shot.figures, 0, 0);
		if (finished) gunfire(ctx, shot, frame);
	}

	/** Paints a picture into a small canvas: the filmstrip and the onion skin. */
	const print = (shot: Shot, layer: 'both' | 'figures') => (el: HTMLCanvasElement) => {
		const ctx = el.getContext('2d');
		if (!ctx) return;
		ctx.clearRect(0, 0, el.width, el.height);
		if (layer === 'both') ctx.drawImage(shot.set, 0, 0, el.width, el.height);
		ctx.drawImage(shot.figures, 0, 0, el.width, el.height);
	};

	function onkeydown(e: KeyboardEvent) {
		if (finished) return;
		const step = {
			ArrowLeft: [-0.06, 0],
			ArrowRight: [0.06, 0],
			ArrowUp: [0, 0.05],
			ArrowDown: [0, -0.05],
		}[e.key];
		if (!step) return;
		e.preventDefault();
		stage?.nudge(step[0], step[1]);
	}

	const previous = $derived(shots.at(-1));
	const status = $derived(
		watched ? 'That was one second. I added the explosions. Calamity runs 5:40.' : '',
	);
</script>

{#if !failed}
	<div class="stop-motion" bind:this={host} data-md="skip">
		<div class="monitor" class:live={stage}>
			{#key near}
				<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions, a11y_no_interactive_element_to_noninteractive_role -->
				<canvas
					class="set"
					class:done={finished}
					bind:this={canvas}
					tabindex="0"
					role="application"
					aria-label="A clay monster on a cardboard street. Drag its body, head or hands to pose it. Left and right arrows walk it, up and down lean it."
					{onkeydown}>
				</canvas>
			{/key}
			{#if previous && !playing}
				{#key previous}
					<canvas
						class="onion"
						class:shown={grabbing}
						width={WIDTH}
						height={HEIGHT}
						aria-hidden="true"
						{@attach print(previous, 'figures')}>
					</canvas>
				{/key}
			{/if}
			<canvas
				class="playback"
				class:shown={playing || (watched && finished)}
				bind:this={screen}
				width={WIDTH}
				height={HEIGHT}
				aria-hidden="true">
			</canvas>
			{#key blinks}
				{#if blinks}<div class="blink" aria-hidden="true"></div>{/if}
			{/key}
			<span class="hint" class:gone={moved || shots.length || !stage} aria-hidden="true">
				Move the monster
			</span>
		</div>

		<ol class="strip" aria-label="Pictures taken">
			{#each Array(FRAMES) as _, i (i)}
				{@const shot = shots[i]}
				<li class:next={i === shots.length}>
					{#if shot}
						{#key shot}
							<canvas width="160" height="90" {@attach print(shot, 'both')}></canvas>
						{/key}
					{/if}
				</li>
			{/each}
		</ol>

		<div class="controls">
			{#if finished}
				<button
					type="button"
					class="primary"
					onclick={play}
					disabled={playing}
					{@attach ripple()}>
					<svg viewBox="0 0 24 24" aria-hidden="true">
						<path d="M8 5.5v13l10.5-6.5z" />
					</svg>
					Play it again
				</button>
			{:else}
				<button
					type="button"
					class="primary"
					onclick={take}
					disabled={!stage}
					{@attach ripple()}>
					<span class="shutter" aria-hidden="true"></span>
					Take picture
				</button>
				{#if shots.length > 1}
					<button type="button" onclick={play} {@attach ripple()}>Play</button>
				{/if}
			{/if}
			{#if shots.length}
				<button type="button" onclick={startOver} {@attach ripple()}>Start over</button>
			{/if}
			{#if !finished}
				<span class="count" aria-live="polite">{shots.length} / {FRAMES}</span>
			{/if}
			<p role="status">{status}</p>
		</div>
	</div>
{/if}

<style>
	.stop-motion {
		--accent: #6c63ff;
	}
	.monitor {
		position: relative;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		border-radius: 12px;
		background: #0b1420;

		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: 24px;
		}
	}
	.monitor canvas {
		position: absolute;
		inset: 0;
		display: block;
		width: 100%;
		height: 100%;
	}
	.set {
		opacity: 0;
		touch-action: pan-y;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
		-webkit-tap-highlight-color: transparent;
		transition: opacity 500ms ease;

		.live & {
			opacity: 1;
		}
		/* The film covers the set once it's shot. */
		&.done {
			pointer-events: none;
		}
		&:global([data-grip='over']) {
			cursor: grab;
		}
		&:global([data-grip='held']) {
			cursor: grabbing;
		}
		&:focus-visible {
			outline: 2px solid #00d6ff;
			outline-offset: -4px;
		}
	}
	/* Where it stood in the last picture, only while you are moving it. */
	.onion {
		opacity: 0;
		pointer-events: none;
		transition: opacity 200ms ease;

		&.shown {
			opacity: 0.4;
		}
	}
	.playback {
		visibility: hidden;
		pointer-events: none;

		&.shown {
			visibility: visible;
		}
	}
	/* The shutter closing: one dark blink per picture. */
	.blink {
		position: absolute;
		inset: 0;
		background: #000;
		pointer-events: none;
		opacity: 0;
		animation: shutter 220ms ease-out;
	}
	@keyframes shutter {
		0% {
			opacity: 0.75;
		}
		100% {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.blink {
			animation: none;
		}
	}
	.hint {
		position: absolute;
		left: 50%;
		bottom: 1rem;
		padding: 0.5rem 0.9rem;
		translate: -50% 0;
		border-radius: 999px;
		background: oklch(0.2 0.05 285 / 0.85);
		color: #fff;
		font-size: 0.95rem;
		font-weight: 700;
		white-space: nowrap;
		pointer-events: none;
		transition:
			opacity 200ms ease,
			translate 200ms ease;

		&.gone {
			opacity: 0;
			translate: -50% 6px;
		}
	}

	.strip {
		display: grid;
		grid-template-columns: repeat(12, minmax(0, 1fr));
		gap: 6px;
		margin: 0.75rem 0 0;
		padding: 0;
		list-style: none;

		@media (max-width: 640px) {
			grid-template-columns: repeat(6, minmax(0, 1fr));
		}
		li {
			aspect-ratio: 16 / 9;
			margin: 0;
			overflow: hidden;
			border-radius: 4px;
			background: oklch(1 0 0 / 0.06);

			&.next {
				background: oklch(from var(--accent) l c h / 0.32);
			}
		}
		canvas {
			display: block;
			width: 100%;
			height: 100%;
		}
	}

	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
		margin-top: 1rem;

		p {
			flex: 1 1 16rem;
			margin: 0;
			font-size: 1.05rem;
			line-height: 1.5;

			/* Two lines are kept free on a phone, so the page holds still when they come. */
			@media (max-width: 640px) {
				flex-basis: 100%;
				min-height: 3em;
			}
		}
	}
	.count {
		margin-inline: 0.4rem;
		font-family: var(--font-mono);
		font-size: 0.85rem;
		font-variant-numeric: tabular-nums;
		color: oklch(1 0 0 / 0.7);
	}
	button {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: 0.6rem;
		min-height: 44px;
		padding: 0 1.1rem;
		overflow: hidden;
		border: 1px solid oklch(1 0 0 / 0.2);
		border-radius: 999px;
		background: oklch(1 0 0 / 0.05);
		color: #fff;
		font: inherit;
		font-size: 0.95rem;
		font-weight: 700;
		cursor: pointer;
		transition:
			background-color 300ms ease,
			border-color 300ms ease,
			opacity 300ms ease,
			scale 160ms ease,
			translate 160ms ease;

		&:hover {
			transition:
				scale 160ms ease,
				translate 160ms ease;
			background: oklch(1 0 0 / 0.14);
			border-color: oklch(1 0 0 / 0.4);
		}
		&:active {
			scale: 0.96;
			translate: 0 1px;
		}
		&:disabled {
			opacity: 0.5;
			cursor: default;
		}
		&:focus-visible {
			outline: 2px solid #00d6ff;
			outline-offset: 2px;
		}
		&.primary {
			padding-left: 0.8rem;
			border-color: transparent;
			background: oklch(from var(--accent) 0.5 c h);

			&:hover {
				background: oklch(from var(--accent) 0.58 c h);
			}
		}
		svg {
			width: 20px;
			height: 20px;
			fill: currentColor;
		}
	}
	.shutter {
		width: 22px;
		height: 22px;
		border: 2px solid #fff;
		border-radius: 50%;
		background: radial-gradient(#fff 0 52%, transparent 56%);
	}
</style>
