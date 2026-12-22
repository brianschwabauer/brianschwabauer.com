<script lang="ts">
	import { ripple } from '@delightstack/utilities';
	import { BOXY, GAMES, type GameInfo, type GameSlug } from '#lib/games/catalog.ts';
	import { isPlainClick } from './game-modal.ts';

	type Card = Pick<GameInfo, 'title' | 'year' | 'accent'> & {
		slug: GameSlug | typeof BOXY.slug;
	};
	const CARDS: Card[] = [BOXY, ...GAMES];

	let {
		current,
		onpick,
	}: {
		/** The game on screen: shown in the row, marked as playing, not a link. */
		current: Card['slug'];
		/**
		 * Switch games without leaving the page (the home page's modal). The
		 * cards stay real links, so only a plain left click lands here. Boxy
		 * McSquares has its own page, so it's always a link.
		 */
		onpick?: (slug: GameSlug) => void;
	} = $props();

	function pick(event: MouseEvent, slug: Card['slug']) {
		if (!onpick || slug === BOXY.slug || !isPlainClick(event)) return;
		event.preventDefault();
		onpick(slug);
	}
</script>

{#snippet face(game: Card, active: boolean)}
	<span class="thumb">
		<img
			src="/games/{game.slug}/og.jpg"
			alt=""
			width="1200"
			height="630"
			loading="lazy"
			decoding="async" />
	</span>
	<span class="text">
		<span class="title">{game.title}</span>
		<span class="meta">
			<span class="year">{game.year}</span>
			{#if active}<span class="playing">Playing</span>{/if}
		</span>
	</span>
{/snippet}

<nav aria-label="Games">
	<ul>
		{#each CARDS as game (game.slug)}
			<li style:--accent={game.accent}>
				{#if game.slug === current}
					<div class="card active" aria-current="page">
						{@render face(game, true)}
					</div>
				{:else}
					<a
						class="card"
						href="/games/{game.slug}"
						onclick={(e) => pick(e, game.slug)}
						{@attach ripple()}>
						{@render face(game, false)}
					</a>
				{/if}
			</li>
		{/each}
	</ul>
</nav>

<style>
	nav {
		width: 100%;
		max-width: 70rem;
		margin-inline: auto;
	}

	ul {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
	}

	/* The film pages' prev/next card, with the game's art inset in it. The
	   card's radius is concentric with the thumbnail's: card = thumb + inset. */
	.card {
		--tone: oklch(from var(--accent) max(l, 0.82) calc(c * 0.9) h);
		--inset: var(--space-2);
		--thumb-radius: var(--radius-lg, 10px);
		--radius: calc(var(--thumb-radius) + var(--inset));
		position: relative;
		overflow: hidden;
		display: grid;
		align-content: start;
		gap: var(--space-3);
		padding: var(--inset) var(--inset) var(--space-3);
		border: 1px solid rgb(255 255 255 / 0.1);
		border-radius: var(--radius);
		background: rgb(255 255 255 / 0.03);
		color: #f2f2f2;
		text-decoration: none;
		transition:
			background 300ms ease,
			border-color 300ms ease,
			translate 200ms ease,
			scale 200ms ease;

		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: calc(var(--radius) * var(--squircle-ratio, 2));
		}
	}

	a.card {
		&:hover {
			/* Colors snap in; the zoom and the press still animate. */
			transition:
				translate 200ms ease,
				scale 200ms ease;
			background: oklch(from var(--accent) l c h / 0.1);
			border-color: oklch(from var(--accent) l c h / 0.55);
			img {
				scale: 1.04;
			}
		}
		&:active {
			translate: 0 2px;
			scale: 0.985 0.96;
		}
		&:focus-visible {
			outline: 2px solid var(--tone);
			outline-offset: 3px;
		}
	}

	/* The game on screen: lit in its own accent, and inert. */
	.card.active {
		cursor: default;
		border-color: oklch(from var(--accent) l c h / 0.8);
		background: oklch(from var(--accent) l c h / 0.08);
		box-shadow:
			0 0 0 1px oklch(from var(--accent) l c h / 0.35),
			0 0 2rem -0.5rem oklch(from var(--accent) l c h / 0.5);
	}

	.thumb {
		display: block;
		overflow: hidden;
		aspect-ratio: 1200 / 630;
		border-radius: var(--thumb-radius);
		background: #000;
		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: calc(var(--thumb-radius) * var(--squircle-ratio, 2));
		}
	}
	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		transition: scale 300ms ease;
	}

	.text {
		display: grid;
		gap: 0.3rem;
		padding-inline: var(--space-2);
	}
	.title {
		font-size: 1.05rem;
		font-weight: 800;
		line-height: 1.2;
		text-wrap: balance;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem 0.75rem;
		font-family: var(--font-mono);
		font-size: 0.72rem;
		letter-spacing: 0.1em;
	}
	.year {
		color: rgb(255 255 255 / 0.5);
	}
	.playing {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		text-transform: uppercase;
		letter-spacing: 0.14em;
		color: var(--tone);
		&::before {
			content: '';
			width: 0.45rem;
			aspect-ratio: 1;
			border-radius: 50%;
			background: var(--accent);
		}
	}

	@media (max-width: 860px) {
		ul {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	/* A phone stacks the row into a list: a small thumbnail beside the words,
	   so all four fit on a screen without scrolling sideways. */
	@media (max-width: 640px) {
		ul {
			grid-template-columns: minmax(0, 1fr);
			gap: var(--space-2);
		}
		.card {
			grid-template-columns: 7.5rem minmax(0, 1fr);
			align-items: center;
			padding: var(--inset);
		}
		.text {
			padding-inline: 0 var(--space-2);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.card {
			transition-property: background, border-color;
		}
		a.card {
			&:active {
				translate: none;
				scale: none;
			}
			&:hover img {
				scale: none;
			}
		}
	}
</style>
