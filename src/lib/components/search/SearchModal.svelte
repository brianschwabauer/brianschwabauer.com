<script lang="ts">
	import { tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { create, load, search, type AnyOrama, type Results } from '@orama/orama';
	import { Button } from '@delightstack/components/actions';
	import { ripple } from '@delightstack/utilities';
	import { indexSchema, type SearchEntry } from '#lib/search.ts';
	import { scrollToSection } from '#lib/sectionNav.ts';
	import { bgStyle, thumbnailURL } from '#lib/client/images.ts';
	import { formatPostDate, isoPostDate } from '#lib/utils/date.ts';

	interface Props {
		open: boolean;
		/**
		 * If set, the query input is seeded with this string each time the modal
		 * opens. Used by the 404 page to pre-fill the unmatched slug so the user
		 * can refine without retyping.
		 */
		initialQuery?: string;
	}

	let { open = $bindable(), initialQuery = '' }: Props = $props();

	type Hit = SearchEntry & { score?: number };

	let query = $state('');
	let db = $state<AnyOrama | null>(null);
	let indexLoading = $state(false);
	let indexError = $state<string | null>(null);
	let suggestions = $state<Hit[]>([]);
	let keywordResults = $state<Hit[]>([]);
	let vectorResults = $state<Hit[] | null>(null);
	let vectorLoading = $state(false);
	let vectorError = $state<string | null>(null);
	let activeIndex = $state(0);
	/**
	 * Index of the result the pointer went down on, cleared the moment the
	 * pointer leaves it. A click only counts if it ends on the same result it
	 * started on — the normal web convention that lets you slide off a control
	 * to cancel the press.
	 */
	let pressedIndex = $state<number | null>(null);
	let inputEl: HTMLInputElement | null = $state(null);
	let listEl: HTMLDivElement | null = $state(null);

	const visibleResults = $derived(
		vectorResults !== null ? vectorResults : query.trim() ? keywordResults : suggestions,
	);

	const showFullResultsButton = $derived(
		Boolean(query.trim()) && vectorResults === null && !vectorLoading,
	);

	async function loadIndex() {
		if (db || indexLoading) return;
		indexLoading = true;
		indexError = null;
		try {
			const res = await fetch('/index.json');
			if (!res.ok) throw new Error(`Index fetch failed: ${res.status}`);
			const raw = await res.json();
			const next = create({ schema: indexSchema });
			load(next, raw);
			db = next as AnyOrama;
			await refreshSuggestions();
		} catch (err) {
			console.error('Search index load failed:', err);
			indexError = 'Search index unavailable.';
		} finally {
			indexLoading = false;
		}
	}

	async function refreshSuggestions() {
		if (!db) return;
		try {
			const r = (await search(db, {
				term: '',
				where: { type: 'blog' },
				sortBy: { property: 'date', order: 'DESC' },
				limit: 5,
			})) as Results<SearchEntry>;
			suggestions = r.hits.map((h) => ({ ...h.document, score: h.score }));
		} catch (err) {
			// sortBy may need explicit config; fall back to manual sort
			console.warn('sortBy fallback:', err);
			const r = (await search(db, { term: '', limit: 200 })) as Results<SearchEntry>;
			suggestions = r.hits
				.map((h) => ({ ...h.document, score: h.score }))
				.filter((h) => h.type === 'blog')
				.sort((a, b) => b.date - a.date)
				.slice(0, 5);
		}
	}

	function parseYearQuery(q: string): number | null {
		if (!/^\d{4}$/.test(q)) return null;
		const n = Number(q);
		return n >= 1900 && n <= 2100 ? n : null;
	}

	async function runKeywordSearch(q: string) {
		if (!db) {
			keywordResults = [];
			return;
		}
		const term = q.trim();
		if (!term) {
			keywordResults = [];
			return;
		}
		try {
			const year = parseYearQuery(term);
			if (year !== null) {
				const start = Date.UTC(year, 0, 1);
				const end = Date.UTC(year + 1, 0, 1) - 1;
				const yr = (await search(db, {
					term: '',
					where: { date: { between: [start, end] } },
					limit: 20,
				})) as Results<SearchEntry>;
				if (yr.hits.length > 0) {
					keywordResults = yr.hits
						.map((h) => ({ ...h.document, score: h.score }))
						.sort((a, b) => b.date - a.date);
					return;
				}
			}
			const r = (await search(db, {
				term,
				properties: ['title', 'summary', 'body', 'tags'],
				limit: 20,
				tolerance: 1,
			})) as Results<SearchEntry>;
			keywordResults = r.hits.map((h) => ({ ...h.document, score: h.score }));
		} catch (err) {
			console.error('Keyword search failed:', err);
			keywordResults = [];
		}
	}

	async function runVectorSearch() {
		const q = query.trim();
		if (!q) return;
		vectorLoading = true;
		vectorError = null;
		try {
			const res = await fetch(`/api/search/vector?q=${encodeURIComponent(q)}&limit=20`);
			if (!res.ok) throw new Error(`Vector search failed: ${res.status}`);
			const data = (await res.json()) as {
				results: { id: string; score: number; doc: SearchEntry }[];
			};
			vectorResults = data.results.map((r) => ({ ...r.doc, score: r.score }));
		} catch (err) {
			console.error('Vector search failed:', err);
			vectorError = 'Deep search unavailable.';
			vectorResults = [];
		} finally {
			vectorLoading = false;
		}
	}

	function close() {
		open = false;
	}

	function scrollToId(id: string) {
		const el = document.getElementById(id);
		if (!el) return;
		// Same converging jump the on-page nav uses: home sections are
		// `content-visibility: auto`, so a single scrollTo lands on placeholder
		// heights, and it's this that puts the section's year at the top rather
		// than the section's top padding.
		void scrollToSection(el, 64);
	}

	async function navigate(hit: Hit) {
		close();
		// Home chapters scroll to their section; the game and film pages are 'home'
		// entries too, but pages of their own, so they navigate like any other link.
		const hashIndex = hit.url.indexOf('#');
		const path = hit.url.slice(0, hashIndex);
		if (hit.type === 'home' && (path === '/' || path === '/extended-cut')) {
			const id = hit.url.slice(hashIndex + 1);
			// The Extended Cut has every home chapter too, so a home chapter found
			// from the Extended Cut stays on it.
			const here = page.url.pathname;
			if (here !== path && !(here === '/extended-cut' && path === '/')) {
				await goto(hit.url);
				await tick();
				requestAnimationFrame(() => scrollToId(id));
			} else {
				scrollToId(id);
			}
		} else {
			goto(hit.url);
		}
	}

	function handleResultClick(e: MouseEvent, hit: Hit, i: number) {
		// Middle-click, ctrl/cmd/shift-click and the like are the browser's to
		// handle — that's the whole reason these are anchors now. Let the real
		// href do its job and get out of the way.
		if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
		e.preventDefault();
		// `detail === 0` is a keyboard-activated click, which never had a
		// pointerdown to match against.
		const cancelled = e.detail > 0 && pressedIndex !== i;
		pressedIndex = null;
		if (cancelled) return;
		navigate(hit);
	}

	function handleKeydown(e: KeyboardEvent) {
		if (!open) return;
		if (e.key === 'Escape') {
			e.preventDefault();
			close();
			return;
		}
		const count = visibleResults.length;
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			if (count === 0) return;
			activeIndex = (activeIndex + 1) % count;
			scrollActiveIntoView();
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			if (count === 0) return;
			activeIndex = (activeIndex - 1 + count) % count;
			scrollActiveIntoView();
		} else if (e.key === 'Home') {
			if (count === 0) return;
			e.preventDefault();
			activeIndex = 0;
			scrollActiveIntoView();
		} else if (e.key === 'End') {
			if (count === 0) return;
			e.preventDefault();
			activeIndex = count - 1;
			scrollActiveIntoView();
		} else if (e.key === 'Enter') {
			const hit = visibleResults[activeIndex];
			if (hit) {
				e.preventDefault();
				navigate(hit);
			}
		}
	}

	function scrollActiveIntoView() {
		if (!listEl) return;
		const el = listEl.querySelector<HTMLElement>(`[data-result-index="${activeIndex}"]`);
		el?.scrollIntoView({ block: 'nearest' });
	}

	$effect(() => {
		if (open) {
			query = initialQuery;
			loadIndex();
			tick().then(() => {
				inputEl?.focus();
				// Select the seeded text so the user can either replace it or keep
				// editing — feels like a real "search this for me" handoff.
				if (initialQuery) inputEl?.select();
			});
			if (typeof document !== 'undefined') {
				document.body.style.overflow = 'hidden';
			}
		} else {
			query = '';
			keywordResults = [];
			vectorResults = null;
			vectorError = null;
			activeIndex = 0;
			pressedIndex = null;
			if (typeof document !== 'undefined') {
				document.body.style.overflow = '';
			}
		}
	});

	$effect(() => {
		// re-run keyword search whenever query changes
		const q = query;
		vectorResults = null;
		vectorError = null;
		activeIndex = 0;
		runKeywordSearch(q);
	});
</script>

<svelte:window onkeydown={handleKeydown} />

{#if open}
	<div
		class="backdrop"
		role="presentation"
		onclick={(e) => {
			if (e.target === e.currentTarget) close();
		}}>
		<div class="modal" role="dialog" aria-modal="true" aria-label="Search">
			<div class="search-bar">
				<svg
					class="search-icon"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					aria-hidden="true">
					<circle cx="11" cy="11" r="7" />
					<path d="m20 20-3.5-3.5" />
				</svg>
				<input
					bind:this={inputEl}
					bind:value={query}
					type="search"
					placeholder="Search posts, films, projects…"
					autocomplete="off"
					spellcheck="false"
					aria-label="Search" />
				<Button icon transparent size="0" onclick={close} aria-label="Close search">
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<line x1="18" y1="6" x2="6" y2="18" />
						<line x1="6" y1="6" x2="18" y2="18" />
					</svg>
				</Button>
			</div>

			<div class="results" bind:this={listEl}>
				{#if indexLoading && visibleResults.length === 0}
					<div class="state">Loading…</div>
				{:else if indexError}
					<div class="state error">{indexError}</div>
				{:else if visibleResults.length === 0 && query.trim()}
					<div class="state">
						No quick matches. Try a
						<button class="inline-link" type="button" onclick={runVectorSearch}>
							deep search
						</button>
						.
					</div>
				{:else}
					{#if vectorResults !== null}
						<div class="section-label">Deep Search Results</div>
					{:else if !query.trim()}
						<div class="section-label">Latest posts</div>
					{/if}

					{#each visibleResults as hit, i (hit.id)}
						<a
							href={hit.url}
							class="result"
							class:active={i === activeIndex}
							data-result-index={i}
							{@attach ripple({ opacity: 0.08 })}
							onmouseenter={() => (activeIndex = i)}
							onpointerdown={(e) => (pressedIndex = e.button === 0 ? i : null)}
							onpointerleave={() => {
								if (pressedIndex === i) pressedIndex = null;
							}}
							onpointercancel={() => (pressedIndex = null)}
							onclick={(e) => handleResultClick(e, hit, i)}>
							{#if hit.featuredImage}
								<div class="result-thumb" style={bgStyle(hit.featuredImage)}>
									<img src={thumbnailURL(hit.featuredImage)} alt="" loading="lazy" />
								</div>
							{:else if hit.imageUrl}
								<div class="result-thumb">
									<img src={hit.imageUrl} alt="" loading="lazy" />
								</div>
							{/if}
							<div class="result-body">
								<div class="result-title">{hit.title}</div>
								{#if hit.summary}
									<div class="result-summary">{hit.summary}</div>
								{/if}
								{#if (hit.date && hit.type === 'blog') || hit.tags?.length}
									<div class="result-meta">
										{#if hit.date && hit.type === 'blog'}
											<time class="result-date" datetime={isoPostDate(hit.date)}>
												{formatPostDate(hit.date)}
											</time>
										{/if}
										{#each hit.tags?.slice(0, 4) ?? [] as tag}
											<span class="tag">{tag}</span>
										{/each}
									</div>
								{/if}
							</div>
						</a>
					{/each}
				{/if}

				{#if vectorError}
					<div class="state error">{vectorError}</div>
				{/if}
			</div>

			<div class="footer">
				{#if vectorLoading}
					<span class="footer-status">Searching deeper…</span>
				{:else if showFullResultsButton}
					<Button transparent dense size="1" onclick={runVectorSearch}>
						<svg
							class="deep-icon"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							aria-hidden="true">
							<path d="M4 19V5a2 2 0 0 1 2-2h11l3 3v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />
							<path d="M8 10h8M8 14h5" />
						</svg>
						Deep Search
					</Button>
				{:else if vectorResults !== null}
					<Button transparent size="1" onclick={() => (vectorResults = null)}>
						Back
					</Button>
				{/if}
				<span class="hint">
					<kbd>↑</kbd>
					<kbd>↓</kbd>
					navigate
					<kbd>↵</kbd>
					open
					<kbd>esc</kbd>
					close
				</span>
			</div>
		</div>
	</div>
{/if}

<style>
	.backdrop {
		position: fixed;
		inset: 0;
		display: flex;
		align-items: flex-start;
		justify-content: center;
		padding: 8vh var(--space-3) var(--space-3);
		background: rgba(6, 6, 10, 0.55);
		backdrop-filter: blur(14px) saturate(140%);
		-webkit-backdrop-filter: blur(14px) saturate(140%);
		z-index: var(--layer-drawer);
		animation: fade-in 180ms ease;
	}

	.modal {
		width: 100%;
		max-width: 720px;
		max-height: min(80vh, 720px);
		display: flex;
		flex-direction: column;
		background: var(--color-surface);
		color: var(--color-text);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-xl);
		box-shadow: 0 30px 80px -20px rgba(0, 0, 0, 0.55);
		overflow: hidden;
		animation: scale-in 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
	}

	.search-bar {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		border-bottom: 1px solid var(--color-border);
	}

	.search-icon {
		width: 22px;
		height: 22px;
		color: var(--color-text-muted);
		flex-shrink: 0;
		margin-bottom: 2px;
	}

	.search-bar input {
		flex: 1;
		border: 0;
		background: transparent;
		font-size: var(--text-lg);
		padding: var(--space-2) 0;
	}

	.search-bar input:focus {
		outline: none;
		box-shadow: none;
		border: 0;
	}

	.search-bar input::-webkit-search-cancel-button {
		appearance: none;
	}

	.results {
		flex: 1;
		overflow-y: auto;
		padding: var(--space-2) var(--space-2) var(--space-2);
		/* Inline-size container so the item press can shed a fixed pixel amount
		   of width regardless of item width — see .result:active. */
		container-type: inline-size;
	}

	.section-label {
		font-family: var(--font-mono);
		font-size: 0.68rem;
		text-transform: uppercase;
		color: var(--color-text-muted);
		padding: var(--space-2) var(--space-2) var(--space-2);
	}

	.state {
		padding: var(--space-5) var(--space-3);
		text-align: center;
		color: var(--color-text-muted);
		font-size: var(--text-sm);
	}

	.state.error {
		color: var(--color-error);
	}

	.inline-link {
		color: var(--color-action);
		font: inherit;
		text-decoration: underline;
		padding: 0;
		background: transparent;
	}

	.result {
		/* The thumbnail's radius; the item's own radius is this plus the padding
		   that surrounds the thumbnail, so the gap between the two curves stays
		   an even 8px the whole way around the corner. */
		--thumb-radius: 12px;
		--pad: var(--space-2);
		display: flex;
		align-items: center;
		gap: var(--space-2);
		width: 100%;
		text-align: left;
		padding: var(--pad);
		border-radius: calc(var(--thumb-radius) + var(--pad));
		color: inherit;
		text-decoration: none;
		background: transparent;
		/* Positioning context for the ripple, which the attachment inserts as an
		   inset-0 first child. `isolate` keeps its z-index: -1 inside this item,
		   so it paints over the item's own background but under its content. */
		position: relative;
		isolation: isolate;
		transition:
			background-color 250ms,
			translate 200ms ease,
			scale 200ms ease;

		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			/* A squircle reads as roughly half the radius of the equivalent
			   rounded rect, so both radii here are doubled to compensate. */
			border-radius: calc((var(--thumb-radius) + var(--pad)) * var(--squircle-ratio, 2));
		}
	}

	.result:hover,
	.result.active {
		/*transition-duration: 0s;*/
		background: var(--color-bg-active);
		transition:
			translate 200ms ease,
			scale 200ms ease;
	}

	.result:active {
		/* Delightstack's two-axis press: x sheds a fixed pixel width whatever the
		   item's size (tan∘atan2 divides the two lengths against the .results
		   container), y squashes by the standard press ratio. Plain fallback
		   first for engines without trig or cqi units. */
		translate: 0 2px;
		scale: 0.98 var(--press-scale-y, 0.85);
		scale: clamp(0.9, 1 - tan(atan2(var(--press-shrink, 20px), 100cqi)), 1)
			var(--press-scale-y, 0.85);
	}

	.result-thumb {
		flex-shrink: 0;
		width: 160px;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		border-radius: var(--thumb-radius);
		border: 1px solid var(--color-border);

		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: calc(var(--thumb-radius) * var(--squircle-ratio, 2));
		}
	}

	.result-thumb img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.result-body {
		flex: 1;
		min-width: 0;
		padding-left: 0.25rem;
	}

	.result-date {
		flex-shrink: 0;
		font-size: 0.66rem;
		font-family: var(--font-mono);
		text-transform: uppercase;
		color: var(--color-text-muted);
	}

	.result-title {
		font-size: 1.0625rem;
		font-weight: 600;
		line-height: 1.3;
		margin-bottom: 2px;
	}

	.result-summary {
		font-size: 0.78rem;
		color: var(--color-text-muted);
		line-height: 1.4;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.result-meta {
		display: flex;
		align-items: center;
		/* One line only — tags past the edge are clipped rather than wrapped, so
		   a result never grows taller than its thumbnail. */
		flex-wrap: nowrap;
		overflow: hidden;
		gap: var(--space-1) var(--space-2);
		margin-top: var(--space-1);
	}

	.tag {
		flex-shrink: 0;
		font-size: 0.62rem;
		padding: 1px var(--space-2);
		border-radius: var(--radius-full);
		background: var(--color-bg-muted);
		color: var(--color-text-muted);
		font-family: var(--font-mono);
		white-space: nowrap;
		@supports (text-box: trim-both cap alphabetic) {
			text-box: trim-both cap alphabetic;
			padding: 5px 6px;
		}
	}

	.footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		border-top: 1px solid var(--color-border);
		background: var(--color-bg-muted);
		&:global(:has(> .button)) {
			padding-left: var(--space-2);
		}
	}

	.deep-icon {
		width: 14px;
		height: 14px;
	}

	.footer-status {
		font-size: var(--text-sm);
		color: var(--color-text-muted);
	}

	.hint {
		display: none;
		font-size: 0.7rem;
		color: var(--color-text-muted);
		font-family: var(--font-mono);
		gap: var(--space-1);
	}

	@media (min-width: 640px) {
		.hint {
			display: inline-flex;
			align-items: center;
			gap: var(--space-2);
		}
	}

	kbd {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 18px;
		height: 18px;
		padding: 0 4px;
		border-radius: 4px;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		font-family: var(--font-mono);
		font-size: 0.65rem;
		color: var(--color-text-muted);
	}

	@keyframes fade-in {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}

	@keyframes scale-in {
		from {
			opacity: 0;
			transform: translateY(-12px) scale(0.98);
		}
		to {
			opacity: 1;
			transform: translateY(0) scale(1);
		}
	}
</style>
