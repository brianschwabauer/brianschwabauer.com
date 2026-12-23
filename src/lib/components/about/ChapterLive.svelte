<script lang="ts">
	/**
	 * Renders nothing. Placed after a chapter, it reports the moment that chapter
	 * has mounted: `hydrate` itself returns before the chapter's `await` resumes.
	 */
	import { onMount } from 'svelte';

	let { onlive }: { onlive: () => void } = $props();
	onMount(() => onlive());
</script>
