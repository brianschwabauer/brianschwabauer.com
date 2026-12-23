<script lang="ts">
	/**
	 * One chapter of the story, hydrated on its own.
	 *
	 * A chapter used to be a `<svelte:boundary>` with an `await` in it, directly
	 * in the page. Svelte puts every such boundary in the page's one hydration
	 * batch, so no effect anywhere — the hero's button included — ran until the
	 * LAST chapter's chunk had arrived, and then all of them ran in one long task.
	 *
	 * So the page only adopts the wrapper element here and never looks inside it.
	 * The server-rendered chapter stays on screen untouched until the queue calls
	 * `hydrate`, which gives it a separate root. Nothing else may touch the markup
	 * before that: one extra element in it breaks the chapter's hydration. The
	 * `data-live` attribute says when it is safe (the clip governor waits for it).
	 * `adopt` is false when there is no
	 * server markup to take over (a client-side navigation); then the chapter
	 * simply renders in place.
	 */
	import { createRawSnippet, getAllContexts, hydrate, unmount } from 'svelte';
	import type { Component } from 'svelte';
	import ChapterBody from './ChapterBody.svelte';
	import type { ChapterQueue } from './chapter-queue.ts';

	let {
		load,
		queue,
		adopt,
	}: {
		load: () => Promise<{ default: Component }>;
		queue: ChapterQueue;
		adopt: boolean;
	} = $props();

	const context = getAllContexts();
	// Rendered through a variable on purpose: a dynamic component is what gives
	// the server markup the exact start and end markers `hydrate` looks for.
	const body = { Component: ChapterBody };

	const adopted = createRawSnippet(() => ({
		// Never called: `adopt` is only true while hydrating.
		render: () => '<div data-chapter></div>',
		setup(el) {
			let instance: Record<string, unknown> | undefined;
			queue.add({
				el,
				load,
				hydrate: () => {
					instance = hydrate(ChapterBody, {
						target: el,
						props: { load, onlive: () => el.setAttribute('data-live', '') },
						context,
					});
				},
			});
			return () => {
				if (instance) unmount(instance);
			};
		},
	}));
</script>

{#snippet server()}<div data-chapter>
		<body.Component {load} />
	</div>{/snippet}

{#if adopt}
	{@render (import.meta.env.SSR ? server : adopted)()}
{:else}
	<ChapterBody {load} />
{/if}

<style>
	[data-chapter] {
		display: contents;
	}
</style>
