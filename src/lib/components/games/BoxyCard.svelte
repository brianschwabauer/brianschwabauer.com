<script lang="ts">
	import type { Component, ComponentProps } from 'svelte';
	import { page } from '$app/state';
	import { ripple } from '@delightstack/utilities';
	import type BoxyDriftType from './BoxyDrift.svelte';
	import { openGame } from './game-modal.ts';

	/**
	 * Boxy McSquares' title screen, live in the story. Playing grows it into the
	 * whole game over the page; without that it links to the game's own page.
	 *
	 * The squares and the game are separate chunks, fetched as the card gets
	 * close, so neither is in the page's initial JS and the first click is quick.
	 */

	let scene = $state<HTMLAnchorElement>();
	let menu = $state<HTMLSpanElement>();
	let BoxyDrift = $state.raw<Component<ComponentProps<typeof BoxyDriftType>>>();
	let day = $state.raw<ComponentProps<typeof BoxyDriftType>['place']>();

	// Nobody can see the card behind an open game, so its squares take a break.
	const playing = $derived(
		BoxyDrift !== undefined &&
			(page.shallow?.url ?? page.url).searchParams.get('game') === 'boxy-mcsquares',
	);

	$effect(() => {
		if (!scene) return;
		const near = new IntersectionObserver(
			([entry]) => {
				if (!entry.isIntersecting) return;
				near.disconnect();
				Promise.all([import('./BoxyDrift.svelte'), import('#lib/games/boxy-art.ts')])
					.then(([drift, art]) => {
						day = art.DAY;
						BoxyDrift = drift.default;
						return import('./BoxyOverlay.svelte');
					})
					// The card is a link either way.
					.catch((error) => console.error('Boxy McSquares failed to load', error));
			},
			{ rootMargin: '600px 0px' },
		);
		near.observe(scene);
		return () => near.disconnect();
	});
</script>

<a
	class="scene"
	href="/games/boxy-mcsquares"
	aria-label="Play Boxy McSquares"
	bind:this={scene}
	onclick={(e) => openGame(e, 'boxy-mcsquares')}
	{@attach ripple()}>
	<span class="backdrop" aria-hidden="true">
		{#each { length: 7 }, i (i)}<i></i>{/each}
	</span>
	{#if BoxyDrift && day && !playing}
		<BoxyDrift {menu} place={day} />
	{/if}
	<span class="menu" bind:this={menu}>
		<img
			src="/games/boxy-mcsquares/logo.svg"
			alt=""
			width="1520"
			height="970"
			loading="lazy"
			decoding="async" />
		<span class="play" aria-hidden="true">Play</span>
	</span>
</a>

<style>
	.scene {
		--radius: var(--radius-lg, 10px);
		position: relative;
		isolation: isolate;
		display: block;
		height: clamp(27rem, 42vw, 32rem);
		overflow: hidden;
		border-radius: var(--radius);
		background: #d5e2ff;
		text-decoration: none;
		user-select: none;
		-webkit-user-select: none;
		-webkit-tap-highlight-color: transparent;
		transition: scale 200ms ease;

		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: calc(var(--radius) * 2);
		}
		&:active {
			scale: 0.99;
		}
		&:focus-visible {
			outline: 3px solid #00f2c3;
			outline-offset: 3px;
		}
	}

	/* The game's own out-of-focus squares. */
	.backdrop {
		position: absolute;
		inset: 0;
		z-index: -1;

		i {
			position: absolute;
			width: 13rem;
			aspect-ratio: 1;
			border-radius: 2.6rem;
			background: var(--c);
			filter: blur(18px);
			opacity: 0.9;
			&:nth-child(1) {
				--c: #b6f5c3;
				inset: -8% auto auto 2%;
			}
			&:nth-child(2) {
				--c: #ffd9ae;
				inset: -18% auto auto 54%;
			}
			&:nth-child(3) {
				--c: #e6b8ff;
				inset: 8% auto auto 80%;
			}
			&:nth-child(4) {
				--c: #ffb9b9;
				inset: 30% auto auto 20%;
			}
			&:nth-child(5) {
				--c: #b3ecff;
				inset: 62% auto auto -4%;
			}
			&:nth-child(6) {
				--c: #fff0a8;
				inset: 64% auto auto 88%;
			}
			&:nth-child(7) {
				--c: #b5c4ff;
				inset: 58% auto auto 60%;
			}
		}
	}

	.menu {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--space-4);
		padding-bottom: 1.5rem;
	}
	img {
		display: block;
		width: min(21rem, 66%);
		height: auto;
	}

	/* The game's Play button: a darker lip along the bottom that gives way when
	   the card is pressed. */
	.play {
		--c: #d94646;
		--lip: 7px;
		--radius: var(--radius-xl);
		padding: 0.55em 1.5em 0.72em;
		border-radius: var(--radius);
		background: var(--c);
		box-shadow: inset 0 calc(var(--lip) * -1) 0 oklch(from var(--c) calc(l - 0.13) c h);
		color: #fff;
		font-family: 'Nunito Sans', var(--font-sans);
		font-size: 1.625rem;
		font-weight: 900;
		line-height: 1.2;
		transition:
			background 300ms ease,
			translate 200ms ease;

		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: calc(var(--radius) * 2);
		}
	}
	.scene:hover .play {
		/* The color snaps in; the press still moves. */
		transition: translate 200ms ease;
		background: oklch(from var(--c) calc(l + 0.06) c h);
	}
	.scene:active .play {
		--lip: 1px;
		translate: 0 3px;
	}

	/* Room for the squares above the logo as well as below the button. */
	@media (max-width: 640px) {
		.menu {
			padding-bottom: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.scene:active {
			scale: none;
		}
	}
</style>
