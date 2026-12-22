<script lang="ts">
	import { quartOut } from 'svelte/easing';
	import { focusTrap } from '@delightstack/utilities';
	import BoxyGame from './BoxyGame.svelte';

	/**
	 * Boxy McSquares over the whole story page. Loaded on demand by
	 * GameModalHost, which owns the URL; this grows it out of the card that
	 * opened it, and back.
	 */
	let {
		from,
		onclose,
	}: {
		/** What was clicked. The game starts at once; without it, on its title screen. */
		from?: HTMLElement;
		onclose: () => void;
	} = $props();

	let overlay = $state<HTMLDivElement>();

	/** Fully open: the page behind stops painting, so the game has every frame. */
	let settled = $state(false);

	/** Opens like a window from the card's place on the page. */
	function grow(_node: HTMLElement, { duration }: { duration: number }) {
		const card = from?.isConnected ? from.getBoundingClientRect() : undefined;
		const visible = card && card.bottom > 0 && card.top < innerHeight;
		if (!visible || matchMedia('(prefers-reduced-motion: reduce)').matches) {
			return { duration: 150, css: (t: number) => `opacity: ${t}` };
		}
		const top = Math.max(card.top, 0);
		const right = Math.max(innerWidth - card.right, 0);
		const bottom = Math.max(innerHeight - card.bottom, 0);
		const left = Math.max(card.left, 0);
		return {
			duration,
			easing: quartOut,
			css: (_t: number, u: number) =>
				`clip-path: inset(${top * u}px ${right * u}px ${bottom * u}px ${left * u}px round ${20 * u}px)`,
		};
	}
</script>

<div
	class="overlay"
	class:settled
	role="dialog"
	aria-modal="true"
	aria-label="Boxy McSquares"
	tabindex="-1"
	bind:this={overlay}
	in:grow|global={{ duration: 380 }}
	out:grow|global={{ duration: 260 }}
	onintroend={() => (settled = true)}
	onoutrostart={() => (settled = false)}
	{@attach focusTrap({
		escapeDeactivates: false,
		allowOutsideClick: true,
		returnFocusOnDeactivate: true,
		initialFocus: () => overlay,
	})}>
	<BoxyGame
		autostart={from !== undefined}
		{onclose}
		more={{ href: '/games/boxy-mcsquares#history', label: '13 years in the making' }} />
</div>

<style>
	:global(html:has(.overlay)) {
		overflow: hidden;
	}
	/* The page's own wrapper: tooltips and confetti are drawn outside it. */
	:global(.app:has(.overlay.settled)) {
		visibility: hidden;
	}
	.overlay {
		visibility: visible;
		position: fixed;
		inset: 0;
		z-index: var(--layer-modal);
		display: grid;
		overscroll-behavior: contain;
		outline: none;
	}
</style>
