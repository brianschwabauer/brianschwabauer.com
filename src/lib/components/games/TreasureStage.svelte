<script lang="ts">
	import { tick } from 'svelte';
	import { ripple } from '@delightstack/utilities';
	import { Button } from '@delightstack/components/actions';
	import PlayFilm from '#lib/components/about/primitives/PlayFilm.svelte';
	import { GameAudio } from '#lib/games/audio.ts';
	import type { GameInfo } from '#lib/games/catalog.ts';
	import { FIRST_SCENE, INTRO, SCENES } from '#lib/games/search-for-the-treasure.ts';

	/**
	 * Search for the Treasure, played the way its DVD did: a scene, then the
	 * brushed-metal menu asking what happens next. The scene that just played
	 * shrinks into the menu's picture and is pressed to see it again.
	 */
	let { info }: { info: GameInfo } = $props();

	const BASE = '/games/search-for-the-treasure';
	const CDN = 'https://cdn.brianschwabauer.com/media/games/search-for-the-treasure';
	const fileOf = (scene: number) => `${CDN}/${String(scene).padStart(2, '0')}`;

	/** What is on: the disc's opening, its main menu, a scene, or a scene's menu. */
	type View = 'poster' | 'intro' | 'main' | 'scene' | 'menu';
	let view = $state<View>('poster');
	let scene = $state(INTRO);
	/** Scenes already answered, for Back. */
	let trail = $state<number[]>([]);
	let paused = $state(false);
	let muted = $state(false);
	let hidden = $state(false);
	let failed = $state(false);

	let stage = $state<HTMLDivElement>();
	const videos: Record<number, HTMLVideoElement | undefined> = $state({});
	const audio = new GameAudio(BASE);

	const filming = $derived(view === 'intro' || view === 'scene');
	const asks = $derived(view === 'menu' ? SCENES[scene] : undefined);
	/** The scene on screen, and the ones it can lead to, already buffering. */
	const loaded = $derived.by(() => {
		if (view === 'poster') return [INTRO];
		if (view === 'intro' || view === 'main') return [INTRO, FIRST_SCENE];
		const next = SCENES[scene]?.choices?.map(([, to]) => to) ?? [];
		return [scene, ...next.filter((to) => to !== scene)];
	});

	function run(el: HTMLVideoElement | undefined, from = 0) {
		if (!el) return;
		el.currentTime = from;
		el.play().catch(() => {});
	}

	function show(next: number, as: 'intro' | 'scene') {
		videos[scene]?.pause();
		failed = false;
		paused = false;
		scene = next;
		view = as;
		audio.song(null);
		// Played inside the tap when it is already here, which phones insist on.
		const ready = videos[next];
		if (ready) {
			ready.muted = muted;
			ready.loop = false;
			run(ready);
		} else {
			tick().then(() => run(videos[next]));
		}
		stage?.focus({ preventScroll: true });
	}

	function begin() {
		trail = [];
		show(FIRST_SCENE, 'scene');
	}

	function choose(to: number) {
		trail.push(scene);
		show(to, 'scene');
	}

	function mainMenu() {
		videos[scene]?.pause();
		trail = [];
		paused = false;
		scene = INTRO;
		view = 'main';
		audio.song('menu', { restart: true });
		focusFirst();
	}

	/** The scene is over: on to its menu, with the picture still running in it. */
	function finish() {
		if (view === 'intro') return mainMenu();
		if (view !== 'scene') return;
		view = 'menu';
		paused = false;
		const el = videos[scene];
		if (el) {
			el.muted = true;
			el.loop = true;
			run(el);
		}
		audio.song(
			{ die: 'lose', win: 'win', none: null }[SCENES[scene]?.end?.result ?? 'none'],
			{ restart: true },
		);
		focusFirst();
	}

	function back() {
		const last = trail.pop();
		if (last === undefined) return mainMenu();
		videos[scene]?.pause();
		scene = last;
		view = 'scene';
		stage?.focus({ preventScroll: true });
		tick().then(finish);
	}

	/** The remote's highlight starts on the first answer. */
	async function focusFirst() {
		if (!stage?.contains(document.activeElement)) return;
		await tick();
		stage.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true });
	}

	function togglePause() {
		paused = !paused;
	}
	function toggleMute() {
		muted = !muted;
	}

	const running = $derived(view !== 'poster' && !paused && !hidden);
	$effect(() => {
		audio.setRunning(running);
		const el = videos[scene];
		if (!el || view === 'main' || view === 'poster') return;
		if (!running) el.pause();
		else if (el.paused && !el.ended) el.play().catch(() => {});
	});
	$effect(() => {
		audio.muted = muted;
		const el = videos[scene];
		if (el) el.muted = muted || view === 'menu';
	});
	$effect(() => {
		const onVisibility = () => (hidden = document.hidden);
		document.addEventListener('visibilitychange', onVisibility);
		return () => document.removeEventListener('visibilitychange', onVisibility);
	});
	$effect(() => () => audio.destroy());

	/** Arrow keys move between answers, like the remote. */
	function onKeydown(e: KeyboardEvent) {
		if (e.metaKey || e.ctrlKey || e.altKey) return;
		const on_button = (e.target as HTMLElement).closest('button, a');
		if (e.key === 'Escape') {
			// Consumed, so in the home page's modal the first Escape leaves the
			// stage and the next one closes the dialog, as in the other games.
			e.preventDefault();
			(document.activeElement as HTMLElement | null)?.blur();
			return;
		}
		if (e.key === ' ' && !on_button && filming) {
			e.preventDefault();
			togglePause();
			return;
		}
		const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
		if (!step || filming) return;
		e.preventDefault();
		const items = [
			...(stage?.querySelectorAll<HTMLElement>('.menu button, .menu a') ?? []),
		];
		const at = items.indexOf(document.activeElement as HTMLElement);
		const first = items.findIndex((el) => 'first' in el.dataset);
		const to = at === -1 ? first : (at + step + items.length) % items.length;
		items[to]?.focus({ preventScroll: true });
	}
</script>

<div
	class="player"
	style:--w={info.width}
	style:--h={info.height}
	style:--accent={info.accent}>
	<!-- The stage takes the keyboard the way a remote would; Svelte's lint
	     counts `group` as non-interactive. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
	<div
		bind:this={stage}
		class="stage"
		class:metal={!filming && view !== 'poster'}
		role="group"
		aria-label="{info.title}. {info.keys}."
		tabindex="-1"
		onkeydown={onKeydown}>
		{#each loaded as id (id)}
			<!-- svelte-ignore a11y_media_has_caption -->
			<video
				bind:this={videos[id]}
				class:current={id === scene && view !== 'main'}
				class:inset={id === scene && view === 'menu'}
				class:ending={!!asks?.end}
				width="640"
				height="480"
				preload="auto"
				playsinline
				disablepictureinpicture
				aria-hidden="true"
				onended={() => id === scene && finish()}
				onerror={() => id === scene && filming && (failed = true)}>
				<source src="{fileOf(id)}-av1.mp4" type="video/mp4; codecs=av01.0.04M.08" />
				<source src="{fileOf(id)}-h264.mp4" type="video/mp4" />
			</video>
		{/each}

		{#if view === 'poster'}
			<div class="cover poster">
				<PlayFilm
					title={info.title}
					label="Play"
					color={info.accent}
					onclick={() => show(INTRO, 'intro')} />
			</div>
		{:else if failed}
			<div class="cover">
				<p class="note">
					That scene didn't load. Check your connection and press Restart.
				</p>
			</div>
		{:else if filming}
			{#if paused}
				<div class="cover">
					<PlayFilm
						label="Resume"
						title={info.title}
						color={info.accent}
						onclick={togglePause} />
				</div>
			{/if}
			<button type="button" class="skip" onclick={finish} {@attach ripple()}>Skip</button>
		{:else if view === 'main'}
			<div class="menu main">
				<h3>
					Create Your
					<br />
					Own Adventure
				</h3>
				<div class="choices">
					<button type="button" onclick={() => show(INTRO, 'intro')} {@attach ripple()}>
						<span>Watch again</span>
					</button>
					<button type="button" data-first onclick={begin} {@attach ripple()}>
						<span>Begin your adventure</span>
					</button>
					<a href="/#feature-length" {@attach ripple()}>
						<span>Watch best of HSP movies</span>
					</a>
				</div>
			</div>
		{:else if asks}
			<div class="menu" class:ending={!!asks.end}>
				<h3>Create Your Own Adventure</h3>
				<button
					type="button"
					class="again"
					onclick={() => show(scene, 'scene')}
					{@attach ripple()}>
					<i aria-hidden="true"></i>
					<span>
						{#if asks.end}
							{asks.end.result === 'win'
								? 'See how you won again'
								: 'See the death again'}
						{:else}
							Press play
						{/if}
					</span>
				</button>
				{#if asks.end}
					<div class="verdict">
						<strong>{asks.end.result === 'win' ? 'You Win!' : 'You Die!'}</strong>
						<p>{asks.end.text}</p>
					</div>
				{:else}
					<div class="choices">
						{#each asks.choices ?? [] as [label, to], i (label)}
							<button
								type="button"
								data-first={i === 0 ? '' : undefined}
								onclick={() => choose(to)}
								{@attach ripple()}>
								<span>{label}</span>
							</button>
						{/each}
					</div>
				{/if}
				<div class="corners">
					<button
						type="button"
						data-first={asks.end ? '' : undefined}
						onclick={back}
						{@attach ripple()}>
						<span>Back</span>
					</button>
					<button type="button" onclick={mainMenu} {@attach ripple()}>
						<span>Main menu</span>
					</button>
				</div>
			</div>
		{/if}
	</div>

	<div class="bar">
		<div class="buttons">
			<Button
				icon
				translucent
				tooltip={paused ? 'Resume' : 'Pause'}
				aria-label={paused ? 'Resume' : 'Pause'}
				disabled={!filming}
				onclick={togglePause}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					{#if paused}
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
				disabled={view === 'poster'}
				onclick={begin}>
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
			<Button
				icon
				translucent
				tooltip={muted ? 'Unmute' : 'Mute'}
				aria-label={muted ? 'Unmute' : 'Mute'}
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
		</div>
		<p class="hint keys">{info.keys}</p>
		<p class="hint touch" data-md="skip">{info.touch}</p>
	</div>
</div>

<style>
	.player {
		display: grid;
		justify-items: center;
		gap: var(--space-3);
		/* The same room the other games' stage leaves for the page around it. */
		--chrome: 19.5rem;
		--stage-width: min(100%, calc((100svh - var(--chrome)) * var(--w) / var(--h)));
	}

	.stage {
		position: relative;
		overflow: hidden;
		width: var(--stage-width);
		aspect-ratio: var(--w) / var(--h);
		background: #000;
		outline: 1px solid oklch(from var(--accent) l c h / 0.25);
		container-type: size;
		&.metal {
			background: #c9c9c9 url('/games/search-for-the-treasure/plate.avif') center / 100%
				100%;
		}
	}

	/* The picture in the menu's frame: x, y and width, in % of the stage. */
	video {
		--shrink: 0.28;
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		visibility: hidden;
		transform-origin: 50% 0;
		&.current {
			visibility: visible;
		}
		&.inset {
			scale: var(--shrink);
			translate: 0 20cqh;
			transition:
				scale 420ms cubic-bezier(0.25, 1, 0.5, 1),
				translate 420ms cubic-bezier(0.25, 1, 0.5, 1);
		}
		&.inset.ending {
			--shrink: 0.21;
			translate: 0 18cqh;
		}
	}

	.cover {
		position: absolute;
		inset: 0;
		z-index: 2;
		display: grid;
		place-items: center;
		background: rgb(0 0 0 / 0.65);
		--play-film-offset: 0;
	}
	.poster {
		background: #000 url('/games/search-for-the-treasure/poster.avif') center / contain
			no-repeat;
		:global(.play-film-wrap) {
			zoom: 1.35;
			translate: 0 26cqh;
		}
	}
	.note {
		max-width: 28ch;
		margin: 0;
		color: #fff;
		text-align: center;
	}

	.skip {
		position: absolute;
		/* Up here, a second press doesn't land on the menu's own buttons. */
		top: var(--space-3);
		right: var(--space-3);
		z-index: 3;
		overflow: hidden;
		min-height: 2.25rem;
		padding: 0 var(--space-4);
		border: 1px solid rgb(255 255 255 / 0.25);
		border-radius: 999px;
		background: rgb(0 0 0 / 0.55);
		color: #fff;
		font: inherit;
		font-size: 0.85rem;
		font-weight: 600;
		cursor: pointer;
		transition:
			background 300ms ease,
			scale 150ms ease;
		&:hover {
			transition: scale 150ms ease;
			background: rgb(0 0 0 / 0.85);
		}
		&:active {
			scale: 0.95;
		}
		&:focus-visible {
			outline: 2px solid var(--accent);
			outline-offset: 2px;
		}
	}

	/* The disc's own menus: Copperplate on brushed metal. */
	.menu {
		position: absolute;
		inset: 0;
		display: grid;
		grid-template-rows: 20cqh 28cqh 1fr auto;
		justify-items: center;
		font-family:
			Copperplate, 'Copperplate Gothic Light', 'Copperplate Gothic Bold', var(--font-sans);
		font-variant-caps: small-caps;
		color: #333;
		text-align: center;
		h3 {
			align-self: center;
			margin: 0;
			color: inherit;
			font: inherit;
			font-size: clamp(1.15rem, 5.3cqw, 2.6rem);
			line-height: 1.1;
			text-wrap: balance;
		}
		&.ending {
			grid-template-rows: 18cqh 21cqh 1fr auto;
			color: #0a0a0a;
			h3 {
				color: #333;
			}
		}
		&.main {
			grid-template-rows: 48cqh 1fr;
			h3 {
				font-size: clamp(1.6rem, 8.2cqw, 4rem);
			}
		}
	}

	.menu button,
	.menu a {
		position: relative;
		overflow: hidden;
		border: 0;
		border-radius: 8px;
		background: none;
		color: inherit;
		font: inherit;
		font-variant-caps: inherit;
		text-decoration: none;
		cursor: pointer;
		transition:
			background 300ms ease,
			translate 150ms ease,
			scale 150ms ease;
		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: 16px;
		}
		span {
			text-decoration: underline transparent;
			text-decoration-thickness: 0.09em;
			text-underline-offset: 0.22em;
			transition: text-decoration-color 300ms ease;
		}
		&:hover,
		&:focus-visible {
			transition:
				translate 150ms ease,
				scale 150ms ease;
			background: rgb(255 255 255 / 0.3);
			outline: none;
			span {
				transition-duration: 0s;
				text-decoration-color: currentColor;
			}
		}
		&:focus-visible {
			box-shadow: inset 0 0 0 2px rgb(0 0 0 / 0.45);
		}
		&:active {
			translate: 0 1px;
			scale: 0.97 0.93;
		}
	}

	.choices {
		align-self: center;
		display: grid;
		gap: 1.5cqh;
		justify-items: center;
		width: 100%;
		padding-inline: 4cqw;
		button,
		a {
			max-width: 100%;
			min-height: 2.5rem;
			padding: 0.35em 0.9em;
			display: grid;
			align-content: center;
			font-size: clamp(0.95rem, 3.5cqw, 1.6rem);
			line-height: 1.15;
			text-wrap: balance;
		}
	}

	/* The frame the scene shrinks into, and its label underneath. */
	.menu .again {
		width: 40cqw;
		height: 100%;
		display: grid;
		grid-template-rows: 1fr auto;
		padding: 0 0 0.3em;
		border-radius: 0;
		font-size: clamp(0.8rem, 2.6cqw, 1.2rem);
		line-height: 1.2;
		&:hover,
		&:focus-visible {
			background: none;
		}
		&:active {
			scale: 0.98;
		}
		i {
			justify-self: center;
			align-self: start;
			width: 28cqw;
			height: 28cqh;
		}
	}
	.menu:not(.ending) .again {
		height: 34cqh;
	}
	.menu.ending .again {
		width: 60cqw;
		height: 27cqh;
		i {
			width: 21cqw;
			height: 21cqh;
		}
	}
	.menu:not(.ending, .main) .choices {
		margin-top: 6cqh;
	}

	.verdict {
		align-self: center;
		margin-top: 6cqh;
		padding-inline: 5cqw;
		strong {
			display: block;
			font-size: clamp(2.2rem, 11cqw, 5rem);
			font-weight: 400;
			line-height: 1;
		}
		p {
			margin: 0.4em auto 0;
			max-width: 26ch;
			color: inherit;
			font-size: clamp(0.95rem, 4.2cqw, 1.9rem);
			line-height: 1.15;
			text-wrap: balance;
		}
	}

	.corners {
		display: flex;
		justify-content: space-between;
		width: 100%;
		padding: 0 2cqw 1.5cqh;
		button {
			min-height: 2.25rem;
			padding: 0 0.8em;
			font-size: clamp(0.8rem, 2.4cqw, 1.1rem);
		}
	}

	.bar {
		display: flex;
		align-items: center;
		gap: var(--space-4);
		width: var(--stage-width);
	}
	.buttons {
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
	@media (pointer: coarse) {
		.keys {
			display: none;
		}
		.touch {
			display: block;
		}
	}

	/* A 4:3 menu is too short for thumbs on a phone: the stage grows taller and
	   the scenes play in the middle of it. */
	@media (max-width: 640px) {
		.stage {
			aspect-ratio: 1;
		}
		video {
			object-fit: contain;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		video.inset {
			transition: none;
		}
		.menu button,
		.menu a,
		.skip {
			transition-property: background;
			&:active {
				scale: none;
				translate: none;
			}
		}
	}
</style>
