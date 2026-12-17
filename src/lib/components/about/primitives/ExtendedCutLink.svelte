<script lang="ts">
	// The quiet way out of a trimmed chapter on the home page: the rest of the
	// chapter lives in the Extended Cut, at the same section id. Renders nothing
	// in the Extended Cut itself, where the whole chapter is already on screen.
	import PlayFilm from './PlayFilm.svelte';
	import { isExtendedCut } from '../extendedCut.ts';

	let {
		section,
		year,
		color,
	}: {
		/** The chapter's section id, shared by both cuts. */
		section: string;
		/** The chapter's year, as its YearMark shows it. */
		year: string;
		/** The chapter's accent, for the hover state. */
		color: string;
	} = $props();

	const extended = isExtendedCut();
</script>

{#if !extended}
	<div class="extended-cut-link">
		<PlayFilm
			href="/extended-cut#{section}"
			label="The rest of {year}"
			meta="Extended Cut"
			icon="arrow"
			{color}
			muted />
	</div>
{/if}

<style>
	.extended-cut-link {
		display: flex;
		margin-top: clamp(2.5rem, 6vw, 4rem);
		--play-film-offset: 0;
	}
</style>
