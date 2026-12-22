<script lang="ts">
	import { Modal } from '@delightstack/components/actions';
	import {
		GAMES,
		findGame,
		type AnyGameSlug,
		type GameSlug,
	} from '#lib/games/catalog.ts';
	import GamePlayer from './GamePlayer.svelte';

	/**
	 * The home page's game dialog. Loaded on the first open by
	 * GameModalHost, which owns the URL; this only shows the player.
	 */
	let {
		slug,
		from,
		onpick,
		onclose,
	}: {
		/** The game to show, or null when closed. */
		slug: GameSlug | null;
		/** The link that opened it, for the dialog to grow out of. */
		from?: HTMLElement;
		onpick: (slug: AnyGameSlug) => void;
		onclose: () => void;
	} = $props();

	// Closing keeps the last game on screen while the dialog leaves.
	let last = GAMES[0];
	const info = $derived((last = (slug && findGame(slug)) || last));
	const heading_id = 'game-modal-title';

	// The dialog mounts closed and opens a frame later: the host loads this
	// component on the first click, and a Modal that mounts already open
	// can't grow out of the link that opened it.
	let mounted = $state(false);
	$effect(() => {
		mounted = true;
	});

	let content = $state<HTMLDivElement>();

	/** Switch games in place, back at the top where the new stage is. */
	function pick(next: AnyGameSlug) {
		onpick(next);
		content?.closest('.body')?.scrollTo({ top: 0 });
	}
</script>

<Modal
	bind:open={() => slug !== null && mounted, (value) => value || onclose()}
	transition_target={from}
	width="min(72rem, 100vw - 2rem)"
	class="game-modal"
	aria-labelledby={heading_id}>
	<div class="content" bind:this={content}>
		<GamePlayer {info} heading="h2" {heading_id} onpick={pick} />
	</div>
</Modal>

<style>
	/* `div.` outranks the Modal's own single-class rules. Dark like the page
	   behind it, whatever the site theme. */
	:global(div.modal.game-modal) {
		--color-surface: #0c0c12;
		--color-border: rgb(255 255 255 / 0.08);
		color: #f2f2f2;
	}
	/* Full screen on phones: the Modal already spans the width there, so only
	   its height cap (set inline) has to go. */
	@media (max-width: 767px) {
		:global(div.modal.game-modal .body) {
			max-height: none !important;
			height: 100dvh;
		}
		/* The close button floats in the top corner here: start the title
		   below it. */
		.content {
			margin-top: 2rem;
		}
	}
	/* The page is near-black, so the default veil (text color at 20%) would
	   lighten it. Darken instead. */
	:global(div.modal.game-modal + .modal-bg::after) {
		background-color: #000;
		opacity: 0.55;
	}
</style>
