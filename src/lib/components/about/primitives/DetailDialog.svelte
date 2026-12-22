<script lang="ts" module>
	export type ShelfItem = {
		/** Stable kebab-case id, unique on the page. */
		id: string;
		title: string;
		year?: string;
		/** Short mono tag, e.g. 'FILM', 'GAME', 'SITE'. */
		kind?: string;
		/** Image URL for the tile and the dialog. Without one the tile gets a typographic face. */
		thumb?: string;
		thumb_alt?: string;
		/** Optional film URL; when set the dialog leads with a player. */
		video?: string;
		/** Extra stills shown in the dialog. */
		images?: Array<{ src: string; alt?: string; width?: number; height?: number }>;
		/** Paragraphs of plain text, shown in the dialog. */
		body: string[];
		/** Where the project can be tried on this site, as a button after the text. */
		link?: { href: string; label: string };
	};
</script>

<script lang="ts">
	/*
	 * The full story of one project out of a set: media on the left, the text in
	 * a sidebar on the right (below on narrow screens) that scrolls on its own,
	 * and prev/next through the rest of the set.
	 *
	 * Opened from outside with `open(index, from_element)` — a `Shelf` tile, a
	 * product card, anything. Deliberately NOT built on LightboxGallery: its
	 * `?media=` deep links would collide with the section galleries.
	 *
	 * The projects sit on an inline delightstack Carousel, one slide each, so a
	 * swipe follows the finger and loops at both ends. The pager and the close
	 * button live outside it and never slide. Buttons and arrow keys jump
	 * straight to the next slide and play the swap-in instead of the slide.
	 */
	import { fade } from 'svelte/transition';
	import { Modal, Portal } from '@delightstack/components';
	import { Carousel, Video, type CarouselItem } from '@delightstack/components/media';
	import { ripple } from '@delightstack/utilities';
	import { imgSrcset } from '../media-variants';
	import PlayFilm from './PlayFilm.svelte';

	let { items, accent }: { items: ShelfItem[]; accent?: string } = $props();

	const uid = $props.id();
	const title_id = `${uid}-title`;
	const ACCENT_FALLBACK = 'oklch(0.72 0.03 270)';
	/** The large media's display width: the media column on desktop, the screen below. */
	const STAGE_SIZES = '(min-width: 860px) 640px, 100vw';
	const FADE_IN_MS = 180;

	let is_open = $state(false);
	let index = $state(0);
	/** +1 when the reader stepped forward, -1 back: which way the swap slides. */
	let direction = $state(0);
	/** The slide that plays the swap-in: set by the pager/keys, cleared by a swipe. */
	let swap_index = $state(-1);
	/** What the current slide shows large: 0 is the lead media, n is `images[n - 1]`. */
	let selected = $state(0);
	let transition_target = $state<HTMLElement>();
	let track = $state<HTMLElement>();

	const slides = $derived<Partial<CarouselItem>[]>(
		items.map((i) => ({
			id: i.id,
			// The Carousel skips items without a src; a custom slide never reads it.
			src: i.id,
			type: 'custom',
			disable_zoom: true,
			disable_swipe: items.length < 2,
		})),
	);
	const slide_of = $derived(new Map(items.map((i, n) => [i.id, n])));

	const metaLine = (i: ShelfItem) => [i.kind, i.year].filter(Boolean).join(' · ');

	const reducedMotion = () =>
		typeof matchMedia !== 'undefined' &&
		matchMedia('(prefers-reduced-motion: reduce)').matches;

	/** How many slides `n` sits from the current one, going round the loop. */
	function loopDistance(n: number) {
		const d = Math.abs(n - index);
		return Math.min(d, items.length - d);
	}

	/** Opens the dialog at `i`, morphing out of `from_element` when given. */
	export function open(i: number, from_element?: HTMLElement) {
		if (!items.length) return;
		index = Math.min(Math.max(i, 0), items.length - 1);
		direction = 0;
		swap_index = index;
		selected = 0;
		// Passed explicitly so a keyboard open morphs out of the focused trigger,
		// not out of whatever the pointer last touched.
		transition_target = from_element;
		is_open = true;
	}

	export function close() {
		is_open = false;
	}

	function step(delta: number) {
		if (items.length < 2) return;
		direction = delta;
		index = (index + delta + items.length) % items.length;
		swap_index = index;
		selected = 0;
	}

	/** The Carousel moved on its own (a swipe): follow it. */
	function onSlide(next: number) {
		if (next === index) return;
		const forward = (next - index + items.length) % items.length;
		direction = forward <= items.length / 2 ? 1 : -1;
		index = next;
		selected = 0;
		if (!reducedMotion()) {
			swap_index = -1;
			return;
		}
		// Reduced motion: no glide into place, just the swap. The Carousel has
		// started its settle animation by now; jump it to the end.
		swap_index = next;
		queueMicrotask(() => {
			for (const a of track?.querySelector('.items')?.getAnimations() ?? []) a.finish();
		});
	}

	function onKeydown(e: KeyboardEvent) {
		if (!is_open || e.defaultPrevented) return;
		if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
		if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
		// The player owns its own arrows (seek) while anything in it has focus.
		const target = e.target;
		if (target instanceof Element && target.closest('.film, input, textarea, select'))
			return;
		e.preventDefault();
		step(e.key === 'ArrowRight' ? 1 : -1);
	}

	/*
	 * The Carousel listens for pointerdown on its track, and the track is an
	 * ancestor of everything here, so a listener on an inner element runs first
	 * and can keep a gesture to itself. Svelte's `onpointerdown` is delegated to
	 * the root and would run too late, hence plain listeners.
	 */
	/** The thumbnail row scrolls sideways on its own; it never pages. */
	function keepsGestures(node: HTMLElement) {
		const stop = (e: PointerEvent) => e.stopPropagation();
		node.addEventListener('pointerdown', stop);
		return () => node.removeEventListener('pointerdown', stop);
	}
	/** A mouse selects the copy instead of dragging the slide; touch still swipes. */
	function selectableText(node: HTMLElement) {
		const stop = (e: PointerEvent) => {
			if (e.pointerType === 'mouse') e.stopPropagation();
		};
		node.addEventListener('pointerdown', stop);
		return () => node.removeEventListener('pointerdown', stop);
	}
	/** Dragging on the player's control bar (between its buttons) never pages. */
	function playerControls(node: HTMLElement) {
		const stop = (e: PointerEvent) => {
			if (e.target instanceof Element && e.target.closest('.control-bar'))
				e.stopPropagation();
		};
		node.addEventListener('pointerdown', stop);
		return () => node.removeEventListener('pointerdown', stop);
	}

	/** The outgoing large media lingers a beat so the new one fades in over it. */
	const fadeOut = (node: Element) => fade(node, { delay: 60, duration: 140 });
</script>

<svelte:window onkeydown={onKeydown} />

{#snippet projectSlide({ item: slide, active }: { item: CarouselItem; active: boolean })}
	{@const n = slide_of.get(slide.id ?? '') ?? -1}
	{@const item = items[n]}
	{#if item}
		{@const shown = active ? selected : 0}
		{@const still = shown > 0 ? item.images?.[shown - 1] : undefined}
		{@const count = (item.images?.length ?? 0) + 1}
		<div class="slide" class:swap-in={n === swap_index} style:--dir={direction}>
			<div class="media">
				<div class="stage">
					{#key shown}
						<div class="layer" in:fade={{ duration: FADE_IN_MS }} out:fadeOut>
							{#if still}
								<img
									src={still.src}
									srcset={imgSrcset(still.src)}
									sizes={STAGE_SIZES}
									alt={still.alt ?? ''}
									decoding="async" />
							{:else if item.video && active}
								<div class="film" {@attach playerControls}>
									<Video
										src={item.video}
										poster={item.thumb}
										title={item.title}
										aspect_ratio="16 / 9"
										preload="none" />
								</div>
							{:else if item.thumb}
								<!-- Neighbours show the poster/thumb only; the player
								     mounts once the slide is current. -->
								<img
									src={item.thumb}
									srcset={imgSrcset(item.thumb)}
									sizes={STAGE_SIZES}
									alt={item.thumb_alt ?? ''}
									loading={loopDistance(n) <= 1 ? 'eager' : 'lazy'}
									decoding="async" />
							{:else}
								<div class="type-face" aria-hidden="true">
									<span class="face-title">{item.title}</span>
								</div>
							{/if}
						</div>
					{/key}
				</div>
				{#if item.images?.length}
					<ul class="stills" {@attach keepsGestures}>
						<li>
							<button
								type="button"
								class="thumb"
								class:selected={shown === 0}
								aria-pressed={shown === 0}
								aria-label={item.video ? 'Show video' : `Show image 1 of ${count}`}
								onclick={() => (selected = 0)}>
								{#if item.thumb}
									<img
										src={item.thumb}
										srcset={imgSrcset(item.thumb)}
										sizes="240px"
										alt=""
										loading="lazy"
										decoding="async" />
								{:else}
									<span class="mini-face"></span>
								{/if}
								{#if item.video}
									<span class="play" aria-hidden="true">
										<svg viewBox="0 0 24 24">
											<path
												d="M8.5 5.4a.8.8 0 0 1 1.2-.7l9 6.6a.8.8 0 0 1 0 1.3l-9 6.6a.8.8 0 0 1-1.2-.7V5.4z" />
										</svg>
									</span>
								{/if}
							</button>
						</li>
						{#each item.images as image, s (image.src)}
							<li>
								<button
									type="button"
									class="thumb"
									class:selected={shown === s + 1}
									aria-pressed={shown === s + 1}
									aria-label={item.video
										? `Show image ${s + 1} of ${count - 1}`
										: `Show image ${s + 2} of ${count}`}
									onclick={() => (selected = s + 1)}>
									<img
										src={image.src}
										srcset={imgSrcset(image.src)}
										sizes="240px"
										alt=""
										width={image.width}
										height={image.height}
										style:aspect-ratio={image.width && image.height
											? `${image.width} / ${image.height}`
											: '3 / 2'}
										loading="lazy"
										decoding="async" />
								</button>
							</li>
						{/each}
					</ul>
				{/if}
			</div>

			<div class="side">
				<!-- Only the copy scrolls. The pager sits outside the slides
				     altogether, so a pressed button's 1px drop lands in the
				     dialog's padding instead of overflowing a scrollport and
				     flashing a scrollbar. -->
				<div class="scroller">
					<div class="copy" {@attach selectableText}>
						<div class="head">
							{#if metaLine(item)}
								<p class="kicker">{metaLine(item)}</p>
							{/if}
							<h2 id={active ? title_id : undefined}>{item.title}</h2>
						</div>
						{#each item.body as paragraph, p (p)}
							<p>{paragraph}</p>
						{/each}
						{#if item.link}
							<PlayFilm
								href={item.link.href}
								label={item.link.label}
								color={accent ?? ACCENT_FALLBACK}
								icon="none" />
						{/if}
					</div>
				</div>
			</div>
		</div>
	{/if}
{/snippet}

<!-- Portaled to <body>: in place, the fixed-position modal would be captured
     by the section's transformed/isolated ancestors (see ArchiveFrame). -->
<Portal>
	<Modal
		bind:open={is_open}
		{transition_target}
		disable_close_icon
		width="min(1100px, 100vw - 2rem)"
		class="shelf-modal"
		aria-labelledby={title_id}>
		{#if items.length}
			<div
				class="dialog"
				class:paged={items.length > 1}
				style:--accent={accent ?? ACCENT_FALLBACK}>
				<div class="track" bind:this={track}>
					<Carousel
						inline
						dismissable={false}
						items={slides}
						bind:slide={() => index, onSlide}
						custom={projectSlide}
						style="touch-action: pan-y" />
				</div>

				{#if items.length > 1}
					<div class="pager">
						<button
							type="button"
							class="square"
							aria-label="Previous project"
							onclick={() => step(-1)}
							{@attach ripple()}>
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<path d="M15 5l-7 7 7 7" />
							</svg>
						</button>
						<span class="count" aria-live="polite">
							{index + 1} / {items.length}
						</span>
						<button
							type="button"
							class="square"
							aria-label="Next project"
							onclick={() => step(1)}
							{@attach ripple()}>
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<path d="M9 5l7 7-7 7" />
							</svg>
						</button>
					</div>
				{/if}

				<button
					type="button"
					class="square close"
					aria-label="Close"
					onclick={close}
					{@attach ripple()}>
					<svg viewBox="0 0 24 24" aria-hidden="true">
						<path d="M6 6l12 12M18 6L6 18" />
					</svg>
				</button>
			</div>
		{/if}
	</Modal>
</Portal>

<style>
	/* Panel tokens. `div.` outranks the Modal's own single-class rules. The
	   panel radius is concentric with everything inset in it: panel = inner
	   radius + gap. */
	:global(div.modal.shelf-modal) {
		--shelf-gap: 12px;
		--shelf-r: 12px;
		--pager-h: calc(40px + 0.5rem);
		--_radius: calc(var(--shelf-r) + var(--shelf-gap));
		--color-surface: #0c0c12;
		--color-border: rgb(255 255 255 / 0.08);
		color: #fff;
	}
	:global(div.modal.shelf-modal .body) {
		padding: 0;
	}
	/* The page is near-black, so the default veil (text color at 20%) would
	   lighten it. Darken instead. */
	:global(div.modal.shelf-modal + .modal-bg::after) {
		background-color: #000;
		opacity: 0.55;
	}

	/* Every slide shares the track's one row, so on desktop the panel is as
	   tall as its tallest project and holds still while paging. Below that the
	   panel is a fixed height: each slide scrolls inside it and the pager gets
	   a row of its own under the track. */
	.dialog {
		position: relative;
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto;
		height: calc(100svh - 2rem);

		@media (max-width: 767px) {
			height: 100%;
		}
		@media (min-width: 860px) {
			display: block;
			height: auto;
		}
	}
	.track {
		min-width: 0;
		min-height: 0;
	}

	.slide {
		display: grid;
		align-content: start;
		gap: var(--shelf-gap);
		padding: var(--shelf-gap);
		/* The Carousel's slide is a drag handle; the copy opts back out below. */
		cursor: grab;

		@media (min-width: 860px) {
			grid-template-columns: minmax(0, 1fr) clamp(22rem, 36vw, 26rem);
			align-items: start;
		}
		@media (max-width: 859px) {
			overflow-y: auto;
			overscroll-behavior: contain;
			scrollbar-width: thin;
			/* A scroller re-enables every pan for what's inside it, which would
			   let the browser claim a sideways drag and cancel the swipe. The
			   thumbnail row is a scroller of its own, so it still pans sideways. */
			touch-action: pan-y;
		}
		@media (max-width: 767px) {
			padding-top: max(var(--shelf-gap), env(safe-area-inset-top));
		}
	}

	/* Pager and keys: the slide jumps, then its content swaps in. */
	.swap-in .media,
	.swap-in .copy {
		animation: swap-in 320ms cubic-bezier(0.25, 1, 0.5, 1);
	}
	@keyframes swap-in {
		from {
			opacity: 0;
			translate: calc(var(--dir) * 16px) 0;
		}
	}

	.media {
		display: grid;
		align-self: start;
		gap: var(--shelf-gap);
		min-width: 0;
	}
	/* One frame for whatever is large: every option stacks in its single cell,
	   so a swap crossfades instead of reflowing. */
	.stage {
		display: grid;
		/* One cell exactly the stage's size: an auto track would grow to a tall
		   image's natural height and crop it instead of letterboxing it. */
		grid-template: minmax(0, 1fr) / minmax(0, 1fr);
		aspect-ratio: 16 / 9;
		overflow: hidden;
		border-radius: var(--shelf-r);
		background: #000;

		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: calc(var(--shelf-r) * 2);
		}
	}
	.layer {
		grid-area: 1 / 1;
		display: grid;
		grid-template: minmax(0, 1fr) / minmax(0, 1fr);
		min-width: 0;
		min-height: 0;

		> img {
			display: block;
			width: 100%;
			height: 100%;
			object-fit: contain;
		}
	}
	.film {
		min-width: 0;
		cursor: auto;
	}
	/* No image: the title set on a panel tinted from the section's accent. */
	.type-face {
		display: grid;
		place-items: end start;
		padding: clamp(1rem, 4vw, 2rem);
		background-color: oklch(from var(--accent) 0.28 calc(c * 0.45) h);
		box-shadow: inset 0 0 0 1px oklch(from var(--accent) 0.6 calc(c * 0.6) h / 0.18);
	}
	.face-title {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 4;
		line-clamp: 4;
		overflow: hidden;
		font-family: var(--font-sans);
		font-size: clamp(1.6rem, 4vw, 2.6rem);
		font-weight: 800;
		line-height: 1.1;
		color: oklch(from var(--accent) 0.9 calc(c * 0.35) h);
		text-wrap: balance;
	}

	/* The thumbnail selector. The padding is room for the rings, which the
	   row's own sideways scroll would otherwise clip; the negative margin
	   gives it back so the row still lines up with the stage. */
	.stills {
		--ring-pad: 7px;
		display: flex;
		gap: 8px;
		margin: calc(var(--ring-pad) * -1);
		padding: var(--ring-pad);
		list-style: none;
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scrollbar-width: none;

		&::-webkit-scrollbar {
			display: none;
		}
		li {
			flex: 0 0 auto;
		}
	}
	.thumb {
		position: relative;
		display: block;
		margin: 0;
		padding: 0;
		border: 0;
		background: oklch(from var(--accent) 0.2 calc(c * 0.3) h);
		color: #fff;
		cursor: pointer;
		border-radius: var(--shelf-r);
		/* A notch down at rest, so the selected one reads as the lit one. */
		opacity: 0.62;
		transition:
			opacity 250ms ease,
			box-shadow 250ms ease,
			scale 200ms ease;

		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: calc(var(--shelf-r) * 2);
		}
		img,
		.mini-face {
			display: block;
			height: 72px;
			width: auto;
			aspect-ratio: auto 16 / 9;
			object-fit: cover;
			/* Both, or the image falls back to a plain round corner that reads
			   rounder than the button's squircle and its ring. */
			border-radius: inherit;
			corner-shape: inherit;
		}
		.mini-face {
			background-color: oklch(from var(--accent) 0.28 calc(c * 0.45) h);
		}
		/* The selected ring sits 2px off the thumb with the panel showing
		   through; box-shadow spread grows the corner radius with it, so the
		   ring stays concentric. */
		&.selected {
			opacity: 1;
			box-shadow:
				0 0 0 2px var(--color-surface),
				0 0 0 4px var(--accent);
		}
		&:hover {
			transition-duration: 0s; /* instant on hover-in; animates on hover-out */
			opacity: 1;
		}
		&:active {
			scale: 0.95;
		}
		&:focus-visible {
			outline: 2px solid oklch(from var(--accent) max(l, 0.8) c h);
			outline-offset: 5px;
		}
	}
	.play {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		pointer-events: none;

		svg {
			width: 26px;
			height: 26px;
			padding: 5px;
			border-radius: 50%;
			background: rgb(0 0 0 / 0.55);
			fill: #fff;
		}
	}

	.side {
		display: flex;
		flex-direction: column;
		min-width: 0;

		/* Stretches to the track's row; the pager floats in the space left
		   at its foot. */
		@media (min-width: 860px) {
			align-self: stretch;
			max-height: calc(100svh - 2rem - 2 * var(--shelf-gap));
			min-height: 0;
		}
	}
	.paged .side {
		@media (min-width: 860px) {
			padding-bottom: var(--pager-h);
		}
	}
	/* The text scrolls on its own; the media column and the pager stay put. */
	.scroller {
		@media (min-width: 860px) {
			flex: 1 1 auto;
			min-height: 0;
			overflow-y: auto;
			/* The swap-in slide would otherwise flash a horizontal scrollbar. */
			overflow-x: hidden;
			overscroll-behavior: contain;
			scrollbar-width: thin;
			/* Keeps a sideways drag for the swipe (see .slide). */
			touch-action: pan-y;
		}
	}
	.copy {
		padding: 1.25rem 0.75rem 1.5rem 0.5rem;
		/* The Carousel turns selection off for the whole track. */
		user-select: text;
		-webkit-user-select: text;
		cursor: auto;

		@media (min-width: 860px) {
			padding: 1.1rem 0.5rem 1.5rem 0.75rem;
		}
	}
	/* Only the heading shares a row with the close button in the corner, so
	   only the heading steps clear of it; the paragraphs get the full measure. */
	.head {
		margin-bottom: 1.1rem;

		@media (min-width: 860px) {
			padding-right: 3.25rem;
		}
	}
	.kicker {
		margin: 0 0 0.6rem;
		font-family: var(--font-mono);
		font-size: 0.7rem;
		letter-spacing: 0.22em;
		text-transform: uppercase;
		color: oklch(from var(--accent) max(l, 0.8) calc(c * 0.8) h);
	}
	h2 {
		margin: 0;
		font-family: var(--font-sans);
		font-size: clamp(1.4rem, 2.6vw, 1.85rem);
		font-weight: 800;
		line-height: 1.15;
		color: #fff;
		text-wrap: balance;
	}
	.copy > p {
		margin: 0 0 0.95rem;
		font-size: 1rem;
		line-height: 1.65;
		color: rgb(255 255 255 / 0.78);
		max-width: 62ch;
	}

	/* Outside the track, so it never slides. On desktop it floats at the foot
	   of the sidebar column; below that it has its own row. */
	.pager {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 0.5rem;
		padding: 0.5rem var(--shelf-gap) max(var(--shelf-gap), env(safe-area-inset-bottom));

		@media (min-width: 860px) {
			position: absolute;
			right: var(--shelf-gap);
			bottom: var(--shelf-gap);
			z-index: 2;
			padding: 0;
		}
	}
	.count {
		min-width: 4.5ch;
		text-align: center;
		font-family: var(--font-mono);
		font-size: 0.7rem;
		letter-spacing: 0.12em;
		color: rgb(255 255 255 / 0.5);
		font-variant-numeric: tabular-nums;
	}

	/* Rounded squares at the panel's edges: radius = panel radius - inset, so
	   their corners run parallel to the panel's. */
	.square {
		position: relative;
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		margin: 0;
		padding: 0;
		overflow: hidden;
		border: 1px solid rgb(255 255 255 / 0.12);
		border-radius: var(--shelf-r);
		background: rgb(255 255 255 / 0.05);
		color: rgb(255 255 255 / 0.8);
		cursor: pointer;
		transition:
			background-color 300ms ease,
			border-color 300ms ease,
			color 300ms ease,
			translate 200ms ease;

		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: calc(var(--shelf-r) * 2);
		}
		svg {
			width: 18px;
			height: 18px;
			fill: none;
			stroke: currentColor;
			stroke-width: 2;
			stroke-linecap: round;
			stroke-linejoin: round;
		}
		&:hover {
			transition-duration: 0s; /* instant on hover-in; animates on hover-out */
			background-color: oklch(from var(--accent) l c h / 0.16);
			border-color: oklch(from var(--accent) l c h / 0.5);
			color: #fff;
		}
		&:active {
			translate: 0 1px;
		}
		&:focus-visible {
			outline: 2px solid oklch(from var(--accent) max(l, 0.8) c h);
			outline-offset: 2px;
		}
	}
	.close {
		position: absolute;
		top: var(--shelf-gap);
		right: var(--shelf-gap);
		z-index: 2;

		/* Full-screen on phones: pinned to the screen corner, over the media,
		   so it never scrolls away. */
		@media (max-width: 767px) {
			position: fixed;
			top: max(var(--shelf-gap), env(safe-area-inset-top));
			background: rgb(8 8 12 / 0.7);
			backdrop-filter: blur(10px);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.square {
			transition-property: background-color, border-color, color;
		}
		.square:active {
			translate: none;
		}
		.thumb {
			transition-property: opacity, box-shadow;
		}
		.thumb:active {
			scale: none;
		}
		@keyframes swap-in {
			from {
				opacity: 0;
			}
		}
	}
</style>
