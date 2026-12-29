<script lang="ts">
	import { Button, HelpTip } from '@delightstack/components/actions';

	let { data } = $props();

	const count = (n: number) => n.toLocaleString('en-US');
</script>

<svelte:head>
	<title>Admin — Readers</title>
</svelte:head>

<div class="page-header">
	<Button size="0" href="/admin" icon transparent aria-label="Back to admin">
		<svg
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			stroke-linecap="round"
			stroke-linejoin="round"
			aria-hidden="true">
			<line x1="19" y1="12" x2="5" y2="12" />
			<polyline points="12 19 5 12 12 5" />
		</svg>
	</Button>
	<h1>Readers</h1>
	<HelpTip
		label="About these numbers"
		text="Last 30 days. A chapter counts once a reader has had it on screen for 1.5 seconds. Nothing identifies the reader." />
</div>

<div class="pages">
	{#each data.pages as page, i (page.page)}
		<section aria-labelledby="reach-{i}">
			<h2 id="reach-{i}">{page.label}</h2>
			{#if page.views === 0}
				<p class="empty">No readers recorded yet.</p>
			{:else}
				<p class="total">
					<strong>{count(page.views)}</strong>
					page views
				</p>
				<ol>
					{#each page.chapters as chapter (chapter.id)}
						<li>
							<span class="label">{chapter.label}</span>
							<span class="views">{count(chapter.views)}</span>
							<span class="percent">{Math.round(chapter.percent)}%</span>
							<span class="bar" aria-hidden="true">
								<span style:width="{Math.min(chapter.percent, 100)}%"></span>
							</span>
						</li>
					{/each}
				</ol>
			{/if}
		</section>
	{/each}
</div>

<style>
	.page-header {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin-bottom: var(--space-5);
	}
	h1 {
		margin: 0;
		font-size: var(--text-2xl);
	}

	.pages {
		display: grid;
		gap: var(--space-5);
		align-items: start;
		@media (width >= 900px) {
			grid-template-columns: 1fr 1fr;
		}
	}

	section {
		--r: var(--radius-lg);
		padding: var(--space-4);
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: var(--r);
		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: calc(var(--r) * 2);
		}
	}
	h2 {
		margin: 0 0 var(--space-1);
		font-size: var(--text-lg);
	}
	.total {
		margin: 0 0 var(--space-4);
		color: var(--color-text-muted);
		strong {
			color: var(--color-text);
			font-size: var(--text-xl);
			font-variant-numeric: tabular-nums;
		}
	}
	.empty {
		margin: var(--space-3) 0 var(--space-2);
		color: var(--color-text-muted);
	}

	ol {
		display: grid;
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		grid-template-columns: 1fr auto 3.5em;
		column-gap: var(--space-3);
		row-gap: 6px;
		align-items: baseline;
		font-size: var(--text-sm);
	}
	.views,
	.percent {
		text-align: end;
		font-variant-numeric: tabular-nums;
	}
	.percent {
		color: var(--color-text-muted);
	}
	.bar {
		grid-column: 1 / -1;
		height: 6px;
		border-radius: 3px;
		background: var(--color-bg-muted);
		overflow: hidden;
		span {
			display: block;
			height: 100%;
			border-radius: inherit;
			background: var(--color-action);
		}
	}
</style>
