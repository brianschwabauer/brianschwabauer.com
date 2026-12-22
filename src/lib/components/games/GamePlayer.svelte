<script lang="ts">
	import type { AnyGameSlug, GameInfo, GameSlug } from '#lib/games/catalog.ts';
	import type { Game } from '#lib/games/engine.ts';
	import GameStage from './GameStage.svelte';
	import GamesRow from './GamesRow.svelte';

	/**
	 * One game, playable: its title and blurb, the stage, and the row of all
	 * the games. Rendered by /games/[slug] and by the home page's modal.
	 */
	let {
		info,
		heading = 'h1',
		heading_id,
		onpick,
	}: {
		info: GameInfo;
		/** h1 on the game's own page, h2 inside the home page's dialog. */
		heading?: 'h1' | 'h2';
		heading_id?: string;
		/** Switch games in place instead of following the row's links. */
		onpick?: (slug: AnyGameSlug) => void;
	} = $props();

	// Each game is its own chunk, fetched only when that game is shown.
	type StageSlug = Exclude<GameSlug, 'search-for-the-treasure'>;
	const LOADERS: Record<StageSlug, () => Promise<{ default: () => Game }>> = {
		'bear-bus-bash': () => import('#lib/games/bear-bus-bash.ts'),
		'scott-hirons-experience': () => import('#lib/games/scott-hirons-experience.ts'),
		'flava-g': () => import('#lib/games/flava-g.ts'),
		'pac-attack': () => import('#lib/games/pac-attack.ts'),
		'shooter-pilot': () => import('#lib/games/shooter-pilot.ts'),
		'street-fighter': () => import('#lib/games/street-fighter.ts'),
	};
</script>

<div class="game-player" style:--accent={info.accent}>
	<header>
		<svelte:element this={heading} id={heading_id} class="title">
			{info.title}
			<span class="year">{info.year}</span>
		</svelte:element>
		<p>{info.blurb}</p>
	</header>

	<!-- Keyed so switching games tears the old one down (loop, video, art)
	     and mounts a fresh stage on the new game's poster. -->
	{#key info.slug}
		{#if info.slug === 'search-for-the-treasure'}
			<!-- A film with menus, so it has a stage of its own. -->
			{#await import('./TreasureStage.svelte') then { default: TreasureStage }}
				<TreasureStage {info} />
			{/await}
		{:else}
			<GameStage {info} load={LOADERS[info.slug]} />
		{/if}
	{/key}

	<div class="row">
		<GamesRow current={info.slug} {onpick} />
	</div>
</div>

<style>
	.game-player {
		color: #f2f2f2;
	}

	header {
		margin-bottom: var(--space-4);
		text-align: center;
	}
	.title {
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

	.row {
		margin-top: var(--space-7);
	}
</style>
