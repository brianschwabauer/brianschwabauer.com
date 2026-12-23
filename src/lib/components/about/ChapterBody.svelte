<script lang="ts">
	import type { Component } from 'svelte';
	import ChapterLive from './ChapterLive.svelte';

	// NO `pending` snippet on the boundary: with one, the SERVER renders the
	// pending snippet instead of the chapter, and the SSR HTML (and SEO) is gone.
	let {
		load,
		onlive = () => {},
	}: {
		load: () => Promise<{ default: Component }>;
		/** called once the chapter has mounted */
		onlive?: () => void;
	} = $props();
</script>

<!--
  Last-resort fallback for a chapter whose chunk failed even after the retry in
  `lazyChapter` and the layout's one guarded reload (e.g. offline mid-scroll).
  Without it a failed boundary renders NOTHING — the chapter silently vanishes.
  `reset` re-runs the await, and the loader's memo was cleared on failure, so
  the button genuinely re-attempts the import.
-->
{#snippet failed(_error: unknown, reset: () => void)}
	<div class="chapter-failed">
		<p>This chapter didn't load.</p>
		<button type="button" onclick={reset}>Try again</button>
	</div>
{/snippet}

<svelte:boundary {failed}>
	{@const Chapter = (await load()).default}
	<Chapter />
	<ChapterLive {onlive} />
</svelte:boundary>

<style>
	.chapter-failed {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1rem;
		padding: clamp(4rem, 10vw, 8rem) 1.5rem;
		font-family: var(--font-mono);
		color: rgba(255, 255, 255, 0.7);
	}
	.chapter-failed button {
		appearance: none;
		font: inherit;
		color: #fff;
		background: rgba(255, 255, 255, 0.08);
		border: 1px solid rgba(255, 255, 255, 0.25);
		border-radius: 8px;
		padding: 0.5rem 1.25rem;
		cursor: pointer;
		transition: background 200ms ease;
	}
	.chapter-failed button:hover {
		transition-duration: 0s;
		background: rgba(255, 255, 255, 0.16);
	}
</style>
