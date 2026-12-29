<script lang="ts">
	import { ripple } from '@delightstack/utilities';

	interface Props {
		tags: string[];
		activeTag: string | null;
		onChange: (tag: string | null) => void;
	}

	let { tags, activeTag, onChange }: Props = $props();

	// The row scrolls on a phone: bring the chosen chip into view, on load and
	// after each change. Only the row moves, never the page.
	let row = $state<HTMLElement>();
	$effect(() => {
		void activeTag;
		const chip = row?.querySelector<HTMLElement>('.active');
		if (!row || !chip) return;
		row.scrollTo({
			left: chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2,
			behavior: 'smooth',
		});
	});
</script>

<div class="filters" bind:this={row}>
	<button
		class="filter-btn"
		class:active={activeTag === null}
		onclick={() => onChange(null)}
		{@attach ripple({ zIndex: 1 })}>
		All Posts
	</button>
	{#each tags as tag (tag)}
		<button
			class="filter-btn"
			class:active={activeTag === tag}
			onclick={() => onChange(tag)}
			{@attach ripple({ zIndex: 1 })}>
			{tag}
		</button>
	{/each}
</div>

<style>
	.filters {
		position: relative;
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		justify-content: center;
		/* One swipeable line on a phone, running off both screen edges. */
		@media (max-width: 767px) {
			--bleed: var(--space-3);
			align-self: stretch;
			flex-wrap: nowrap;
			justify-content: safe center;
			margin-inline: calc(var(--bleed) * -1);
			padding: 4px var(--bleed);
			overflow-x: auto;
			overflow-y: clip;
			scroll-padding-inline: var(--bleed);
			scrollbar-width: none;
			/* Fade whichever edge has more chips past it. */
			@supports (animation-timeline: scroll()) {
				mask-image: linear-gradient(
					to right,
					rgb(0 0 0 / 0) calc(var(--fade-start) * 0),
					rgb(0 0 0 / 0.02) calc(var(--fade-start) * 0.083),
					rgb(0 0 0 / 0.074) calc(var(--fade-start) * 0.167),
					rgb(0 0 0 / 0.156) calc(var(--fade-start) * 0.25),
					rgb(0 0 0 / 0.259) calc(var(--fade-start) * 0.333),
					rgb(0 0 0 / 0.376) calc(var(--fade-start) * 0.417),
					rgb(0 0 0 / 0.5) calc(var(--fade-start) * 0.5),
					rgb(0 0 0 / 0.624) calc(var(--fade-start) * 0.583),
					rgb(0 0 0 / 0.741) calc(var(--fade-start) * 0.667),
					rgb(0 0 0 / 0.844) calc(var(--fade-start) * 0.75),
					rgb(0 0 0 / 0.926) calc(var(--fade-start) * 0.833),
					rgb(0 0 0 / 0.98) calc(var(--fade-start) * 0.917),
					rgb(0 0 0 / 1) calc(var(--fade-start) * 1),
					rgb(0 0 0 / 1) calc(100% - var(--fade-end) * 1),
					rgb(0 0 0 / 0.98) calc(100% - var(--fade-end) * 0.917),
					rgb(0 0 0 / 0.926) calc(100% - var(--fade-end) * 0.833),
					rgb(0 0 0 / 0.844) calc(100% - var(--fade-end) * 0.75),
					rgb(0 0 0 / 0.741) calc(100% - var(--fade-end) * 0.667),
					rgb(0 0 0 / 0.624) calc(100% - var(--fade-end) * 0.583),
					rgb(0 0 0 / 0.5) calc(100% - var(--fade-end) * 0.5),
					rgb(0 0 0 / 0.376) calc(100% - var(--fade-end) * 0.417),
					rgb(0 0 0 / 0.259) calc(100% - var(--fade-end) * 0.333),
					rgb(0 0 0 / 0.156) calc(100% - var(--fade-end) * 0.25),
					rgb(0 0 0 / 0.074) calc(100% - var(--fade-end) * 0.167),
					rgb(0 0 0 / 0.02) calc(100% - var(--fade-end) * 0.083),
					rgb(0 0 0 / 0) calc(100% - var(--fade-end) * 0)
				);
				animation: edge-fade linear both;
				animation-timeline: scroll(self inline);
			}
		}
	}

	/* Registered so the fade widths interpolate. */
	@property --fade-start {
		syntax: '<length>';
		inherits: false;
		initial-value: 0px;
	}
	@property --fade-end {
		syntax: '<length>';
		inherits: false;
		initial-value: 0px;
	}
	@keyframes edge-fade {
		0% {
			--fade-start: 0px;
			--fade-end: 56px;
		}
		25%,
		75% {
			--fade-start: 56px;
			--fade-end: 56px;
		}
		100% {
			--fade-start: 56px;
			--fade-end: 0px;
		}
	}

	/* Registered so the press depth interpolates on its own transition
	   entry — the hover rule's 0s durations can't touch it (see
	   PostCard.svelte for the full recipe). */
	@property --press {
		syntax: '<number>';
		inherits: false;
		initial-value: 0;
	}

	.filter-btn {
		/* position + overflow so the ripple overlay is anchored inside the chip
		   and clipped to the pill shape. */
		position: relative;
		overflow: hidden;
		flex: none;
		padding: var(--space-2) var(--space-3);
		background: transparent;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-full);
		color: var(--color-text-muted);
		font-size: var(--text-sm);
		font-weight: 500;
		cursor: pointer;
		/* Same press-down recipe as delightstack <Button>, but using the
		   `perspective()` transform function so each chip is its own vanishing
		   point — otherwise a shared `perspective` on the parent makes edge
		   chips tip toward the row's center instead of pushing straight back. */
		transform: perspective(100px)
			translate3d(
				0,
				calc(var(--press) * 1px),
				calc(var(--press) * clamp(-10px, 0.2em - 12px, -2px))
			);
		transition:
			background-color var(--duration-slow),
			color var(--duration-slow),
			border-color var(--duration-slow),
			--press 200ms ease;
	}

	.filter-btn:hover {
		/* Instant hover-in for everything except --press, which keeps its
		   duration so the :active depress animates even while hovered. */
		transition-duration: 0s, 0s, 0s, 200ms;
		background: var(--color-action-bg);
		border-color: var(--color-action);
		color: var(--color-text);
	}

	.filter-btn:active:not(:disabled) {
		--press: 1;
	}

	.filter-btn.active {
		background: var(--color-action);
		border-color: var(--color-action);
		color: white;
	}

	/* The active chip already wears the filled treatment, so hover holds it
	   rather than falling back to the outlined hover colors. */
	.filter-btn.active:hover {
		transition-duration: 0s, 0s, 0s, 200ms;
		background: var(--color-action);
		border-color: var(--color-action);
		color: white;
	}
</style>
