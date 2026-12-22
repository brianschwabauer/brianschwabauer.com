<script lang="ts">
	import BoxyGame from '#lib/components/games/BoxyGame.svelte';
	import GamesRow from '#lib/components/games/GamesRow.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { BOXY } from '#lib/games/catalog.ts';
	import { SITE_URL } from '#lib/seo.ts';

	const image = `/games/${BOXY.slug}/og.jpg`;
	const json_ld = {
		'@context': 'https://schema.org',
		'@type': 'VideoGame',
		name: BOXY.title,
		url: `${SITE_URL}/games/${BOXY.slug}`,
		description: BOXY.description,
		dateCreated: BOXY.year,
		image: `${SITE_URL}${image}`,
		author: { '@id': `${SITE_URL}/#person` },
		gamePlatform: 'Web browser',
		applicationCategory: 'Game',
		inLanguage: 'en-US',
	};

	const VERSIONS = [
		{
			year: '2014',
			src: 'version-2014.avif',
			alt: 'Glossy squares with big eyes piled up in front of a cloudy sky.',
			text: 'The squares get faces, and a clock to race.',
		},
		{
			year: '2018',
			src: 'version-2018.avif',
			alt: 'A title screen mockup: the Boxy McSquares logo over Start and Menu buttons.',
			text: 'A logo, a villain, and a rebuild I filmed for YouTube.',
		},
		{
			year: '2023',
			src: 'version-2023.avif',
			alt: 'Blurry blank squares behind the words Start Game.',
			text: 'Started over again. Got as far as blank squares.',
		},
		{
			year: '2026',
			src: 'version-2026.avif',
			alt: 'The finished game: a pile of square characters with Dr. Curvy, a purple circle in a monocle, rolling over them.',
			text: 'Finished.',
		},
	];
</script>

<Seo
	title="{BOXY.title} · Brian Schwabauer"
	description={BOXY.description}
	{image}
	{json_ld} />

<BoxyGame more={{ href: '#history', label: '13 years in the making' }} />

<section class="history" id="history">
	<h2>13 years in the making</h2>
	<p>
		I started this game in Flash in 2013 and called it Square Hit. I kept rebuilding it,
		and never finished it. Until now.
	</p>
	<ol>
		{#each VERSIONS as version (version.year)}
			<li>
				<img
					src="/games/{BOXY.slug}/{version.src}"
					alt={version.alt}
					width="400"
					height="712"
					loading="lazy"
					decoding="async" />
				<h3>{version.year}</h3>
				<p>{version.text}</p>
			</li>
		{/each}
	</ol>

	<div class="row">
		<GamesRow current={BOXY.slug} />
	</div>
</section>

<style>
	.history {
		position: relative;
		padding: var(--space-9) var(--space-4);
		color: #f2f2f2;

		> p {
			max-width: 44ch;
			margin: 0 auto var(--space-7);
			font-size: 1.125rem;
			line-height: 1.55;
			color: rgb(255 255 255 / 0.8);
			text-wrap: balance;
		}
	}

	h2,
	.history > p,
	ol {
		text-align: center;
	}

	h2 {
		margin: 0 0 var(--space-3);
		font-family: var(--font-sans);
		font-size: clamp(1.8rem, 4vw, 2.75rem);
		font-weight: 900;
		line-height: 1.1;
	}

	ol {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: var(--space-4);
		max-width: 62rem;
		margin: 0 auto var(--space-9);
		padding: 0;
		list-style: none;

		img {
			--radius: var(--radius-xl);
			display: block;
			width: 100%;
			height: auto;
			border-radius: var(--radius);
			@supports (corner-shape: squircle) {
				corner-shape: squircle;
				border-radius: calc(var(--radius) * 2);
			}
		}
		h3 {
			margin: var(--space-3) 0 var(--space-1);
			font-family: var(--font-sans);
			font-size: 1.375rem;
			font-weight: 900;
		}
		p {
			margin: 0;
			line-height: 1.45;
			color: rgb(255 255 255 / 0.8);
			text-wrap: balance;
		}
	}

	@media (max-width: 760px) {
		ol {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: var(--space-5) var(--space-3);
		}
	}
</style>
