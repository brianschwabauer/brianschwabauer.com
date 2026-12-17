<script lang="ts">
	import { page } from '$app/state';
	import { ripple } from '@delightstack/utilities';

	/**
	 * The quiet "Film page" link beside the title of a film that plays inline on
	 * the home page (an inline player has no lightbox, so no lightbox action).
	 * `media_key` is the film's folder on the media CDN. The home page's load
	 * hands over only the films that have a page (`film_pages`, media key →
	 * slug), so a film without one renders nothing here.
	 */
	let { media_key, title }: { media_key: string; title: string } = $props();

	const slug = $derived(
		(page.data.film_pages as Record<string, string> | undefined)?.[media_key],
	);
</script>

{#if slug}
	<a
		href="/films/{slug}"
		aria-label="{title}: film page"
		{@attach ripple({ opacity: 0.12 })}>
		Film page
	</a>
{/if}

<style>
	a {
		--radius: 6px;
		position: relative;
		overflow: hidden;
		display: inline-flex;
		align-items: center;
		min-height: 24px;
		/* The padding is the hit target; the negative margin keeps the text
		   itself where the eye expects it, on the title's line. */
		padding: 0.25rem 0.5rem;
		margin: -0.25rem -0.5rem;
		border-radius: var(--radius);
		font-family: var(--font-mono);
		font-size: 0.72rem;
		font-weight: 500;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		white-space: nowrap;
		color: rgb(255 255 255 / 0.6);
		text-decoration: underline;
		text-decoration-color: rgb(255 255 255 / 0.28);
		text-decoration-thickness: 1px;
		text-underline-offset: 0.3em;
		background: rgb(255 255 255 / 0);
		transition:
			color 250ms ease,
			text-decoration-color 250ms ease,
			background-color 250ms ease,
			translate 150ms ease,
			scale 150ms ease;

		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: calc(var(--radius) * 2);
		}

		&:hover {
			transition:
				translate 150ms ease,
				scale 150ms ease;
			color: #fff;
			text-decoration-color: rgb(255 255 255 / 0.8);
			background: rgb(255 255 255 / 0.07);
		}
		&:active {
			translate: 0 1px;
			scale: 0.96;
		}
		&:focus-visible {
			outline: 2px solid rgb(255 255 255 / 0.8);
			outline-offset: 2px;
		}
	}
</style>
