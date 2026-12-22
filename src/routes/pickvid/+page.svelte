<script lang="ts">
	import PlayFilm from '#lib/components/about/primitives/PlayFilm.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import PickVid from '#lib/pickvid/PickVid.svelte';
	import { SITE_URL } from '#lib/seo.ts';

	/** The College chapter's purple, which the home page's card uses. */
	const ACCENT = '#7a4dff';
	const DESCRIPTION =
		'PickVid, a college group project from 2014: a group of friends gets silly photo prompts, and the app cuts the answers into a hollywood-style movie trailer. A demo that runs in the browser.';

	const json_ld = {
		'@context': 'https://schema.org',
		'@type': 'WebApplication',
		name: 'PickVid',
		url: `${SITE_URL}/pickvid`,
		description: DESCRIPTION,
		dateCreated: '2014',
		image: `${SITE_URL}/pickvid/og.jpg`,
		author: { '@id': `${SITE_URL}/#person` },
		applicationCategory: 'Multimedia',
		operatingSystem: 'Web browser',
		inLanguage: 'en-US',
	};
</script>

<Seo
	title="PickVid (2014) · Brian Schwabauer"
	description={DESCRIPTION}
	image="/pickvid/og.jpg"
	{json_ld} />

<article style:--accent={ACCENT}>
	<header>
		<h1>
			PickVid <span class="year">2014</span>
		</h1>
		<p>
			A college group project. You and your friends each take silly pictures, and the app
			turns them into a movie trailer. The friends in this demo are the ones from our
			promo video.
		</p>
	</header>

	<PickVid />

	<div class="back">
		<PlayFilm href="/#college" label="Back to College" color={ACCENT} icon="arrow" />
	</div>
</article>

<style>
	article {
		max-width: 1280px;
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
