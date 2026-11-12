<script lang="ts" module>
	export type { ShelfItem } from './DetailDialog.svelte';
</script>

<script lang="ts">
	/*
	 * The footnote of a section: one quiet row of small tiles for the projects
	 * that didn't make the main story, each opening a dialog with the full one.
	 *
	 * The dialog is `DetailDialog`, shared with anything else that opens a
	 * project's full story. The row is deliberately one row: no wrapping, no
	 * expand control. A row that overflows scrolls sideways, with an eased fade
	 * on whichever edge still has more behind it.
	 */
	import { ripple } from '@delightstack/utilities';
	import { imgSrcset } from '../media-variants';
	import DetailDialog, { type ShelfItem } from './DetailDialog.svelte';

	let {
		label = 'Also from these years',
		items,
		accent,
	}: { label?: string; items: ShelfItem[]; accent?: string } = $props();

	const uid = $props.id();
	const label_id = `${uid}-label`;
	const ACCENT_FALLBACK = 'oklch(0.72 0.03 270)';

	let row = $state<HTMLUListElement>();
	let more_left = $state(false);
	let more_right = $state(false);

	let dialog = $state<ReturnType<typeof DetailDialog>>();

	const metaLine = (i: ShelfItem) => [i.kind, i.year].filter(Boolean).join(' · ');

	// Which edges still have tiles behind them. Only those get a fade, so a
	// row that fits shows none, and the first tile is never dimmed at rest.
	function measure() {
		if (!row) return;
		const max = row.scrollWidth - row.clientWidth;
		more_left = row.scrollLeft > 1;
		more_right = row.scrollLeft < max - 1;
	}
	$effect(() => {
		const el = row;
		if (!el) return;
		measure();
		const ro = new ResizeObserver(measure);
		ro.observe(el);
		return () => ro.disconnect();
	});

	// `loading="lazy"` inside a `content-visibility: auto` section doesn't
	// reliably start the fetch when the section arrives on screen without a
	// scroll (a #hash landing, a scrubber jump) — see LazyMedia. The tiles are
	// small, so once the shelf comes near, promote all of them to eager.
	// Reassigning `src` is what restarts a deferred fetch in WebKit.
	$effect(() => {
		const el = row;
		if (!el || typeof IntersectionObserver === 'undefined') return;
		const obs = new IntersectionObserver(
			(entries) => {
				if (!entries.some((e) => e.isIntersecting)) return;
				for (const img of el.querySelectorAll('img')) {
					if (img.loading !== 'lazy') continue;
					img.loading = 'eager';
					const src = img.getAttribute('src');
					if (src && !img.complete) img.src = src;
				}
				obs.disconnect();
			},
			{ rootMargin: '600px 0px' },
		);
		obs.observe(el);
		return () => obs.disconnect();
	});

	function openAt(i: number, el: HTMLElement) {
		// Passed explicitly so a keyboard open morphs out of the focused tile,
		// not out of whatever the pointer last touched.
		dialog?.open(i, el);
	}
</script>

{#if items.length}
	<aside
		class="shelf"
		aria-labelledby={label_id}
		style:--accent={accent ?? ACCENT_FALLBACK}>
		<p class="label" id={label_id}>{label} · {items.length}</p>
		<ul
			bind:this={row}
			class:more-left={more_left}
			class:more-right={more_right}
			onscroll={measure}>
			{#each items as tile, i (tile.id)}
				<li>
					<button
						type="button"
						class="tile"
						aria-haspopup="dialog"
						onclick={(e) => openAt(i, e.currentTarget)}>
						<span class="face" class:type-face={!tile.thumb} {@attach ripple()}>
							{#if tile.thumb}
								<img
									src={tile.thumb}
									srcset={imgSrcset(tile.thumb)}
									sizes="(max-width: 600px) 160px, 200px"
									alt={tile.thumb_alt ?? ''}
									loading="lazy"
									decoding="async" />
							{:else}
								<span class="face-title" aria-hidden="true">{tile.title}</span>
							{/if}
						</span>
						<span class="title">{tile.title}</span>
						<span class="meta">{metaLine(tile) || ' '}</span>
					</button>
				</li>
			{/each}
		</ul>
	</aside>
{/if}

<DetailDialog bind:this={dialog} {items} {accent} />

<style>
	/* Animatable, so a fade grows in as an edge gains something behind it
	   instead of popping. */
	@property --fade-l {
		syntax: '<length>';
		inherits: false;
		initial-value: 0px;
	}
	@property --fade-r {
		syntax: '<length>';
		inherits: false;
		initial-value: 0px;
	}

	/* ---- the row ---------------------------------------------------------- */

	.shelf {
		/* The footnote of the section: generous air above, small type, and
		   everything a step down in contrast from the story it follows. */
		--tile-w: 200px;
		--tile-r: 8px;
		margin-top: clamp(3.5rem, 9vw, 6rem);
		color: rgb(255 255 255 / 0.7);

		@media (max-width: 600px) {
			--tile-w: 160px;
		}
	}

	.label {
		margin: 0 0 0.9rem;
		font-family: var(--font-mono);
		font-size: 0.66rem;
		font-weight: 500;
		letter-spacing: 0.3em;
		text-transform: uppercase;
		color: rgb(255 255 255 / 0.45);
	}

	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}

	.shelf > ul {
		--fade: 48px;
		display: flex;
		gap: 1rem;
		/* Room for the focus ring and the press, which the scroller would
		   otherwise clip. */
		padding-block: 4px 6px;
		margin-block: -4px -6px;
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scroll-snap-type: x proximity;
		scrollbar-width: none;
		/* Eased fade on each edge that still has tiles behind it: alpha follows
		   an ease-in-out curve (16 stops a side), and each side's width is 0
		   until that side can scroll. */
		mask-image: linear-gradient(
			90deg,
			rgb(0 0 0 / 0) 0px,
			rgb(0 0 0 / 0.013) calc(var(--fade-l) * 0.01),
			rgb(0 0 0 / 0.049) calc(var(--fade-l) * 0.037),
			rgb(0 0 0 / 0.104) calc(var(--fade-l) * 0.08),
			rgb(0 0 0 / 0.175) calc(var(--fade-l) * 0.136),
			rgb(0 0 0 / 0.259) calc(var(--fade-l) * 0.204),
			rgb(0 0 0 / 0.352) calc(var(--fade-l) * 0.28),
			rgb(0 0 0 / 0.45) calc(var(--fade-l) * 0.363),
			rgb(0 0 0 / 0.55) calc(var(--fade-l) * 0.45),
			rgb(0 0 0 / 0.648) calc(var(--fade-l) * 0.54),
			rgb(0 0 0 / 0.741) calc(var(--fade-l) * 0.63),
			rgb(0 0 0 / 0.825) calc(var(--fade-l) * 0.717),
			rgb(0 0 0 / 0.896) calc(var(--fade-l) * 0.8),
			rgb(0 0 0 / 0.951) calc(var(--fade-l) * 0.876),
			rgb(0 0 0 / 0.987) calc(var(--fade-l) * 0.944),
			rgb(0 0 0 / 1) var(--fade-l),
			rgb(0 0 0 / 1) calc(100% - var(--fade-r)),
			rgb(0 0 0 / 0.987) calc(100% - var(--fade-r) * 0.944),
			rgb(0 0 0 / 0.951) calc(100% - var(--fade-r) * 0.876),
			rgb(0 0 0 / 0.896) calc(100% - var(--fade-r) * 0.8),
			rgb(0 0 0 / 0.825) calc(100% - var(--fade-r) * 0.717),
			rgb(0 0 0 / 0.741) calc(100% - var(--fade-r) * 0.63),
			rgb(0 0 0 / 0.648) calc(100% - var(--fade-r) * 0.54),
			rgb(0 0 0 / 0.55) calc(100% - var(--fade-r) * 0.45),
			rgb(0 0 0 / 0.45) calc(100% - var(--fade-r) * 0.363),
			rgb(0 0 0 / 0.352) calc(100% - var(--fade-r) * 0.28),
			rgb(0 0 0 / 0.259) calc(100% - var(--fade-r) * 0.204),
			rgb(0 0 0 / 0.175) calc(100% - var(--fade-r) * 0.136),
			rgb(0 0 0 / 0.104) calc(100% - var(--fade-r) * 0.08),
			rgb(0 0 0 / 0.049) calc(100% - var(--fade-r) * 0.037),
			rgb(0 0 0 / 0.013) calc(100% - var(--fade-r) * 0.01),
			rgb(0 0 0 / 0) 100%
		);
		transition:
			--fade-l 250ms ease,
			--fade-r 250ms ease;

		&.more-left {
			--fade-l: var(--fade);
		}
		&.more-right {
			--fade-r: var(--fade);
		}
		&::-webkit-scrollbar {
			display: none;
		}
		> li {
			flex: 0 0 var(--tile-w);
			scroll-snap-align: start;
		}
	}

	/* ---- a tile ----------------------------------------------------------- */

	.tile {
		appearance: none;
		display: flex;
		flex-direction: column;
		width: 100%;
		margin: 0;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
		border-radius: var(--tile-r);
		transition: translate 200ms ease;

		&:hover {
			transition-duration: 0s; /* instant on hover-in; animates on hover-out */
			.title {
				transition-duration: 0s;
				color: rgb(255 255 255 / 0.95);
			}
			.face img {
				transition-duration: 0s;
				filter: none;
			}
			.face-title {
				transition-duration: 0s;
				color: oklch(from var(--accent) 0.97 calc(c * 0.3) h);
			}
		}
		&:active {
			translate: 0 1px;
			.face {
				scale: 0.97;
			}
		}
		&:focus-visible {
			outline: 2px solid oklch(from var(--accent) max(l, 0.8) c h);
			outline-offset: 3px;
		}
	}

	.face {
		position: relative;
		display: block;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		border-radius: var(--tile-r);
		background-color: oklch(from var(--accent) 0.2 calc(c * 0.3) h);
		transition: scale 200ms ease;

		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: calc(var(--tile-r) * 2);
		}

		img {
			display: block;
			width: 100%;
			height: 100%;
			object-fit: cover;
			/* A notch under full strength at rest; the tile wakes up on hover. */
			filter: saturate(0.85) brightness(0.85);
			transition: filter 300ms ease;
		}
	}

	/* No image: the title set on a panel tinted from the section's accent, at
	   roughly the weight a thumbnail carries so both sit in one row. */
	.type-face {
		display: flex;
		align-items: flex-end;
		padding: 0.7rem 0.75rem;
		background-color: oklch(from var(--accent) 0.28 calc(c * 0.45) h);
		box-shadow: inset 0 0 0 1px oklch(from var(--accent) 0.6 calc(c * 0.6) h / 0.18);
	}
	.face-title {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		overflow: hidden;
		font-family: var(--font-sans);
		font-size: calc(var(--tile-w) * 0.085);
		font-weight: 800;
		line-height: 1.1;
		color: oklch(from var(--accent) 0.9 calc(c * 0.35) h);
		text-wrap: balance;
		transition: color 300ms ease;
	}

	.title {
		margin-top: 0.6rem;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		font-size: 0.82rem;
		font-weight: 600;
		line-height: 1.35;
		color: rgb(255 255 255 / 0.72);
		transition: color 300ms ease;
	}
	.meta {
		margin-top: 0.15rem;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		font-family: var(--font-mono);
		font-size: 0.62rem;
		letter-spacing: 0.14em;
		line-height: 1.4;
		text-transform: uppercase;
		color: rgb(255 255 255 / 0.42);
	}

	@media (prefers-reduced-motion: reduce) {
		.shelf > ul {
			transition: none;
		}
		.tile,
		.face {
			transition-property: background-color, border-color, color;
		}
		.tile:active {
			translate: none;
		}
		.tile:active .face {
			scale: none;
		}
	}
</style>
