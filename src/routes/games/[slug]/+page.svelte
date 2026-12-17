<script lang="ts">
	import PlayFilm from '#lib/components/about/primitives/PlayFilm.svelte';
	import GamePlayer from '#lib/components/games/GamePlayer.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { SITE_URL } from '#lib/seo.ts';
	import { GAMES, findGame } from '#lib/games/catalog.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const info = $derived(findGame(data.slug) ?? GAMES[0]);
	const json_ld = $derived({
		'@context': 'https://schema.org',
		'@type': 'VideoGame',
		name: info.title,
		url: `${SITE_URL}/games/${info.slug}`,
		description: info.description,
		dateCreated: info.year,
		image: `${SITE_URL}/games/${info.slug}/og.jpg`,
		author: { '@id': `${SITE_URL}/#person` },
		gamePlatform: 'Web browser',
		applicationCategory: 'Game',
		inLanguage: 'en-US',
	});
</script>

<Seo
	title="{info.title} ({info.year}) · Brian Schwabauer"
	description={info.description}
	image="/games/{info.slug}/og.jpg"
	{json_ld} />

<article>
	<GamePlayer {info} />

	<div class="back">
		<PlayFilm
			href={info.chapter.href}
			label="Back to {info.chapter.label}"
			color={info.accent}
			icon="arrow" />
	</div>
</article>

<style>
	article {
		max-width: var(--breakpoint-xl);
		margin-inline: auto;
		padding: var(--space-4) var(--space-7) var(--space-8);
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
