<script lang="ts">
	import PlayFilm from '#lib/components/about/primitives/PlayFilm.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import KsmsSite from '#lib/ksms/KsmsSite.svelte';
	import { SITE_URL } from '#lib/seo.ts';

	/** The Festivals & KSMS chapter's red, which the home page's card uses. */
	const ACCENT = '#ff3a3a';
	const DESCRIPTION =
		'KSMS Central Command, the website Brian Schwabauer built in Flash for his high school’s broadcasting class in 2010: an elevator ride for an intro and a wall of student videos, rebuilt to run in the browser.';

	const json_ld = {
		'@context': 'https://schema.org',
		'@type': 'CreativeWork',
		name: 'KSMS Central Command',
		url: `${SITE_URL}/ksms`,
		description: DESCRIPTION,
		dateCreated: '2010',
		image: `${SITE_URL}/ksms/og.jpg`,
		author: { '@id': `${SITE_URL}/#person` },
		inLanguage: 'en-US',
	};
</script>

<Seo
	title="KSMS Central Command (2010) · Brian Schwabauer"
	description={DESCRIPTION}
	image="/ksms/og.jpg"
	{json_ld} />

<article style:--accent={ACCENT}>
	<header>
		<h1>
			KSMS Central Command <span class="year">2010</span>
		</h1>
		<p>
			The website I built in Flash for our high school broadcasting class, elevator ride
			and all.
		</p>
	</header>

	<KsmsSite />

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
