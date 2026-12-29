<script lang="ts">
	import { ripple } from '@delightstack/utilities';
	import Seo from '#lib/components/Seo.svelte';
	import { SITE_URL } from '#lib/seo.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const films = $derived(data.films);

	const years = $derived(films.map((film) => film.year));
	const first_year = $derived(Math.min(...years));
	const last_year = $derived(Math.max(...years));

	/** "6 min", or seconds for anything under a minute and a half, as the film page says it. */
	const runtime = (duration: number) =>
		duration < 90 ? `${Math.round(duration)} sec` : `${Math.round(duration / 60)} min`;

	const json_ld = $derived({
		'@context': 'https://schema.org',
		'@type': 'CollectionPage',
		name: 'Films',
		url: `${SITE_URL}/films`,
		isPartOf: { '@id': `${SITE_URL}/#website` },
		inLanguage: 'en-US',
		mainEntity: {
			'@type': 'ItemList',
			numberOfItems: films.length,
			itemListElement: films.map((film, i) => ({
				'@type': 'ListItem',
				position: i + 1,
				url: `${SITE_URL}/films/${film.slug}`,
				name: film.title,
			})),
		},
	});
</script>

<svelte:head>
	<!-- The descriptions are set in Merriweather and sit in the first screen;
	     app.html only preloads the home page's faces. -->
	<link
		rel="preload"
		href="/fonts/merriweather-latin.woff2"
		as="font"
		type="font/woff2"
		crossorigin="anonymous" />
</svelte:head>

<Seo
	title="Films · Brian Schwabauer"
	description="Every film on brianschwabauer.com, newest first: {films.length} short films from {first_year} to {last_year}, each with its own page."
	{json_ld} />

<section>
	<header>
		<h1>Films</h1>
		<p class="count">{films.length} films · {first_year}–{last_year}</p>
	</header>

	<ul>
		{#each films as film, i (film.slug)}
			<li style:--accent={film.accent}>
				<a href="/films/{film.slug}" {@attach ripple()}>
					<div class="poster">
						<img
							src={film.poster}
							alt=""
							width={film.poster_width}
							height={film.poster_height}
							loading={i < 3 ? 'eager' : 'lazy'}
							decoding="async" />
					</div>
					<div class="text">
						<p class="meta">{film.year} · {runtime(film.duration)}</p>
						<h2>{film.title}</h2>
						<p class="description">{film.description}</p>
					</div>
				</a>
			</li>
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

	/* The film page's prev/next panel, with the poster flush across its top. */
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

	.poster {
		aspect-ratio: 16 / 9;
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

	h2 {
		margin: var(--space-1) 0 0;
		font-family: var(--font-sans);
		font-size: clamp(1.15rem, 1.8vw, 1.4rem);
		font-weight: 800;
		line-height: 1.15;
		text-wrap: balance;
	}

	.description {
		margin: var(--space-2) 0 0;
		font-family: var(--font-serif);
		font-size: 0.95rem;
		line-height: 1.65;
		color: rgb(255 255 255 / 0.72);
		text-wrap: pretty;
	}
</style>
