<script lang="ts">
	import { ripple } from '@delightstack/utilities';
	import { Button } from '@delightstack/components/actions';
	import PlayFilm from '#lib/components/about/primitives/PlayFilm.svelte';
	import {
		Input,
		Loop,
		type Action,
		type Game,
		type StagePointer,
	} from '#lib/games/engine.ts';
	import type { GameInfo } from '#lib/games/catalog.ts';
	import type { Attachment } from 'svelte/attachments';

	let {
		info,
		load,
	}: {
		info: GameInfo;
		/** Lazily imports the game's module, so its code loads only here. */
		load: () => Promise<{ default: () => Game }>;
	} = $props();

	const KEY_ACTIONS: Record<string, Action> = {
		ArrowLeft: 'left',
		ArrowRight: 'right',
		ArrowUp: 'up',
		ArrowDown: 'down',
		KeyA: 'left',
		KeyD: 'right',
		KeyW: 'up',
		KeyS: 'down',
		Enter: 'confirm',
		Space: 'confirm',
	};
	const actionOf = (code: string): Action | undefined =>
		info.bindings?.[code] ?? KEY_ACTIONS[code];
	/** Starts and resumes, whatever the game itself uses these two for. */
	const isStartKey = (code: string) => code === 'Enter' || code === 'Space';

	let stage = $state<HTMLDivElement>();
	let canvas = $state<HTMLCanvasElement>();
	let pad = $state<HTMLDivElement>();

	let status = $state<'loading' | 'ready' | 'playing' | 'error'>('loading');
	let start_requested = $state(false);
	let manual_pause = $state(false);
	let tab_hidden = $state(false);
	let offscreen = $state(false);
	let window_blurred = $state(false);
	let cursor = $state('default');
	let muted = $state(false);
	let lit = $state<Record<'left' | 'right' | 'up' | 'down', boolean>>({
		left: false,
		right: false,
		up: false,
		down: false,
	});

	const running = $derived(
		status === 'playing' && !manual_pause && !tab_hidden && !offscreen && !window_blurred,
	);
	/** Paused in a way only the visitor can undo (or should at least notice). */
	const show_paused = $derived(status === 'playing' && (manual_pause || window_blurred));

	const input = new Input();
	let game: Game | null = null;
	let loop: Loop | null = null;
	let ctx: CanvasRenderingContext2D | null = null;

	function paint() {
		if (!game || !ctx || !canvas) return;
		ctx.setTransform(canvas.width / game.width, 0, 0, canvas.height / game.height, 0, 0);
		ctx.imageSmoothingQuality = 'high';
		game.draw(ctx);
		cursor = game.cursor?.() ?? 'default';
		muted = !!game.muted;
	}

	function toggleMute() {
		if (!game) return;
		game.muted = muted = !game.muted;
		stage?.focus({ preventScroll: true });
	}

	function start() {
		if (status === 'loading') {
			start_requested = true;
			return;
		}
		if (status !== 'ready') return;
		status = 'playing';
		stage?.focus({ preventScroll: true });
	}

	function restart() {
		if (!game) return;
		input.releaseAll();
		game.reset();
		manual_pause = false;
		if (status === 'ready') start();
		paint();
		stage?.focus({ preventScroll: true });
	}

	function resume() {
		manual_pause = false;
		window_blurred = false;
		stage?.focus({ preventScroll: true });
	}

	// Load the module and its art, then draw the opening frame under the poster.
	$effect(() => {
		let cancelled = false;
		const el = canvas;
		if (!el) return;
		load()
			.then(async (mod) => {
				const g = mod.default();
				await g.load();
				if (cancelled) return g.destroy();
				game = g;
				ctx = el.getContext('2d');
				loop = new Loop(g, input, paint);
				paint();
				status = 'ready';
				if (start_requested) start();
			})
			.catch((e) => {
				console.error('Game failed to load', e);
				if (!cancelled) status = 'error';
			});
		// The browser can lose a canvas's pixels (a graphics driver reset). A paused
		// game has no next frame to paint over it.
		const repaint = () => requestAnimationFrame(paint);
		el.addEventListener('contextrestored', repaint);
		return () => {
			cancelled = true;
			el.removeEventListener('contextrestored', repaint);
			loop?.stop();
			game?.setRunning?.(false);
			game?.destroy();
			game = null;
			loop = null;
			ctx = null;
		};
	});

	// Run only while someone can see it and is with it.
	$effect(() => {
		// Read first: an early return before it would leave the effect with no
		// dependency, and it would never run again.
		const run = running;
		if (!loop || !game) return;
		if (run) {
			loop.start();
			game.setRunning?.(true);
		} else {
			loop.stop();
			game.setRunning?.(false);
			input.releaseAll();
		}
	});

	// Backing store at device resolution, so the art stays crisp at any size.
	$effect(() => {
		const el = canvas;
		if (!el) return;
		const observer = new ResizeObserver(([entry]) => {
			const box = entry.devicePixelContentBoxSize?.[0];
			const w = box
				? box.inlineSize
				: Math.round(entry.contentRect.width * devicePixelRatio);
			const h = box
				? box.blockSize
				: Math.round(entry.contentRect.height * devicePixelRatio);
			if (el.width === w && el.height === h) return;
			el.width = w;
			el.height = h;
			paint();
		});
		observer.observe(el);
		return () => observer.disconnect();
	});

	// Pause when the tab hides, the window loses focus, or the stage scrolls away.
	$effect(() => {
		const el = stage;
		if (!el) return;
		const onVisibility = () => (tab_hidden = document.hidden);
		const onBlur = () => {
			window_blurred = true;
			input.releaseAll();
		};
		const onFocus = () => (window_blurred = false);
		onVisibility();
		document.addEventListener('visibilitychange', onVisibility);
		window.addEventListener('blur', onBlur);
		window.addEventListener('focus', onFocus);
		const observer = new IntersectionObserver(
			([entry]) => (offscreen = entry.intersectionRatio < 0.3),
			{ threshold: [0, 0.3, 0.6, 1] },
		);
		observer.observe(el);
		return () => {
			document.removeEventListener('visibilitychange', onVisibility);
			window.removeEventListener('blur', onBlur);
			window.removeEventListener('focus', onFocus);
			observer.disconnect();
		};
	});

	if (import.meta.env.DEV) {
		// Read by the speed check: frames stepped since load.
		$effect(() => {
			const debug = window as Window & {
				__game?: { steps: () => number; running: () => boolean };
			};
			debug.__game = { steps: () => loop?.steps ?? 0, running: () => !!loop?.running };
			return () => delete debug.__game;
		});
	}

	function onKeydown(e: KeyboardEvent) {
		if (e.metaKey || e.ctrlKey || e.altKey) return;
		if (e.key === 'Escape') {
			// Consumed: in the home page's modal the first Escape only leaves the
			// game, and the dialog's own Escape (which skips handled events)
			// closes it on the next press.
			e.preventDefault();
			stage?.blur();
			return;
		}
		const action = actionOf(e.code);
		if (!action) return;
		// The game has the keyboard while it has focus: no page scroll.
		e.preventDefault();
		if (status !== 'playing') {
			if (isStartKey(e.code)) start();
			return;
		}
		if (show_paused) {
			if (isStartKey(e.code)) resume();
			return;
		}
		// Held keys repeat on the game's own clock, not the OS's.
		if (!e.repeat) input.press(action, `key:${e.code}`);
	}

	function onKeyup(e: KeyboardEvent) {
		const action = actionOf(e.code);
		if (action) input.release(action, `key:${e.code}`);
	}

	function stagePoint(e: PointerEvent, type: StagePointer['type']): StagePointer | null {
		if (!game || !canvas) return null;
		const rect = canvas.getBoundingClientRect();
		return {
			type,
			x: ((e.clientX - rect.left) / rect.width) * game.width,
			y: ((e.clientY - rect.top) / rect.height) * game.height,
		};
	}

	function onPointer(e: PointerEvent, type: StagePointer['type']) {
		if (type === 'down') stage?.focus({ preventScroll: true });
		if (!running || !game?.pointer) return;
		const point = stagePoint(e, type);
		if (!point) return;
		game.pointer(point);
		cursor = game.cursor?.() ?? 'default';
	}

	// The touch pad: every finger maps to the direction(s) under it, so a thumb
	// can slide from one arrow to the next, and two fingers can hold two.
	const fingers = new Map<number, Action[]>();

	function padZone(e: PointerEvent): Action[] {
		if (!pad) return [];
		const r = pad.getBoundingClientRect();
		const dx = e.clientX - (r.left + r.width / 2);
		const dy = e.clientY - (r.top + r.height / 2);
		if (Math.hypot(dx, dy) < r.width * 0.12) return [];
		// Eight 45° sectors: the diagonals hold two directions.
		const sector = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
		const SECTORS: Record<string, Action[]> = {
			'0': ['right'],
			'1': ['right', 'down'],
			'2': ['down'],
			'3': ['down', 'left'],
			'4': ['left'],
			'-4': ['left'],
			'-3': ['left', 'up'],
			'-2': ['up'],
			'-1': ['up', 'right'],
		};
		return SECTORS[String(sector)] ?? [];
	}

	function syncLit() {
		const all = new Set([...fingers.values()].flat());
		lit = {
			left: all.has('left'),
			right: all.has('right'),
			up: all.has('up'),
			down: all.has('down'),
		};
	}

	function padMove(e: PointerEvent) {
		if (!fingers.has(e.pointerId)) return;
		const next = padZone(e);
		const prev = fingers.get(e.pointerId) ?? [];
		const source = `pad:${e.pointerId}`;
		for (const a of prev) if (!next.includes(a)) input.release(a, source);
		for (const a of next) if (!prev.includes(a)) input.press(a, source);
		fingers.set(e.pointerId, next);
		syncLit();
	}

	function padDown(e: PointerEvent) {
		e.preventDefault();
		pad?.setPointerCapture(e.pointerId);
		if (status === 'ready') start();
		fingers.set(e.pointerId, []);
		padMove(e);
	}

	function padUp(e: PointerEvent) {
		input.releaseSource(`pad:${e.pointerId}`);
		fingers.delete(e.pointerId);
		syncLit();
	}

	/** A touch button that holds its action while a finger is on it. */
	const holds =
		(action: Action): Attachment<HTMLButtonElement> =>
		(el) => {
			const down = (e: PointerEvent) => {
				e.preventDefault();
				el.setPointerCapture(e.pointerId);
				if (status === 'ready') start();
				input.press(action, `button:${e.pointerId}`);
			};
			const up = (e: PointerEvent) => input.releaseSource(`button:${e.pointerId}`);
			el.addEventListener('pointerdown', down);
			el.addEventListener('pointerup', up);
			el.addEventListener('pointercancel', up);
			return () => {
				el.removeEventListener('pointerdown', down);
				el.removeEventListener('pointerup', up);
				el.removeEventListener('pointercancel', up);
			};
		};
</script>

<div
	class="player"
	style:--w={info.width}
	style:--h={info.height}
	style:--accent={info.accent}>
	<div class="frame">
		<!-- The game surface takes keyboard focus and its keys, the way an
		     ARIA application region is meant to; Svelte's lint counts
		     `application` as non-interactive. -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
		<div
			bind:this={stage}
			class="stage"
			role="application"
			aria-roledescription="game"
			aria-label="{info.title}. {info.keys}. Escape leaves the game."
			tabindex="0"
			onkeydown={onKeydown}
			onkeyup={onKeyup}
			onfocusout={() => input.releaseSource('key:')}>
			<canvas
				bind:this={canvas}
				style:cursor
				onpointermove={(e) => onPointer(e, 'move')}
				onpointerdown={(e) => onPointer(e, 'down')}
				onpointerup={(e) => onPointer(e, 'up')}
				onpointerleave={(e) => onPointer(e, 'leave')}
				oncontextmenu={(e) => e.preventDefault()}>
			</canvas>
		</div>

		{#if status === 'error'}
			<div class="cover">
				<p class="note">Couldn't load the game. Reload the page to try again.</p>
			</div>
		{:else if status !== 'playing'}
			<div class="cover poster">
				<PlayFilm
					label={start_requested ? 'Loading' : 'Play'}
					title={info.title}
					color={info.accent}
					onclick={start} />
			</div>
		{:else if show_paused}
			<div class="cover">
				<PlayFilm
					label="Resume"
					title={info.title}
					color={info.accent}
					onclick={resume} />
			</div>
		{/if}
	</div>

	<div class="bar">
		<div class="buttons">
			<Button
				icon
				translucent
				tooltip={manual_pause ? 'Resume' : 'Pause'}
				aria-label={manual_pause ? 'Resume' : 'Pause'}
				disabled={status !== 'playing'}
				onclick={() => (manual_pause ? resume() : (manual_pause = true))}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					{#if manual_pause}
						<polygon points="9,6 18,12 9,18" fill="currentColor" />
					{:else}
						<rect x="7" y="6" width="3.5" height="12" rx="1" fill="currentColor" />
						<rect x="13.5" y="6" width="3.5" height="12" rx="1" fill="currentColor" />
					{/if}
				</svg>
			</Button>
			<Button
				icon
				translucent
				tooltip="Restart"
				aria-label="Restart"
				disabled={status === 'loading' || status === 'error'}
				onclick={restart}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path
						d="M5 12a7 7 0 1 0 2.05-4.95M5 4v4h4"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round" />
				</svg>
			</Button>
			{#if info.sound}
				<Button
					icon
					translucent
					tooltip={muted ? 'Unmute' : 'Mute'}
					aria-label={muted ? 'Unmute' : 'Mute'}
					disabled={status === 'loading' || status === 'error'}
					onclick={toggleMute}>
					<svg viewBox="0 0 24 24" aria-hidden="true">
						<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
						<path
							d={muted
								? 'M15.5 9.5l5 5M20.5 9.5l-5 5'
								: 'M15 9.2a4 4 0 0 1 0 5.6M17.5 6.7a7.5 7.5 0 0 1 0 10.6'}
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round" />
					</svg>
				</Button>
			{/if}
		</div>
		<p class="hint keys">{info.keys}</p>
		<p class="hint touch" data-md="skip">{info.touch}</p>
	</div>

	<div class="touch-controls" class:padless={info.padless}>
		<div
			bind:this={pad}
			class="pad"
			role="group"
			aria-label="Direction pad"
			onpointerdown={padDown}
			onpointermove={padMove}
			onpointerup={padUp}
			onpointercancel={padUp}
			oncontextmenu={(e) => e.preventDefault()}
			{@attach ripple()}>
			{#each ['up', 'right', 'down', 'left'] as const as dir (dir)}
				<span class="arrow {dir}" class:lit={lit[dir]} aria-hidden="true">
					<svg viewBox="0 0 24 24">
						<polygon points="6,15 12,8 18,15" fill="currentColor" />
					</svg>
				</span>
			{/each}
		</div>
		{#if info.buttons}
			<div class="acts">
				{#each info.buttons as button (button.action)}
					<button
						type="button"
						class="act"
						{@attach holds(button.action)}
						{@attach ripple()}>
						{button.label}
					</button>
				{/each}
			</div>
		{/if}
	</div>
</div>

<style>
	.player {
		display: grid;
		justify-items: center;
		gap: var(--space-3);
		/* Nothing here selects, magnifies or calls up a callout on a long press. */
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
		/* As large as the viewport allows at the movie's own aspect ratio: full
		   width on a phone, and on a desktop as tall as the screen minus the
		   site header, the title above and the control bar below. The home
		   page's modal (its margin, padding and title) happens to take the
		   same room. */
		--chrome: 19.5rem;
		--stage-width: min(100%, calc((100svh - var(--chrome)) * var(--w) / var(--h)));
	}

	.frame {
		position: relative;
		width: var(--stage-width);
		aspect-ratio: var(--w) / var(--h);
		background: #000;
		outline: 1px solid oklch(from var(--accent) l c h / 0.25);
	}

	.stage {
		position: absolute;
		inset: 0;
		touch-action: none;
		&:focus-visible {
			outline: 2px solid var(--accent);
			outline-offset: 3px;
		}
	}

	canvas {
		display: block;
		width: 100%;
		height: 100%;
		touch-action: none;
	}

	.cover {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		background: rgb(0 0 0 / 0.65);
		--play-film-offset: 0;
	}
	/* The start button is the one thing to do here, so it's drawn larger. */
	.poster :global(.play-film-wrap) {
		zoom: 1.35;
	}
	.note {
		max-width: 28ch;
		margin: 0;
		color: #fff;
		text-align: center;
	}

	.bar {
		display: flex;
		align-items: center;
		gap: var(--space-4);
		width: var(--stage-width);
	}
	.buttons {
		/* The game's own accent, not the site's teal. */
		--color-action: var(--accent);
		flex: none;
		display: flex;
		gap: var(--space-2);
		svg {
			width: 1.1em;
			height: 1.1em;
		}
	}
	.hint {
		margin: 0;
		font-family: var(--font-mono);
		font-size: 0.75rem;
		letter-spacing: 0.08em;
		color: rgb(255 255 255 / 0.6);
	}
	.touch {
		display: none;
	}

	.touch-controls {
		display: none;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: var(--space-4) var(--space-5);
		width: 100%;
	}
	.acts {
		display: grid;
		gap: var(--space-3);
	}
	.padless {
		.pad {
			display: none;
		}
		/* No pad to share the row with, so the buttons make a flat keypad that
		   fits on screen under the stage. */
		.acts {
			grid-template-columns: repeat(3, 1fr);
			gap: var(--space-2);
			width: min(100%, 24rem);
		}
		.act {
			min-width: 0;
			aspect-ratio: auto;
			height: 3.25rem;
			border-radius: 12px;
			@supports (corner-shape: squircle) {
				corner-shape: squircle;
				border-radius: 24px;
			}
		}
	}
	.act {
		position: relative;
		overflow: hidden;
		min-width: 5.5rem;
		aspect-ratio: 1;
		padding: var(--space-3);
		border: 1px solid oklch(from var(--accent) l c h / 0.35);
		border-radius: 50%;
		background: oklch(from var(--accent) l c h / 0.08);
		color: oklch(from var(--accent) max(l, 0.82) calc(c * 0.6) h);
		font: inherit;
		font-weight: 700;
		cursor: pointer;
		touch-action: none;
		transition:
			background 250ms ease,
			scale 150ms ease;
		&:hover {
			transition: scale 150ms ease;
			background: oklch(from var(--accent) l c h / 0.16);
		}
		&:active {
			transition: scale 150ms ease;
			background: oklch(from var(--accent) l c h / 0.3);
			scale: 0.95;
		}
	}

	.pad {
		position: relative;
		width: min(11rem, 46vw);
		aspect-ratio: 1;
		border-radius: 50%;
		overflow: hidden;
		background: oklch(from var(--accent) l c h / 0.08);
		border: 1px solid oklch(from var(--accent) l c h / 0.35);
		touch-action: none;
		cursor: pointer;
	}
	.arrow {
		position: absolute;
		display: grid;
		place-items: center;
		width: 34%;
		aspect-ratio: 1;
		left: 33%;
		top: 33%;
		color: oklch(from var(--accent) max(l, 0.82) calc(c * 0.6) h / 0.45);
		transition:
			color 250ms ease,
			scale 150ms ease;
		svg {
			width: 70%;
			height: 70%;
		}
		&.up {
			translate: 0 -95%;
		}
		&.down {
			translate: 0 95%;
			rotate: 180deg;
		}
		&.left {
			translate: -95% 0;
			rotate: -90deg;
		}
		&.right {
			translate: 95% 0;
			rotate: 90deg;
		}
		&.lit {
			transition-duration: 0s;
			color: var(--accent);
			scale: 0.9;
		}
	}

	@media (pointer: coarse) {
		.touch-controls {
			display: flex;
		}
		.keys {
			display: none;
		}
		.touch {
			display: block;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.act {
			transition-property: background;
			&:active {
				scale: none;
			}
		}
		.arrow {
			transition-property: color;
			&.lit {
				scale: none;
			}
		}
	}
</style>
