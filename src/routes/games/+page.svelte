<script lang="ts">
	import { ripple } from '@delightstack/utilities';
	import Seo from '#lib/components/Seo.svelte';
	import { SITE_URL } from '#lib/seo.ts';
	import { BOXY, GAMES } from '#lib/games/catalog.ts';

	type Card = {
		href: string;
		image: string;
		title: string;
		year: string;
		blurb: string;
		accent: string;
	};

	/** The order the games row uses: Boxy first, then the rebuilt Flash games. */
	const GAME_CARDS: Card[] = [BOXY, ...GAMES].map((game) => ({
		href: `/games/${game.slug}`,
		image: `/games/${game.slug}/og.jpg`,
		title: game.title,
		year: game.year,
		blurb: game.blurb,
		accent: game.accent,
	}));

	/** The rebuilt pieces that live at top-level paths. Same lines as search. */
	const REBUILT_CARDS: Card[] = [
		{
			href: '/hall-view',
			image: '/hall-view/og.jpg',
			title: 'Hall View',
			year: '2010',
			blurb:
				'Google Street View, but for our school: a 360° panorama at every hallway junction, and a floor plan to click a dot and stand there.',
			accent: '#ff3a3a',
		},
		{
			href: '/ksms',
			image: '/ksms/og.jpg',
			title: 'KSMS Central Command',
			year: '2010',
			blurb:
				'The website I built in Flash for our high school broadcasting class, with an elevator ride for an intro and a wall of student videos.',
			accent: '#ff3a3a',
		},
		{
			href: '/pickvid',
			image: '/pickvid/og.jpg',
			title: 'PickVid',
			year: '2014',
			blurb:
				'You and your friends each take silly pictures, and the app turns them into a movie trailer.',
			accent: '#7a4dff',
		},
	];

	const YEARS = GAME_CARDS.map((card) => Number(card.year));
	const FIRST_YEAR = Math.min(...YEARS);
	const LAST_YEAR = Math.max(...YEARS);

	const JSON_LD = {
		'@context': 'https://schema.org',
		'@type': 'CollectionPage',
		name: 'Games',
		url: `${SITE_URL}/games`,
		isPartOf: { '@id': `${SITE_URL}/#website` },
		inLanguage: 'en-US',
		mainEntity: {
			'@type': 'ItemList',
			numberOfItems: GAME_CARDS.length + REBUILT_CARDS.length,
			itemListElement: [...GAME_CARDS, ...REBUILT_CARDS].map((card, i) => ({
				'@type': 'ListItem',
				position: i + 1,
				url: `${SITE_URL}${card.href}`,
				name: card.title,
			})),
		},
	};
</script>

<svelte:head>
	<!-- The blurbs are set in Merriweather and sit in the first screen;
	     app.html only preloads the home page's faces. -->
	<link
		rel="preload"
		href="/fonts/merriweather-latin.woff2"
		as="font"
		type="font/woff2"
		crossorigin="anonymous" />
</svelte:head>

<Seo
	title="Games · Brian Schwabauer"
	description="Play the games Brian Schwabauer has made since {FIRST_YEAR}: {GAMES.length} old games rebuilt to run in the browser, and Boxy McSquares."
	json_ld={JSON_LD} />

{#snippet card(item: Card, heading: 'h2' | 'h3', eager: boolean)}
	<li style:--accent={item.accent}>
		<a href={item.href} {@attach ripple()}>
			<div class="art">
				<img
					src={item.image}
					alt=""
					width="1200"
					height="630"
					loading={eager ? 'eager' : 'lazy'}
					decoding="async" />
			</div>
			<div class="text">
				<p class="meta">{item.year}</p>
				<svelte:element this={heading}>{item.title}</svelte:element>
				<p class="blurb">{item.blurb}</p>
			</div>
		</a>
	</li>
{/snippet}

<section>
	<header>
		<h1>Games</h1>
		<p class="count">{GAME_CARDS.length} games · {FIRST_YEAR}–{LAST_YEAR}</p>
	</header>

	<ul>
		{#each GAME_CARDS as item, i (item.href)}
			{@render card(item, 'h2', i < 3)}
		{/each}
	</ul>

	<h2 class="group">Also rebuilt</h2>
	<ul>
		{#each REBUILT_CARDS as item (item.href)}
			{@render card(item, 'h3', false)}
		{/each}
	</ul>
</section>

<style>
	section {
		--gutter: clamp(1rem, 4vw, 3rem);
		max-width: 76rem;
		margin-inline: auto;
		padding: var(--space-6) var(--gutter) var(--space-8);
		color: #f2f2f2;
	}

	header {
		margin-bottom: var(--space-6);
	}

	h1 {
		margin: 0;
		font-family: var(--font-sans);
		font-size: clamp(2.6rem, 6vw, 4.2rem);
		font-weight: 900;
		line-height: 1;
	}

	.count {
		margin: var(--space-2) 0 0;
		font-family: var(--font-mono);
		font-size: 0.8rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: oklch(from #00f2c3 max(l, 0.82) calc(c * 0.9) h);
	}

	h2.group {
		margin: var(--space-8) 0 var(--space-4);
		font-family: var(--font-sans);
		font-size: clamp(1.6rem, 3vw, 2.2rem);
		font-weight: 900;
		line-height: 1.05;
	}

	ul {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
		@media (min-width: 640px) {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		@media (min-width: 1100px) {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	li {
		display: grid;
	}

	/* The film page's prev/next panel, with the game's card art flush across
	   its top. */
	a {
		--tone: oklch(from var(--accent) max(l, 0.82) calc(c * 0.9) h);
		--radius: var(--radius-lg, 10px);
		position: relative;
		overflow: hidden;
		isolation: isolate;
		display: grid;
		grid-template-rows: auto 1fr;
		border: 1px solid rgb(255 255 255 / 0.1);
		border-radius: var(--radius);
		background: rgb(255 255 255 / 0.03);
		color: inherit;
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
			scale: 0.985 0.97;
		}
		&:focus-visible {
			outline: 2px solid var(--tone);
			outline-offset: 3px;
		}
		@media (prefers-reduced-motion: reduce) {
			&:active {
				translate: none;
				scale: none;
			}
			&:hover img {
				scale: none;
			}
		}
	}

	/* Shown whole, at the share card's own shape: the art runs to its edges. */
	.art {
		aspect-ratio: 1200 / 630;
		overflow: hidden;
		background: #000;
		img {
			display: block;
			width: 100%;
			height: 100%;
			object-fit: cover;
			transition: scale 400ms cubic-bezier(0.25, 1, 0.5, 1);
		}
	}

	.text {
		padding: var(--space-3) var(--space-4) var(--space-4);
	}

	.meta {
		margin: 0;
		font-family: var(--font-mono);
		font-size: 0.72rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--tone);
	}

	.text :global(:is(h2, h3)) {
		margin: var(--space-1) 0 0;
		font-family: var(--font-sans);
		font-size: clamp(1.15rem, 1.8vw, 1.4rem);
		font-weight: 800;
		line-height: 1.15;
		text-wrap: balance;
	}

	.blurb {
		margin: var(--space-2) 0 0;
		font-family: var(--font-serif);
		font-size: 0.95rem;
		line-height: 1.65;
		color: rgb(255 255 255 / 0.72);
		text-wrap: pretty;
	}
</style>
