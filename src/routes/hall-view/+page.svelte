<script lang="ts">
	import PlayFilm from '#lib/components/about/primitives/PlayFilm.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import HallView from '#lib/hall-view/HallView.svelte';
	import { SITE_URL } from '#lib/seo.ts';

	/** The Festivals & KSMS chapter's red, which the home page's card uses. */
	const ACCENT = '#ff3a3a';
	const DESCRIPTION =
		'Walk the halls of Brian Schwabauer’s high school in Hall View, the Street View–style panorama viewer he built in 2010: a 360° panorama at every hallway junction, rebuilt to run in the browser.';

	const json_ld = {
		'@context': 'https://schema.org',
		'@type': 'WebApplication',
		name: 'Hall View',
		url: `${SITE_URL}/hall-view`,
		description: DESCRIPTION,
		dateCreated: '2010',
		image: `${SITE_URL}/hall-view/og.jpg`,
		author: { '@id': `${SITE_URL}/#person` },
		applicationCategory: 'Multimedia',
		operatingSystem: 'Web browser',
		inLanguage: 'en-US',
	};
</script>

<Seo
	title="Hall View (2010) · Brian Schwabauer"
	description={DESCRIPTION}
	image="/hall-view/og.jpg"
	{json_ld} />

<article style:--accent={ACCENT}>
	<header>
		<h1>
			Hall View <span class="year">2010</span>
		</h1>
		<p>
			Google Street View, but for our school. I shot a 360° panorama at every hallway
			junction the summer the building sat empty.
		</p>
	</header>

	<HallView accent={ACCENT} />

	<div class="back">
		<PlayFilm
			href="/#festivals-ksms"
			label="Back to Festivals & KSMS"
			color={ACCENT}
			icon="arrow" />
	</div>
</article>

<style>
	article {
		max-width: var(--breakpoint-xl);
		margin-inline: auto;
		padding: var(--space-4) var(--space-7) var(--space-8);
		color: #f2f2f2;
	}

	header {
		margin-bottom: var(--space-4);
		text-align: center;
	}
	h1 {
		margin: 0 0 var(--space-2);
		font-family: var(--font-sans);
		font-size: clamp(1.6rem, 3vw, 2.4rem);
		font-weight: 900;
		line-height: 1.1;
		text-wrap: balance;
	}
	.year {
		margin-left: 0.35em;
		font-family: var(--font-mono);
		font-size: 0.5em;
		font-weight: 500;
		letter-spacing: 0.08em;
		vertical-align: 0.35em;
		color: oklch(from var(--accent) max(l, 0.8) calc(c * 0.9) h);
	}
	header p {
		max-width: 62ch;
		margin: 0 auto;
		font-size: 1rem;
		line-height: 1.55;
		color: rgb(255 255 255 / 0.75);
		text-wrap: pretty;
	}

	.back {
		--play-film-offset: 0;
		display: flex;
		justify-content: center;
		margin-top: var(--space-7);
	}

	@media (max-width: 860px) {
		article {
			padding-inline: var(--space-3);
		}
	}
</style>
