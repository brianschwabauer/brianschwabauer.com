<script lang="ts">
	import { Video } from '@delightstack/components/media';
	import { ripple } from '@delightstack/utilities';
	import PlayFilm from '#lib/components/about/primitives/PlayFilm.svelte';
	import LazyMedia from '#lib/components/about/primitives/LazyMedia.svelte';
	import { governClips } from '#lib/components/about/clip-governor.ts';
	import Seo from '#lib/components/Seo.svelte';
	import { SITE_URL } from '#lib/seo.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const film = $derived(data.film);

	/** "6 min", or seconds for anything under a minute and a half. */
	const runtime = $derived(
		film.duration < 90
			? `${Math.round(film.duration)} sec`
			: `${Math.round(film.duration / 60)} min`,
	);
	const iso_duration = $derived(
		`PT${Math.floor(film.duration / 60)}M${Math.round(film.duration % 60)}S`,
	);

	const json_ld = $derived({
		'@context': 'https://schema.org',
		'@type': 'VideoObject',
		name: film.title,
		description: film.description,
		thumbnailUrl: film.poster,
		uploadDate: film.upload_date,
		duration: iso_duration,
		contentUrl: film.src,
		url: `${SITE_URL}/films/${film.slug}`,
		creator: { '@id': `${SITE_URL}/#person` },
		inLanguage: 'en-US',
	});
</script>

<svelte:head>
	<!-- The story is set in Merriweather and can sit in the first screen on a
	     phone; app.html only preloads the home page's faces. -->
	<link
		rel="preload"
		href="/fonts/merriweather-latin.woff2"
		as="font"
		type="font/woff2"
		crossorigin="anonymous" />
</svelte:head>

<Seo
	title="{film.title} ({film.year}) · Brian Schwabauer"
	description={film.description}
	image={film.poster}
	image_width={film.poster_width}
	image_height={film.poster_height}
	og_type="video.other"
	{json_ld} />

<article style:--accent={film.accent} style:--w={film.width} style:--h={film.height}>
	<div class="theater">
		<!-- The light off the screen: the poster, blurred to a glow, spilling
		     onto the dark around the frame the way a projector's does. -->
		<div class="spill" aria-hidden="true" style:background-image="url({film.poster})">
		</div>
		<div class="screen">
			<!-- Keyed so prev/next tears the old player down (stopping it) and
			     mounts a fresh one on the new film's poster. -->
			{#key film.slug}
				<Video
					src={film.src}
					poster={film.poster}
					lazy={false}
					title="{film.title} ({film.year})"
					aspect_ratio="{film.width} / {film.height}"
					preload="none" />
			{/key}
		</div>
	</div>

	<div class="notes">
		<header>
			<h1>{film.title}</h1>
			<p class="meta">
				<span>{film.year}</span>
				<span>{runtime}</span>
			</p>
			<p class="logline">{film.description}</p>
		</header>

		{#if film.story.length || film.credits.length}
			<div class="story">
				{#each film.story as paragraph (paragraph)}
					<p>{paragraph}</p>
				{/each}
				{#if film.credits.length}
					<dl class="credits">
						{#each film.credits as credit (credit.role)}
							<div>
								<dt>{credit.role}</dt>
								<dd>{credit.name}</dd>
							</div>
						{/each}
					</dl>
				{/if}
			</div>
		{/if}

		<!-- After the story in the source, so a phone reads the story before the
		     buttons; on a wide screen the grid tucks them under the header. -->
		<div class="links">
			{#each film.games as game (game.href)}
				<PlayFilm
					href={game.href}
					label="Play"
					meta={game.title}
					title={game.title}
					color={film.accent}
					icon="arrow" />
			{/each}
			<PlayFilm
				href={film.chapter.href}
				label="Read the chapter"
				meta={film.chapter.label}
				title={film.chapter.label}
				color={film.accent}
				icon="arrow" />
		</div>
	</div>

	{#if film.stills.length}
		<!-- Governed like the home page: off-screen clips hold still, and reduced
		     motion keeps them on a single frame. -->
		<div class="stills" use:governClips>
			{#each film.stills as still (still.src)}
				<div class="still" style:--r={still.width / still.height}>
					<LazyMedia
						src={still.src}
						alt={still.alt}
						ratio="{still.width} / {still.height}"
						shadow={false} />
					{#if still.caption}
						<p>{still.caption}</p>
					{/if}
				</div>
			{/each}
		</div>
	{/if}

	{#if data.prev || data.next}
		<nav aria-label="More films">
			{#if data.prev}
				<a class="neighbor prev" href="/films/{data.prev.slug}" {@attach ripple()}>
					<span class="dir">
						<svg viewBox="0 0 24 24" aria-hidden="true">
							<path d="M19 12H5M11 6l-6 6 6 6" />
						</svg>
						Previous film
					</span>
					<span class="title">{data.prev.title}</span>
					<span class="year">{data.prev.year}</span>
				</a>
			{/if}
			{#if data.next}
				<a class="neighbor next" href="/films/{data.next.slug}" {@attach ripple()}>
					<span class="dir">
						Next film
						<svg viewBox="0 0 24 24" aria-hidden="true">
							<path d="M5 12h14M13 6l6 6-6 6" />
						</svg>
					</span>
					<span class="title">{data.next.title}</span>
					<span class="year">{data.next.year}</span>
				</a>
			{/if}
		</nav>
	{/if}

	<div class="back">
		<PlayFilm href="/films" label="All films" icon="arrow" color={film.accent} />
	</div>
</article>

<style>
	.back {
		--play-film-offset: 0;
		display: flex;
		justify-content: center;
		margin-top: var(--space-7);
	}

	article {
		--tone: oklch(from var(--accent) max(l, 0.82) calc(c * 0.9) h);
		--gutter: clamp(1rem, 4vw, 3rem);
		color: #f2f2f2;
		padding-bottom: var(--space-8);
	}

	/* ---- the screen ------------------------------------------------------ */

	.theater {
		position: relative;
		isolation: isolate;
		display: grid;
		justify-items: center;
		padding: var(--space-3) var(--gutter) var(--space-6);
	}

	.spill {
		position: absolute;
		/* Starts well above the page, under the header: the blur fades a box's
		   edges, so a glow that began at the page top left a dark strip there. */
		inset: calc(-80px - 10rem) 0 0;
		z-index: -1;
		background-position: center;
		background-size: cover;
		filter: blur(70px) saturate(1.4);
		opacity: 0.32;
		pointer-events: none;
		/* Dissolves into the page along an eased curve, so the glow has no
		   bottom edge. */
		mask-image: linear-gradient(
			to bottom,
			rgb(0 0 0 / 1) 0%,
			rgb(0 0 0 / 1) 50%,
			rgb(0 0 0 / 0.987) 50.5%,
			rgb(0 0 0 / 0.951) 51.8%,
			rgb(0 0 0 / 0.896) 54%,
			rgb(0 0 0 / 0.825) 56.8%,
			rgb(0 0 0 / 0.741) 60.2%,
			rgb(0 0 0 / 0.648) 64%,
			rgb(0 0 0 / 0.55) 68.2%,
			rgb(0 0 0 / 0.45) 72.5%,
			rgb(0 0 0 / 0.352) 77%,
			rgb(0 0 0 / 0.259) 81.5%,
			rgb(0 0 0 / 0.175) 85.8%,
			rgb(0 0 0 / 0.104) 90%,
			rgb(0 0 0 / 0.049) 93.8%,
			rgb(0 0 0 / 0.013) 97.2%,
			rgb(0 0 0 / 0) 100%
		);
	}

	/* As large as the screen allows at the film's own aspect ratio: full width
	   on a phone; on a desktop, tall enough to leave the title peeking up from
	   below the fold. Letterboxed on black, never cropped. */
	.screen {
		width: min(100%, 90rem, calc((100svh - 13rem) * var(--w) / var(--h)));
		aspect-ratio: var(--w) / var(--h);
		background: #000;
		outline: 1px solid oklch(from var(--accent) l c h / 0.22);
		outline-offset: 0;
		/* The same corners as the player inside, so the black and the outline
		   follow its curve. */
		border-radius: var(--radius-lg, 8px);
		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: calc(var(--radius-lg, 8px) * var(--squircle-ratio, 2));
		}

		/* A few early posters were saved at the DV frame size, before the
		   anamorphic stretch. The player box already has the stream's true
		   shape, so filling it puts them back to the proportions the film
		   plays at, and changes nothing for a poster or stream that already
		   matches. */
		:global(video) {
			object-fit: fill;
		}
	}

	/* ---- the program notes ----------------------------------------------- */

	.notes {
		display: grid;
		grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
		/* The buttons come after the story in the source (see the markup) but sit
		   under the header here; the story spans both rows of the right column. */
		grid-template-rows: auto 1fr;
		grid-template-areas:
			'header story'
			'links story';
		gap: 0 clamp(2rem, 6vw, 6rem);
		header {
			grid-area: header;
		}
		.story {
			grid-area: story;
		}
		.links {
			grid-area: links;
			align-self: start;
		}
		max-width: 76rem;
		margin-inline: auto;
		padding-inline: var(--gutter);
	}

	h1 {
		margin: 0;
		font-family: var(--font-sans);
		font-size: clamp(2.2rem, 5vw, 3.6rem);
		font-weight: 900;
		line-height: 1.02;
		text-wrap: balance;
	}

	.meta {
		display: flex;
		gap: 0.75rem;
		margin: var(--space-2) 0 0;
		font-family: var(--font-mono);
		font-size: 0.8rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--tone);
		span + span {
			padding-left: 0.75rem;
			border-left: 1px solid oklch(from var(--accent) l c h / 0.4);
		}
	}

	.logline {
		max-width: 34ch;
		margin: var(--space-4) 0 0;
		font-size: 1.2rem;
		line-height: 1.45;
		color: rgb(255 255 255 / 0.88);
		text-wrap: pretty;
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--space-2);
		margin-top: var(--space-2);
	}

	.story {
		padding-top: 0.4rem;
		> :last-child {
			margin-bottom: 0;
		}
		p {
			max-width: 62ch;
			margin: 0 0 1.1em;
			font-family: var(--font-serif);
			font-size: 1rem;
			line-height: 1.8;
			color: rgb(255 255 255 / 0.78);
			text-wrap: pretty;
		}
	}

	.credits {
		margin: var(--space-4) 0 0;
		padding-top: var(--space-3);
		border-top: 1px solid rgb(255 255 255 / 0.12);
		div {
			display: flex;
			flex-wrap: wrap;
			gap: 0.25rem 1rem;
			padding: 0.2rem 0;
		}
		dt {
			font-family: var(--font-mono);
			font-size: 0.72rem;
			letter-spacing: 0.12em;
			text-transform: uppercase;
			color: rgb(255 255 255 / 0.55);
		}
		dd {
			margin: 0;
			color: #fff;
		}
	}

	/* ---- stills ----------------------------------------------------------- */

	/* One justified row: each still grows by its aspect ratio, so mixed
	   shapes share a height instead of being cropped to one. */
	.stills {
		display: flex;
		gap: var(--space-3);
		max-width: 76rem;
		margin: var(--space-8) auto 0;
		padding-inline: var(--gutter);
	}
	.still {
		flex: var(--r) 1 0;
		min-width: 0;
		p {
			margin: 0.6rem 0 0;
			font-family: var(--font-mono);
			font-size: 0.75rem;
			letter-spacing: 0.04em;
			line-height: 1.5;
			color: rgb(255 255 255 / 0.6);
		}
	}

	/* ---- prev / next ------------------------------------------------------ */

	nav {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-3);
		max-width: 76rem;
		margin: var(--space-8) auto 0;
		padding-inline: var(--gutter);
	}

	.neighbor {
		--radius: var(--radius-lg, 10px);
		position: relative;
		overflow: hidden;
		display: grid;
		gap: 0.35rem;
		padding: var(--space-4) var(--space-5);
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

		&.next {
			grid-column: 2;
			text-align: right;
			justify-items: end;
		}

		&:hover {
			/* Colors snap in; the press still animates. */
			transition:
				translate 200ms ease,
				scale 200ms ease;
			background: oklch(from var(--accent) l c h / 0.1);
			border-color: oklch(from var(--accent) l c h / 0.55);
			.dir svg {
				translate: var(--nudge) 0;
			}
		}
		&:active {
			translate: 0 2px;
			scale: 0.985 0.94;
		}
		&:focus-visible {
			outline: 2px solid var(--tone);
			outline-offset: 3px;
		}
	}
	.prev {
		--nudge: -3px;
	}
	.next {
		--nudge: 3px;
	}

	.dir {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		font-family: var(--font-mono);
		font-size: 0.72rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--tone);
		svg {
			width: 1rem;
			height: 1rem;
			fill: none;
			stroke: currentColor;
			stroke-width: 2;
			stroke-linecap: round;
			stroke-linejoin: round;
			transition: translate 200ms ease;
		}
	}
	.neighbor .title {
		font-size: clamp(1.15rem, 2.2vw, 1.5rem);
		font-weight: 800;
		line-height: 1.15;
		text-wrap: balance;
	}
	.neighbor .year {
		font-family: var(--font-mono);
		font-size: 0.75rem;
		letter-spacing: 0.1em;
		color: rgb(255 255 255 / 0.5);
	}

	@media (max-width: 860px) {
		.notes {
			grid-template-columns: 1fr;
			grid-template-rows: none;
			grid-template-areas: none;
			gap: var(--space-5);
			header,
			.story,
			.links {
				grid-area: auto;
			}
			.links {
				margin-top: 0;
			}
		}
		.logline {
			max-width: none;
		}
	}

	@media (max-width: 640px) {
		.theater {
			padding: 0 0 var(--space-5);
		}
		/* Edge to edge on a phone: square corners, for the player too. */
		.screen {
			--radius-lg: 0px;
			outline: none;
		}
		.stills {
			flex-direction: column;
			gap: var(--space-5);
		}
		nav {
			grid-template-columns: 1fr;
		}
		.neighbor.next {
			grid-column: auto;
			grid-row: 1;
		}
	}
</style>
