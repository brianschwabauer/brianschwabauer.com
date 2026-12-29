<script lang="ts">
	import { page } from '$app/state';
	import { goto, onNavigate } from '$app/navigation';
	import { fly, scale, slide } from 'svelte/transition';
	import { flip } from 'svelte/animate';
	import { backIn, quintOut } from 'svelte/easing';
	import PostCard from '#lib/components/blog/PostCard.svelte';
	import FeaturedPostCard from '#lib/components/blog/FeaturedPostCard.svelte';
	import PostFilters from '#lib/components/blog/PostFilters.svelte';
	import { Select } from '@delightstack/components/form';
	import { ripple } from '@delightstack/utilities';
	import type { BlogPostMeta } from '#lib/server/blog.ts';
	import { bgStyle, thumbnailURL } from '#lib/client/images.ts';
	import { formatPostDate, isoPostDate, postYear } from '#lib/utils/date.ts';
	import Seo from '#lib/components/Seo.svelte';
	import { SITE_URL, AUTHOR_NAME } from '#lib/seo.ts';

	// The tag filter lives in the query string (`?tag=…`), which is view state
	// over the same collection — Seo canonicalizes every filtered view to
	// /blog so they don't compete as duplicates.
	const blogJsonLd = {
		'@context': 'https://schema.org',
		'@type': 'Blog',
		'@id': `${SITE_URL}/blog#blog`,
		url: `${SITE_URL}/blog`,
		name: 'Brian Schwabauer — Blog',
		description:
			'Thoughts on software engineering, creativity, and the journey of building things.',
		author: { '@type': 'Person', '@id': `${SITE_URL}/#person`, name: AUTHOR_NAME },
		inLanguage: 'en-US',
	};

	let { data } = $props();

	/**
	 * `mounted` gates the card entrance/exit transitions. It starts false so
	 * the initial SSR-hydrated list paints with no motion (anything else
	 * would jolt the already-rendered cards on hydration), then flips true
	 * in the post-mount effect. Because this page stays mounted across tag
	 * filter changes — only the keyed each block reconciles — `mounted`
	 * remains true for the rest of the session, so every subsequent filter
	 * switch animates the entering/leaving cards.
	 */
	let mounted = $state(false);
	$effect(() => {
		mounted = true;
	});

	/**
	 * Transitions are scoped to filter changes only. /blog ↔ /blog/[slug]
	 * navigation is already animated by the page-level view transition in
	 * +layout.svelte; letting Svelte's in/out also fire there made the
	 * outgoing card linger in the DOM at view-transition-snapshot time,
	 * which polluted the destination snapshot and broke the morph.
	 *
	 * A filter change is `/blog → /blog?tag=…` (same pathname, just a query
	 * change), so the destination pathname cleanly separates the two cases.
	 *
	 * This has to be latched in `onNavigate` rather than read off
	 * `navigating`: the card transitions are `|global`, so they also fire
	 * when the whole page unmounts — and by that point SvelteKit has already
	 * cleared `navigating`, so the check read `false` exactly when it needed
	 * to read `true`. `popOut` then ran for real on every card, pinning them
	 * absolutely, and because global outros hold their block alive Svelte
	 * never removed the listing at all: it stayed stranded in <main> under
	 * the post page, animations still running, duplicating the post's
	 * `view-transition-name` and aborting the morph. `onNavigate` fires at
	 * navigation start, well before teardown, so the flag is reliably set.
	 * It is registered per-component, so it unregisters with the page.
	 */
	let isCrossPageNav = $state(false);
	onNavigate((nav) => {
		if (nav.shallow) return;
		if (nav.to?.url.pathname !== '/blog') isCrossPageNav = true;
	});

	/**
	 * Undo everything `popOut` writes directly onto the element. Those are
	 * plain inline styles, not transition css, so Svelte never cleans them
	 * up — and when a card's outro is interrupted by the card coming back
	 * (switch to a tag, switch away again) the node is reused with the
	 * pinning styles still on it. `pointer-events: none` in particular is
	 * permanent: the card silently stops accepting clicks for the rest of
	 * the session. The intro is the exact counterpart of the outro, so
	 * that's where the reset belongs.
	 */
	function unpin(el: HTMLElement) {
		el.style.pointerEvents = '';
		el.style.position = '';
		el.style.top = '';
		el.style.left = '';
		el.style.width = '';
		el.style.height = '';
	}

	/**
	 * Stagger + slide-up entrance for cards added to a filtered list.
	 * No-ops on initial mount (`enabled` is false until `mounted` flips)
	 * and during cross-page navigation (the view transition handles it).
	 * Returning `{ duration: 0, css: () => '' }` means Svelte writes no
	 * inline style at all on the disabled path — important so the
	 * already-painted card doesn't jolt to a "from" state.
	 */
	function flyIn(
		node: Element,
		params: { enabled: boolean; crossPage: boolean; index: number },
	) {
		unpin(node as HTMLElement);
		if (!params.enabled || params.crossPage) return { duration: 0, css: () => '' };
		return fly(node as HTMLElement, {
			y: 20,
			duration: 300,
			delay: params.index * 35,
			easing: quintOut,
		});
	}

	/**
	 * "Pops" out cards leaving the filtered list. Built on Svelte's `scale`
	 * transition with `backIn` easing: backIn dips below 0 around t≈0.42,
	 * which makes Svelte's `scale(1 - sd*u)` formula briefly exceed 1
	 * (~1.09 peak) before settling to 0 — i.e. the card swells slightly,
	 * then shrinks to nothing.
	 *
	 * `pin: true` lifts the card out of grid flow at its old geometry so
	 * the grid reflows to the new list immediately — otherwise the page
	 * briefly grows by several rows and snaps back as the animation
	 * completes (a very visible footer jump going from "All Posts" to a
	 * small filter). Used for the regular posts grid.
	 *
	 * `pin: false` leaves the card in flow. Used for the featured section
	 * which is animated by `transition:slide` on the section itself —
	 * pinning would empty the section's in-flow content and break slide's
	 * height measurement, so we let the card scale away in place inside
	 * the section's closing clip.
	 *
	 * Skipped entirely during cross-page navigation: the view transition
	 * is already animating the visual, and lingering cards here would
	 * pollute the destination page's view-transition snapshot.
	 */
	function popOut(
		node: Element,
		params: { enabled: boolean; crossPage: boolean; pin?: boolean },
	) {
		if (!params.enabled || params.crossPage) return { duration: 0, css: () => '' };
		const el = node as HTMLElement;
		el.style.pointerEvents = 'none';
		if (params.pin) {
			const parent = el.parentElement;
			if (parent) {
				const r = el.getBoundingClientRect();
				const pr = parent.getBoundingClientRect();
				el.style.position = 'absolute';
				el.style.top = `${r.top - pr.top}px`;
				el.style.left = `${r.left - pr.left}px`;
				el.style.width = `${r.width}px`;
				el.style.height = `${r.height}px`;
			}
		}
		return scale(el, {
			duration: 150,
			easing: backIn,
			start: 0.7,
			opacity: 0,
		});
	}

	/**
	 * The URL's `?tag=` is the source of truth for the active filter — that
	 * way refresh, bookmark, and back/forward all just work. We canonicalize
	 * the URL value's casing against whatever a post actually uses so the
	 * chip label matches post-side spelling (e.g. `?tag=vfx` → "Vfx" chip).
	 * If no post uses the tag at all (e.g. bookmarked URL pointing to a
	 * deleted tag), we keep the raw URL value as the label so the active
	 * chip is still visible — clicking "All Posts" clears it.
	 *
	 * We track it in state rather than deriving straight off `page.url`,
	 * because `page.url` flips to the *destination* URL one flush before this
	 * component is torn down. A plain derived would therefore see a URL with
	 * no `?tag` and collapse the filter back to "all posts" mid-teardown —
	 * re-inserting every filtered-out card and churning the keyed each block
	 * at the exact moment the view transition is snapshotting the page. That
	 * left the whole listing stranded in the DOM under the post page, with
	 * duplicate `view-transition-name`s (one on the orphaned card, one on the
	 * post's own title) — and a duplicate name makes Chrome abort the
	 * transition outright, which is what turned the card→post morph into a
	 * snap. It only ever showed up after *switching* filters: with no tag set
	 * the value is null before and after, so nothing churned.
	 *
	 * The pathname guard freezes the list the moment we head elsewhere, so
	 * the page unmounts perfectly still. `$effect.pre` (not `$effect`) runs
	 * before the DOM update, so an actual filter change still applies in the
	 * same frame with no flash of unfiltered posts. The initializer covers
	 * SSR and hydration, where effects don't run at all.
	 */
	let activeTagParam = $state<string | null>(page.url.searchParams.get('tag') || null);
	$effect.pre(() => {
		if (page.url.pathname !== '/blog') return;
		activeTagParam = page.url.searchParams.get('tag') || null;
	});
	const activeTag = $derived.by(() => {
		if (!activeTagParam) return null;
		const key = activeTagParam.toLowerCase();
		for (const p of data.posts) {
			for (const t of p.tags ?? []) {
				if (t.toLowerCase() === key) return t;
			}
		}
		return activeTagParam;
	});

	function setActiveTag(tag: string | null) {
		const url = new URL(page.url.href);
		if (tag) url.searchParams.set('tag', tag);
		else url.searchParams.delete('tag');
		goto(url, { reset: false });
	}

	/**
	 * The year filter is deliberately low-key: it only exists once `?year` is in
	 * the URL at all, which in practice means you arrived by clicking a post's
	 * date pill. `?year=` (present but empty) means "any year" — the param stays
	 * so the picker stays, letting you keep browsing by year without the chip
	 * row growing a permanent control nobody asked for.
	 *
	 * Both pieces of state are mirrored off `page.url` the same guarded way as
	 * `activeTagParam` above — see that comment for why a plain `$derived` on
	 * `page.url` churns the keyed each block during teardown and kills the
	 * card→post view transition.
	 */
	let yearFilterShown = $state(page.url.searchParams.has('year'));
	let activeYear = $state<string>(page.url.searchParams.get('year') || '');
	$effect.pre(() => {
		if (page.url.pathname !== '/blog') return;
		yearFilterShown = page.url.searchParams.has('year');
		activeYear = page.url.searchParams.get('year') || '';
	});

	/**
	 * Sentinel for the "any year" option. It can't just be `''`: Select treats an
	 * empty value as *unset* and falls back to showing the "Year" placeholder,
	 * so a fresh load of `?year=` would render a picker that looks like nothing
	 * has been chosen. A truthy sentinel keeps "Any year" visible as the
	 * selected value; only the URL uses the empty string.
	 */
	const ANY_YEAR = 'any';

	function setActiveYear(year: string) {
		const url = new URL(page.url.href);
		// Always `set`, never `delete`: an empty `?year=` is "any year" and must
		// keep the picker on screen.
		url.searchParams.set('year', year === ANY_YEAR ? '' : year);
		goto(url, { reset: false });
	}

	const tagFilteredPosts = $derived(
		activeTag
			? data.posts.filter((p) =>
					p.tags?.some((t) => t.toLowerCase() === activeTag!.toLowerCase()),
				)
			: data.posts,
	);

	const filteredPosts = $derived(
		activeYear
			? tagFilteredPosts.filter(
					(p) => postYear(p.publishedAt ?? p.createdAt) === activeYear,
				)
			: tagFilteredPosts,
	);

	/**
	 * Years offered in the picker, newest first, counted against the *tag*-filtered
	 * set so every option is guaranteed to return posts — picking a year can never
	 * land you on an empty list. The active year is force-included even at zero
	 * posts, so a deep link like `?tag=vfx&year=2019` still shows what it's
	 * filtering by instead of silently reading as "any year".
	 */
	const yearOptions = $derived.by(() => {
		const counts = new Map<string, number>();
		for (const p of tagFilteredPosts) {
			const y = postYear(p.publishedAt ?? p.createdAt);
			if (y) counts.set(y, (counts.get(y) ?? 0) + 1);
		}
		if (activeYear && !counts.has(activeYear)) counts.set(activeYear, 0);
		return [
			{ value: ANY_YEAR, label: 'Any year' },
			...[...counts.entries()]
				.sort((a, b) => b[0].localeCompare(a[0]))
				.map(([y, count]) => ({ value: y, label: `${y} (${count})` })),
		];
	});

	const pinnedPosts = $derived(
		[...filteredPosts]
			.filter((p) => p.pinned)
			.sort((a, b) => (b.publishedAt ?? b.createdAt) - (a.publishedAt ?? a.createdAt)),
	);

	/**
	 * The 2015-16 freelance-era posts leave the card grid for the archive below
	 * it. The split goes by date, after the tag and year filters, so both groups
	 * narrow together. A pinned post stays in the featured section only.
	 */
	const ARCHIVE_BEFORE_YEAR = 2020;
	function isArchived(post: BlogPostMeta) {
		return Number(postYear(post.publishedAt ?? post.createdAt)) < ARCHIVE_BEFORE_YEAR;
	}

	const regularPosts = $derived(filteredPosts.filter((p) => !p.pinned && !isArchived(p)));

	const archivePosts = $derived(
		filteredPosts
			.filter((p) => !p.pinned && isArchived(p))
			.sort((a, b) => (b.publishedAt ?? b.createdAt) - (a.publishedAt ?? a.createdAt)),
	);

	/** The archive posts under their year, newest year first. */
	const archiveGroups = $derived.by(() => {
		const groups = new Map<string, BlogPostMeta[]>();
		for (const post of archivePosts) {
			const year = postYear(post.publishedAt ?? post.createdAt);
			groups.set(year, [...(groups.get(year) ?? []), post]);
		}
		return [...groups].map(([year, posts]) => ({ year, posts }));
	});

	/** Just the month: the year is the heading above it. */
	function postMonth(post: BlogPostMeta) {
		return new Date(post.publishedAt ?? post.createdAt).toLocaleDateString('en-US', {
			month: 'long',
		});
	}

	/**
	 * Surface the top filter chips by usage: tags must be used on at least
	 * 2 posts to clear the noise floor, then we keep the top 5 by count. Ties
	 * break alphabetically so the order is stable as you write new posts. Tags
	 * themselves still live on each post — this only trims the filter row.
	 */
	const POPULAR_TAG_LIMIT = 5;
	const POPULAR_TAG_MIN_POSTS = 2;
	const popularTags = $derived.by(() => {
		const counts = new Map<string, { display: string; count: number }>();
		for (const p of data.posts) {
			for (const t of p.tags ?? []) {
				const key = t.toLowerCase();
				const entry = counts.get(key);
				if (entry) entry.count += 1;
				else counts.set(key, { display: t, count: 1 });
			}
		}
		return [...counts.values()]
			.filter((t) => t.count >= POPULAR_TAG_MIN_POSTS)
			.sort((a, b) => b.count - a.count || a.display.localeCompare(b.display))
			.slice(0, POPULAR_TAG_LIMIT)
			.map((t) => t.display);
	});

	/**
	 * The chip row is the popular tags plus, if needed, the currently-active
	 * tag so a deep-linked filter is always visible as a selected chip.
	 * Appended at the end so the popularity ordering of the top 5 stays put.
	 */
	const displayTags = $derived.by(() => {
		if (!activeTag) return popularTags;
		const key = activeTag.toLowerCase();
		if (popularTags.some((t) => t.toLowerCase() === key)) return popularTags;
		return [...popularTags, activeTag];
	});
</script>

<svelte:head>
	<!-- Blog body text is Merriweather (delightstack's serif body). app.html only
	     preloads the above-the-fold faces of the home page, so blog routes preload
	     their own body face here; italic loads on demand. -->
	<link
		rel="preload"
		href="/fonts/merriweather-latin.woff2"
		as="font"
		type="font/woff2"
		crossorigin="anonymous" />
</svelte:head>

<Seo
	title="Blog - Brian Schwabauer"
	description="Thoughts on software engineering, creativity, and the journey of building things."
	canonical="/blog"
	json_ld={blogJsonLd} />

<div class="blog-page">
	<div class="blog-header">
		<h1 class="blog-title">
			<span class="blog-title-line">Blog.</span>
		</h1>
	</div>

	{#if displayTags.length > 0 || yearFilterShown}
		<div class="blog-filters">
			{#if displayTags.length > 0}
				<PostFilters tags={displayTags} {activeTag} onChange={setActiveTag} />
			{/if}
			{#if yearFilterShown}
				<!-- slide so the row grows into place when you arrive from a post's
				     date pill, rather than the chips jumping up a line. -->
				<div class="year-filter" transition:slide={{ duration: 200, easing: quintOut }}>
					<Select
						label="Year"
						size="0"
						value={activeYear || ANY_YEAR}
						options={yearOptions}
						onchange={({ value }) => setActiveYear(String(value ?? ANY_YEAR))} />
				</div>
			{/if}
		</div>
	{/if}

	{#if pinnedPosts.length > 0}
		<!-- transition:slide collapses the section's height/padding/margin
		     when pinnedPosts empties out (or expands it when posts come
		     back), so the .posts-grid below glides up smoothly instead of
		     snapping. Cards inside use pin:false so they stay in-flow for
		     slide's height measurement and scale away inside the closing
		     clip. Matching duration to popOut keeps the visuals in sync. -->
		<section
			class="featured-section"
			aria-label="Featured posts"
			transition:slide={{ duration: 200, easing: quintOut }}>
			<div class="featured-grid" class:single={pinnedPosts.length === 1}>
				{#each pinnedPosts as post, i (post.slug)}
					<div
						class="card-anim"
						animate:flip={{ duration: 250, easing: quintOut }}
						in:flyIn|global={{
							enabled: mounted,
							crossPage: isCrossPageNav,
							index: i,
						}}
						out:popOut|global={{
							enabled: mounted,
							crossPage: isCrossPageNav,
							pin: false,
						}}>
						<FeaturedPostCard {post} />
					</div>
				{/each}
			</div>
		</section>
	{/if}

	{#if regularPosts.length > 0}
		<div class="posts-grid">
			{#each regularPosts as post, i (post.slug)}
				<div
					class="card-anim"
					animate:flip={{ duration: 250, easing: quintOut }}
					in:flyIn|global={{
						enabled: mounted,
						crossPage: isCrossPageNav,
						index: i,
					}}
					out:popOut|global={{
						enabled: mounted,
						crossPage: isCrossPageNav,
						pin: true,
					}}>
					<PostCard {post} eager={i < 3} priority={i === 0 && pinnedPosts.length === 0} />
				</div>
			{/each}
		</div>
	{/if}

	{#if archivePosts.length > 0}
		<section class="archive" aria-label="Archive">
			{#each archiveGroups as group (group.year)}
				<div class="year">
					<h2>{group.year}</h2>
					<ul>
						{#each group.posts as post, i (post.slug)}
							<li
								animate:flip={{ duration: 250, easing: quintOut }}
								in:flyIn|global={{
									enabled: mounted,
									crossPage: isCrossPageNav,
									index: i,
								}}
								out:popOut|global={{
									enabled: mounted,
									crossPage: isCrossPageNav,
									pin: true,
								}}>
								<!-- Same slug-scoped view-transition names as PostCard, so the
								     cover and title morph into the post page from here too. -->
								<a href="/blog/{post.slug}" {@attach ripple({ zIndex: 1 })}>
									{#if post.featuredImage}
										<div
											class="cover"
											style={bgStyle(post.featuredImage)}
											style:view-transition-name="post-image-{post.slug}"
											style:view-transition-class="blog-cover">
											<img
												src={thumbnailURL(post.featuredImage)}
												alt={post.featuredImage.alt_text ?? ''}
												loading="lazy"
												style:object-position="{post.coverFocalX ?? 50}% {post.coverFocalY ??
													50}%" />
										</div>
									{/if}
									<h3 style:view-transition-name="post-title-{post.slug}">
										{post.title}
									</h3>
									<time datetime={isoPostDate(post.publishedAt)}>
										{postMonth(post)}
									</time>
								</a>
							</li>
						{/each}
					</ul>
				</div>
			{/each}
		</section>
	{/if}

	{#if pinnedPosts.length === 0 && regularPosts.length === 0 && archivePosts.length === 0}
		<div class="empty-state">
			<p>No posts yet. Check back soon!</p>
		</div>
	{/if}
</div>

<style>
	.blog-page {
		max-width: 1280px;
		margin: 0 auto;
		padding: var(--space-8) var(--space-3) var(--space-10);
	}

	@media (min-width: 768px) {
		.blog-page {
			padding: var(--space-8) var(--space-7) var(--space-10);
		}
	}

	.blog-header {
		text-align: center;
		margin-bottom: var(--space-8);
	}

	/* Sizing/weight/letter-spacing mirror /contact's .title so the two pages
	   line up visually when you flip between them. line-height 1.15 +
	   padding-bottom on the inner span keep the descender-less "Blog." from
	   collapsing its line box too tightly and let the gradient paint all the
	   way through any future glyph. */
	.blog-title {
		font-size: clamp(2.4rem, 7vw, 4rem);
		font-weight: 900;
		line-height: 1.15;
		letter-spacing: -0.03em;
		margin: 0 0 var(--space-3);
	}

	/* Gradient is identical to /contact's .title-line — the gradient lives on
	   an inline-block span (not the <h1>) because background-clip:text only
	   paints inside the element's content box; the span hugs the text so the
	   stops land at the same offsets they do on the contact page. */
	.blog-title-line {
		display: inline-block;
		padding-bottom: 0.1em;
		background: linear-gradient(95deg, var(--color-text) 0%, var(--color-action) 90%);
		-webkit-background-clip: text;
		background-clip: text;
		color: transparent;
		/* Same entrance as /contact's .title-line: rise + un-tilt + un-blur in
		   one motion. There's no cycling here, so it only plays once on load. */
		animation: blog-title-in 520ms cubic-bezier(0.16, 1, 0.3, 1);
	}
	@keyframes blog-title-in {
		from {
			opacity: 0;
			transform: translateY(0.4em) rotate(-1.2deg);
			filter: blur(6px);
		}
		to {
			opacity: 1;
			transform: none;
			filter: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.blog-title-line {
			animation: none;
		}
	}

	.blog-filters {
		display: flex;
		flex-direction: row;
		align-items: center;
		justify-content: center;
		gap: var(--space-3);
		margin-bottom: var(--space-8);
		@media (max-width: 768px) {
			flex-direction: column-reverse;
			.year-filter {
				width: 100%;
			}
		}
	}

	.featured-section {
		margin-bottom: var(--space-8);
	}

	.featured-grid {
		display: grid;
		gap: var(--space-5);
		/* Anchor outgoing cards (position:absolute during their fade-out) so
		   they freeze at their previous grid spot — see FeaturedPostCard.svelte's
		   fadeOut. */
		position: relative;
	}

	@media (min-width: 1024px) {
		.featured-grid {
			grid-template-columns: repeat(2, 1fr);
			gap: var(--space-7);
		}

		.featured-grid.single {
			grid-template-columns: 1fr;
		}
	}

	/* When only one post is featured, the card stretches to the full grid
	   width and the default 2.35:1 cover ratio turns into a wall of image
	   that dwarfs the title/excerpt. Squash it to ~3:1 so the cover stays
	   a banner instead of a hero. Scoped via :global so the FeaturedPostCard
	   component keeps its taller default in the two-up layout. */
	.featured-grid.single :global(.featured-image) {
		aspect-ratio: 3 / 1;
	}

	.posts-grid {
		display: grid;
		gap: var(--space-5);
		/* See .featured-grid — anchors absolutely-positioned exiting cards. */
		position: relative;
	}

	@media (min-width: 768px) {
		.posts-grid {
			grid-template-columns: repeat(2, 1fr);
			gap: var(--space-7);
		}
	}

	@media (min-width: 1024px) {
		.posts-grid {
			grid-template-columns: repeat(3, 1fr);
		}
	}

	.empty-state {
		text-align: center;
		padding: var(--space-9);
		color: var(--color-text-muted);
	}

	/* Wraps each card so animate:flip + in:fly + out:fade can ride on a
	   real element that's a direct child of the keyed each. Flex column
	   with the card flex:1 makes the inner article fill the grid cell's
	   stretched height (which the wrapper picks up by being the grid item). */
	.card-anim {
		display: flex;
		flex-direction: column;
	}
	.card-anim > :global(.post-card),
	.card-anim > :global(.featured-card) {
		flex: 1;
	}

	.posts-grid + .archive {
		margin-top: var(--space-10);
	}

	.archive {
		.year + .year {
			margin-top: var(--space-8);
		}
		h2 {
			margin: 0 0 var(--space-5);
			font-size: clamp(2.5rem, 5vw, 3.5rem);
			font-weight: 900;
			letter-spacing: -0.02em;
			line-height: 1;
			font-variant-numeric: tabular-nums;
		}
		ul {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: var(--space-5) var(--space-3);
			margin: 0;
			padding: 0;
			list-style: none;
			/* See .featured-grid — anchors absolutely-positioned exiting posts. */
			position: relative;
			@media (min-width: 768px) {
				grid-template-columns: repeat(4, minmax(0, 1fr));
				gap: var(--space-6) var(--space-4);
			}
			@media (min-width: 1024px) {
				grid-template-columns: repeat(6, minmax(0, 1fr));
			}
		}
		a {
			position: relative;
			display: block;
			color: inherit;
			text-decoration: none;
			transition: scale 200ms ease;
			&:hover {
				/* Colors and shadow left out, so they snap in and fade out. */
				.cover {
					transition: translate 200ms ease;
					translate: 0 -3px;
					box-shadow: var(--shadow-lg);
				}
				h3 {
					transition: none;
					color: var(--color-action);
				}
			}
			&:active {
				scale: 0.97;
			}
			&:focus-visible {
				outline: 2px solid var(--focus-ring-color);
				outline-offset: 4px;
			}
			@media (prefers-reduced-motion: reduce) {
				&:active {
					scale: none;
				}
				&:hover .cover {
					translate: none;
				}
			}
		}
		.cover {
			--radius: var(--radius-lg);
			position: relative;
			overflow: hidden;
			aspect-ratio: 16 / 10;
			margin-bottom: var(--space-3);
			border-radius: var(--radius);
			transition:
				box-shadow var(--duration-slow),
				translate 200ms ease;
			@supports (corner-shape: squircle) {
				corner-shape: squircle;
				border-radius: calc(var(--radius) * 2);
			}
			img {
				display: block;
				width: 100%;
				height: 100%;
				object-fit: cover;
			}
			/* A few covers are the page's own color: an edge keeps them a picture. */
			&::after {
				content: '';
				position: absolute;
				inset: 0;
				border: 1px solid oklch(from var(--color-text) l c h / 0.12);
				border-radius: inherit;
				corner-shape: inherit;
			}
		}
		h3 {
			margin: 0 0 2px;
			font-size: 0.9375rem;
			font-weight: 600;
			line-height: 1.35;
			color: var(--color-text);
			text-wrap: pretty;
			transition: color var(--duration-slow);
		}
		time {
			font-size: var(--text-sm);
			color: var(--color-text-muted);
		}
	}
</style>
