<script lang="ts" module>
	export type DesktopShot = {
		src: string;
		width: number;
		height: number;
		caption: string;
		alt: string;
	};
	export type DesktopApp = {
		/** What it is, in the word anyone would use for it. */
		label: string;
		/** Why it exists. The headline while this app is in front. */
		want: string;
		name: string;
		tagline: string;
		body: string;
		/** Where the button goes, and its label. Left out for a private project. */
		href?: string;
		cta?: string;
		/** Deep-link key for this project's lightbox (`?media=<key>`). */
		key: string;
		/** The part of the first shot worth seeing on a phone: a point in the
		 * picture and how far to zoom in on it. */
		focus: { x: number; y: number; zoom: number };
		images: DesktopShot[];
	};
</script>

<script lang="ts">
	import { cubicOut } from 'svelte/easing';
	import { fade } from 'svelte/transition';
	import { ripple } from '@delightstack/utilities';
	import { imgSrcset, isAnimatedClip } from '../media-variants';
	import LazyMedia from './LazyMedia.svelte';
	import PlayFilm from './PlayFilm.svelte';

	/**
	 * A small working desktop: a dock of apps named in plain words, and a window
	 * for each one you open. Three windows stay up at a time. They can be dragged
	 * by the title bar, and clicking one behind brings it forward.
	 *
	 * With no room for windows side by side (a phone) it becomes one window, the
	 * icons right under it and the words under those, so a tap on an icon always
	 * changes something you can see. The shot is zoomed in on its `focus` there,
	 * because a whole app at that width is only texture.
	 */
	let {
		apps,
		start,
		detailed = false,
		onexpand,
	}: {
		apps: DesktopApp[];
		/** Keys of the windows open to begin with, front one last. */
		start: string[];
		/** Show each app's whole paragraph, not only the headline. */
		detailed?: boolean;
		/** The front window's picture was clicked. */
		onexpand: (key: string, from: HTMLElement) => void;
	} = $props();

	const MAX_OPEN = 3;

	/** Open windows by key, back to front. */
	// svelte-ignore state_referenced_locally
	let open = $state([...start]);
	const front = $derived(open[open.length - 1]);

	/** How far each window has been dragged from its place. */
	let moved = $state<Record<string, { x: number; y: number }>>({});
	let dragging = $state<string | null>(null);

	let screen = $state<HTMLElement>();
	const icons: Record<string, HTMLButtonElement> = {};

	function bringForward(key: string) {
		if (key === front) return;
		open = [...open.filter((k) => k !== key), key].slice(-MAX_OPEN);
	}

	/** From the dock. The app that is already in front goes back to its place. */
	function openApp(key: string) {
		delete moved[key];
		bringForward(key);
	}

	const preloaded = new Set<string>();
	/** Fetch the picture on the way to the click, so the window opens with it. */
	function preload(app: DesktopApp) {
		const { src } = app.images[0];
		if (preloaded.has(src) || isAnimatedClip(src)) return;
		preloaded.add(src);
		const img = new Image();
		img.sizes = '44rem';
		img.srcset = imgSrcset(src) ?? src;
	}

	function onDockKey(event: KeyboardEvent, i: number) {
		const last = apps.length - 1;
		const next = {
			ArrowRight: i === last ? 0 : i + 1,
			ArrowLeft: i === 0 ? last : i - 1,
			Home: 0,
			End: last,
		}[event.key];
		if (next === undefined) return;
		event.preventDefault();
		openApp(apps[next].key);
		icons[apps[next].key]?.focus();
	}

	/** Drag a window by its title bar, no further than the edge of the screen. */
	function drag(key: string) {
		return (bar: HTMLElement) => {
			const down = (event: PointerEvent) => {
				if (event.button !== 0 || (event.target as HTMLElement).closest('button')) return;
				bringForward(key);
				// One window fills a phone's screen, so there is nowhere to drag it.
				if (!screen || getComputedStyle(bar).touchAction !== 'none') return;
				const from = { ...(moved[key] ?? { x: 0, y: 0 }) };
				const box = (bar.parentElement ?? bar).getBoundingClientRect();
				const room = screen.getBoundingClientRect();
				bar.setPointerCapture(event.pointerId);
				dragging = key;
				const move = (e: PointerEvent) => {
					const dx = e.clientX - event.clientX;
					const dy = e.clientY - event.clientY;
					moved[key] = {
						x:
							from.x +
							Math.min(Math.max(dx, room.left - box.left), room.right - box.right),
						y:
							from.y +
							Math.min(Math.max(dy, room.top - box.top), room.bottom - box.bottom),
					};
				};
				const up = () => {
					dragging = null;
					bar.removeEventListener('pointermove', move);
					bar.removeEventListener('pointerup', up);
					bar.removeEventListener('pointercancel', up);
				};
				bar.addEventListener('pointermove', move);
				bar.addEventListener('pointerup', up);
				bar.addEventListener('pointercancel', up);
			};
			bar.addEventListener('pointerdown', down);
			return () => bar.removeEventListener('pointerdown', down);
		};
	}

	/** The window grows out of its icon in the dock. */
	function launch(node: HTMLElement, { key }: { key: string }) {
		const icon = icons[key]?.getBoundingClientRect();
		const box = node.getBoundingClientRect();
		if (!icon || matchMedia('(prefers-reduced-motion: reduce)').matches) {
			return { duration: 150, css: (t: number) => `opacity: ${t}` };
		}
		const x = icon.x + icon.width / 2 - (box.x + box.width / 2);
		const y = icon.y + icon.height / 2 - (box.y + box.height / 2);
		return {
			duration: 300,
			easing: cubicOut,
			css: (t: number, u: number) =>
				`translate: ${x * u}px ${y * u}px; scale: ${0.08 + 0.92 * t}; opacity: ${Math.min(1, t * 2.5)}`,
		};
	}
</script>

<!-- Each app's own icon, on the dark card the native ones share. Music and
     GitHub have none of their own, so theirs are drawn to match. -->
{#snippet icon(key: string)}
	<svg viewBox="6 6 36 36" aria-hidden="true">
		{#if key === 'now-delightviewer'}
			<circle cx="14.5" cy="14.5" r="3" fill="#ffb454" />
			<path
				d="M20.5 15.5 32.5 24l-12 8.5Z"
				fill="#63a4ff"
				stroke="#63a4ff"
				stroke-width="3.6"
				stroke-linejoin="round" />
		{:else if key === 'now-delightfile'}
			<path
				d="M10 17.5a3.5 3.5 0 0 1 3.5-3.5h5.4a2.4 2.4 0 0 1 1.95 1l1.7 2.35a2.4 2.4 0 0 0 1.95 1h10a3.5 3.5 0 0 1 3.5 3.5V33.5a3.5 3.5 0 0 1-3.5 3.5h-21a3.5 3.5 0 0 1-3.5-3.5Z"
				fill="#63a4ff" />
			<circle cx="31.5" cy="28.5" r="3.2" fill="#ffb454" />
		{:else if key === 'now-delightmail'}
			<g
				fill="none"
				stroke="#fff"
				stroke-width="2.6"
				stroke-linecap="round"
				stroke-linejoin="round">
				<rect x="11.5" y="15.5" width="25" height="17.5" rx="3" />
				<path d="m12.5 18 11.5 8.5L35.5 18" />
			</g>
		{:else if key === 'now-delightvideo'}
			<g fill="#63a4ff">
				<rect x="10" y="14" width="7" height="8.5" rx="2.5" />
				<rect x="20" y="14" width="18" height="8.5" rx="2.5" />
				<rect x="10" y="25.5" width="18" height="8.5" rx="2.5" />
				<rect x="31" y="25.5" width="7" height="8.5" rx="2.5" />
			</g>
			<path d="M24 11v26" stroke="#ffb454" stroke-width="2.6" stroke-linecap="round" />
			<circle cx="24" cy="10.5" r="3" fill="#ffb454" />
		{:else if key === 'now-delightmusic'}
			<path
				d="M12 21v6M18 16v16M30 14v20M36 20v8"
				stroke="#63a4ff"
				stroke-width="3.6"
				stroke-linecap="round" />
			<path d="M24 19v10" stroke="#ffb454" stroke-width="3.6" stroke-linecap="round" />
		{:else if key === 'now-delight3d'}
			<g stroke-linejoin="round" stroke-width="1.6">
				<path d="m24 11 12 7-12 7-12-7Z" fill="#a9ccff" stroke="#a9ccff" />
				<path d="m12 18 12 7v13.5l-12-7Z" fill="#63a4ff" stroke="#63a4ff" />
				<path d="m24 25 12-7v13.5l-12 7Z" fill="#3f7fdc" stroke="#3f7fdc" />
			</g>
			<circle cx="24" cy="25" r="3.2" fill="#ffb454" />
		{:else if key === 'now-delightwrite'}
			<path
				fill-rule="evenodd"
				d="M16.5 12h3.75a12 12 0 0 1 0 24H16.5Zm3.75 3.75a8.25 8.25 0 0 1 0 16.5Z"
				fill="#fafaf9" />
		{:else if key === 'now-ghtui'}
			<path
				d="m13 17 7 7-7 7"
				fill="none"
				stroke="#63a4ff"
				stroke-width="3.6"
				stroke-linecap="round"
				stroke-linejoin="round" />
			<path d="M25 31.5h10" stroke="#ffb454" stroke-width="3.6" stroke-linecap="round" />
		{:else}
			<rect
				x="11"
				y="16"
				width="19"
				height="16"
				rx="3.4"
				fill="none"
				stroke="#e8b86a"
				stroke-width="2.4" />
			<path d="m31 22.5 6-3.5v10l-6-3.5Z" fill="#e8b86a" />
			<circle cx="20.5" cy="24" r="3" fill="#e8b86a" />
		{/if}
	</svg>
{/snippet}

<div class="desktop">
	<div class="screen" bind:this={screen}>
		<svg
			class="wallpaper"
			viewBox="0 0 1200 700"
			preserveAspectRatio="xMidYMax slice"
			aria-hidden="true">
			<defs>
				<linearGradient id="desktop-sky" x1="0" y1="0" x2="0" y2="1">
					<stop offset="0" stop-color="#101a3c" />
					<stop offset=".55" stop-color="#2c2f66" />
					<stop offset=".78" stop-color="#7d4a72" />
					<stop offset=".9" stop-color="#d5795f" />
				</linearGradient>
			</defs>
			<path d="M0 0h1200v690H0z" fill="url(#desktop-sky)" />
			<circle cx="860" cy="560" r="46" fill="#ffc58a" />
			<path
				d="M0 596c150-46 260-52 420-18s290 22 430-6 240-26 350 2v126H0Z"
				fill="#5b3a63" />
			<path
				d="M0 632c190-34 330-18 500 4s330 2 440-22 180-14 260 0v86H0Z"
				fill="#35294f" />
			<path d="M0 668c240-26 420-10 640 4s400-16 560-10v38H0Z" fill="#1a1b38" />
		</svg>

		<div class="windows" data-md="skip">
			{#each apps as app (app.key)}
				{@const at = open.indexOf(app.key)}
				{#if at >= 0}
					{@const depth = open.length - 1 - at}
					<div
						class="place"
						class:behind={depth > 0}
						class:dragging={dragging === app.key}
						style:--depth={depth}
						style:--x="{moved[app.key]?.x ?? 0}px"
						style:--y="{moved[app.key]?.y ?? 0}px">
						<div
							class="window"
							in:launch={{ key: app.key }}
							out:fade={{ duration: 120 }}
							style:--focus="{app.focus.x}% {app.focus.y}%"
							style:--zoom={app.focus.zoom}>
							<div class="bar" {@attach drag(app.key)}>{app.name}</div>
							<LazyMedia
								src={app.images[0].src}
								alt={app.images[0].alt}
								rounded={false}
								shadow={false}
								onclick={(e) =>
									depth > 0
										? bringForward(app.key)
										: onexpand(app.key, e.currentTarget)} />
						</div>
					</div>
				{/if}
			{/each}
		</div>

		<div class="dock" role="tablist" aria-label="Apps">
			{#each apps as app, i (app.key)}
				<button
					type="button"
					role="tab"
					id="{app.key}-tab"
					class={app.key.replace('now-', '')}
					class:open={open.includes(app.key)}
					aria-selected={app.key === front}
					aria-controls="{app.key}-panel"
					tabindex={app.key === front ? 0 : -1}
					onclick={() => openApp(app.key)}
					onkeydown={(e) => onDockKey(e, i)}
					onpointerenter={() => preload(app)}
					{@attach (el) => {
						icons[app.key] = el;
					}}
					{@attach ripple()}>
					<span class="tile">{@render icon(app.key)}</span>
					<span class="label">{app.label}</span>
				</button>
			{/each}
		</div>

		<!-- Every app's words share one cell, so the tallest sets the height and
		     nothing moves when they change. -->
		<div class="words">
			{#each apps as app (app.key)}
				<div
					class="panel"
					class:active={app.key === front}
					id="{app.key}-panel"
					role="tabpanel"
					aria-labelledby="{app.key}-tab">
					<h5>{app.want}</h5>
					<p class="what">
						<b>{app.name}</b>
						{app.tagline}
					</p>
					{#if detailed}
						<p class="body">{app.body}</p>
					{/if}
					{#if app.href && app.cta}
						<div class="cta">
							<PlayFilm
								href={app.href}
								target="_blank"
								rel="noopener"
								icon="arrow"
								label={app.cta}
								color="#ffd9a3" />
						</div>
					{/if}
				</div>
			{/each}
		</div>
	</div>
</div>

<style>
	.desktop {
		container-type: inline-size;
	}
	.screen {
		--radius: var(--desktop-radius, 10px);
		--gap: 0.75rem;
		position: relative;
		isolation: isolate;
		display: grid;
		gap: 1.1rem;
		padding: var(--gap);
		overflow: clip;
		border-radius: var(--radius);
		background: #1a1b38; /* the nearest hill, so the ground carries on */
		color: #fff;
		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: calc(var(--radius) * 2);
		}
	}
	/* Placed in the grid, so it is sized by those rows and not the whole screen:
	   on a phone the hills end under the dock and the words sit on the ground. */
	.wallpaper {
		--ground: 2.25rem;
		position: absolute;
		grid-area: 1 / 1 / 3 / 2;
		inset: calc(var(--gap) * -1);
		z-index: -1;
		width: calc(100% + var(--gap) * 2);
		height: calc(100% + var(--gap) + var(--ground));
		/* The dock leaves only a sliver of it showing. */
		circle {
			display: none;
		}
	}

	/* ── Windows ────────────────────────────────────────────────────────── */
	.windows {
		display: grid;
	}
	.place {
		grid-area: 1 / 1;
		z-index: calc(10 - var(--depth));
		min-width: 0;
		translate: var(--x) var(--y);
		transition: translate 260ms cubic-bezier(0.25, 1, 0.5, 1);
	}
	.place.dragging {
		transition: none;
	}
	.window {
		--radius: 9px;
		overflow: clip;
		border: 1px solid oklch(1 0 0 / 0.2);
		border-radius: var(--radius);
		background: #14161d;
		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: calc(var(--radius) * 2);
		}
		:global(.lazy-media) {
			aspect-ratio: 4 / 3;
		}
		/* A phone gets the interesting part of the picture, not all of it. */
		:global(:is(img, video)) {
			scale: var(--zoom);
			transform-origin: var(--focus);
			object-position: var(--focus);
		}
	}
	.bar {
		padding: 0.45rem 0.8rem;
		border-bottom: 1px solid oklch(1 0 0 / 0.1);
		background: #242833;
		font-family: var(--font-mono);
		font-size: 0.75rem;
		line-height: 1.4;
		text-align: center;
		color: oklch(1 0 0 / 0.75);
		user-select: none;
		-webkit-user-select: none;
	}
	/* Behind the front one there is nothing left to see on a phone. The wait
	   lets the new window finish growing over it first. */
	.behind {
		visibility: hidden;
		transition: visibility 0s 320ms;
	}

	/* ── Words ──────────────────────────────────────────────────────────── */
	.words {
		display: grid;
		padding: 1.75rem 0.35rem 0.5rem;
	}
	.panel {
		grid-area: 1 / 1;
		visibility: hidden;
		opacity: 0;
		&.active {
			visibility: visible;
			opacity: 1;
			transition: opacity 260ms ease;
		}
	}
	h5 {
		margin: 0;
		font-size: 1.3rem;
		font-weight: 800;
		line-height: 1.2;
		letter-spacing: -0.015em;
		text-wrap: balance;
	}
	.what {
		margin: 0.55rem 0 0;
		font-family: var(--font-mono);
		font-size: 0.8rem;
		line-height: 1.5;
		text-wrap: balance;
		color: oklch(1 0 0 / 0.82);
		b {
			display: block;
			font-weight: 700;
			color: #ffc987;
		}
	}
	.body {
		margin: 0.7rem 0 0;
		font-size: 0.92rem;
		line-height: 1.55;
		color: oklch(1 0 0 / 0.85);
	}
	.cta {
		--play-film-offset: 0.9rem;
	}

	/* ── Dock ───────────────────────────────────────────────────────────── */
	.dock {
		--dock-gap: 0.4rem;
		--dock-radius: calc(12px + var(--dock-gap));
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		z-index: 20;
		padding: var(--dock-gap);
		border: 1px solid oklch(1 0 0 / 0.14);
		border-radius: var(--dock-radius);
		background: oklch(0.2 0.045 280 / 0.86);
		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: calc(var(--dock-radius) * 2);
		}
	}
	button[role='tab'] {
		--radius: 12px;
		position: relative;
		flex: 0 0 20%;
		display: grid;
		justify-items: center;
		gap: 0.3rem;
		min-width: 0;
		padding: 0.45rem 0.1rem 0.5rem;
		border: 0;
		border-radius: var(--radius);
		background: transparent;
		color: oklch(1 0 0 / 0.72);
		font: inherit;
		font-family: var(--font-sans);
		font-size: 0.72rem;
		font-weight: 600;
		line-height: 1.2;
		cursor: pointer;
		overflow: hidden;
		-webkit-tap-highlight-color: transparent;
		transition:
			background 300ms ease,
			color 300ms ease,
			scale 200ms ease;
		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: calc(var(--radius) * 2);
		}
		&:hover {
			transition: scale 200ms ease;
			background: oklch(1 0 0 / 0.1);
			color: #fff;
		}
		&:active {
			scale: 0.94;
		}
		&:focus-visible {
			outline: 2px solid #ffb454;
			outline-offset: -2px;
		}
		&[aria-selected='true'] {
			background: oklch(1 0 0 / 0.16);
			color: #fff;
		}
	}
	.tile {
		--tile: #242833;
		--radius: 11px;
		display: block;
		width: 2.9rem;
		aspect-ratio: 1;
		border: 1px solid oklch(1 0 0 / 0.12);
		border-radius: var(--radius);
		background: var(--tile);
		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: calc(var(--radius) * 2);
		}
		svg {
			display: block;
			width: 100%;
			height: 100%;
		}
	}
	.delightmail .tile {
		--tile: #3d63dd;
	}
	.delightwrite .tile {
		--tile: #1c1917;
	}
	.video-curator .tile {
		--tile: #17110a;
	}

	/* ── A tablet: still one window, with room to show all of it ────────── */
	@container (min-width: 34rem) {
		.window {
			:global(.lazy-media) {
				aspect-ratio: 16 / 10;
			}
			:global(:is(img, video)) {
				scale: 1;
				object-position: 0 0;
			}
		}
		.dock {
			flex-wrap: nowrap;
		}
		button[role='tab'] {
			flex: 0 1 5.4rem;
		}
	}

	/* ── Room for a real desktop ────────────────────────────────────────── */
	@container (min-width: 50rem) {
		.screen {
			--step: 1.9rem;
			grid-template-columns: minmax(16rem, 1fr) minmax(0, 1.95fr);
			grid-template-areas: 'words windows' 'dock dock';
			align-items: center;
			gap: 1.75rem 2.25rem;
			padding: calc(1.75rem + var(--step) * 2) calc(1.75rem + var(--step) * 2) 1rem
				2.25rem;
		}
		.wallpaper {
			grid-area: auto;
			inset: 0;
			width: 100%;
			height: 100%;
			circle {
				display: inline;
			}
		}
		.windows {
			grid-area: windows;
		}
		.words {
			grid-area: words;
			padding: 0;
		}
		.dock {
			grid-area: dock;
			justify-self: center;
			/* The padding on the right is room for the windows behind. */
			margin-right: calc((1.75rem + var(--step) * 2 - 2.25rem) * -1);
		}
		.place {
			translate: calc(var(--x) + var(--depth) * var(--step))
				calc(var(--y) - var(--depth) * var(--step));
		}
		.behind {
			visibility: visible;
			transition: translate 260ms cubic-bezier(0.25, 1, 0.5, 1);
			.window::after {
				content: '';
				position: absolute;
				inset: 0;
				background: oklch(0.2 0.045 280 / 0.45);
				pointer-events: none;
				transition: background 300ms ease;
			}
			&:hover .window::after {
				transition-duration: 0s;
				background: oklch(0.2 0.045 280 / 0.2);
			}
		}
		.window {
			position: relative;
		}
		.bar {
			cursor: grab;
			touch-action: none;
			&:active {
				cursor: grabbing;
			}
		}
		h5 {
			font-size: clamp(1.7rem, 3cqi, 2.2rem);
			line-height: 1.12;
		}
		.what {
			margin-top: 1rem;
			font-size: 0.88rem;
		}
		.body {
			margin-top: 0.9rem;
			font-size: 0.95rem;
		}
		.cta {
			--play-film-offset: 1.4rem;
			--play-film-tracking: 0.08em;
		}
		button[role='tab'] {
			/* A fixed share: left to shrink, the dock closes up around its labels. */
			flex: 0 0 min(5.75rem, 9.5cqi);
			font-size: 0.78rem;
			/* Its window is open somewhere on the screen. */
			&.open::after {
				content: '';
				position: absolute;
				bottom: 0.18rem;
				width: 4px;
				height: 4px;
				border-radius: 50%;
				background: #ffb454;
			}
		}
		.tile {
			width: 3.1rem;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.place,
		.panel.active {
			transition: none;
		}
	}
</style>
