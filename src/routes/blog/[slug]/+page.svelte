<script lang="ts">
	import { mount, unmount, hydrate, tick, untrack } from 'svelte';
	import { Button } from '@delightstack/components/actions';
	import { Video, Gallery, type GalleryItem } from '@delightstack/components/media';
	import { page } from '$app/state';
	import { bgStyle } from '#lib/client/images.ts';
	import { formatPostDate, isoPostDate, postYear } from '#lib/utils/date.ts';
	import Seo from '#lib/components/Seo.svelte';
	import PostCard from '#lib/components/blog/PostCard.svelte';
	import { SITE_URL, AUTHOR_NAME, absoluteUrl } from '#lib/seo.ts';

	let { data } = $props();

	const MEDIA_BASE = 'https://cdn.brianschwabauer.com/media';

	// The post body is server-rendered HTML ({@html} below). renderDoc emits
	// `<figure class="blog-video">` placeholders for embedded HLS videos and
	// `<div class="blog-gallery">` placeholders for galleries; here we hydrate
	// both after mount. We also wire every image (body + cover) to open in a
	// shared headless Carousel lightbox. An effect on the rendered HTML rather
	// than onMount: going from one post to another (Keep reading) reuses this
	// component, so the wiring has to follow each new body.
	let contentEl = $state<HTMLElement | undefined>();
	let lightbox = $state<ReturnType<typeof Gallery>>();
	let lightboxItems = $state<GalleryItem[]>([]);

	/** Build a GalleryItem from a rendered <img> inside a <figure>. */
	function itemFromImg(img: HTMLImageElement, figure: HTMLElement | null): GalleryItem {
		const caption = figure?.querySelector('figcaption')?.textContent?.trim();
		return {
			type: 'image',
			src: img.getAttribute('srcset') || img.currentSrc || img.src,
			alt: img.alt || undefined,
			caption: caption || undefined,
			width: img.naturalWidth || Number(img.getAttribute('width')) || undefined,
			height: img.naturalHeight || Number(img.getAttribute('height')) || undefined,
			thumbhash: figure?.dataset.thumbhash || undefined,
		};
	}

	async function openLightbox(img: HTMLImageElement, figure: HTMLElement | null) {
		lightboxItems = [itemFromImg(img, figure)];
		await tick();
		lightbox?.open(0, img);
	}

	$effect(() => {
		void data.contentHtml;
		const root = contentEl;
		if (!root) return;
		return untrack(() => wireContent(root));
	});

	function wireContent(root: HTMLElement) {
		const players: Array<Record<string, unknown>> = [];
		const galleries: Array<Record<string, unknown>> = [];
		const cleanups: Array<() => void> = [];

		// 1. Hydrate HLS videos.
		for (const fig of root.querySelectorAll<HTMLElement>('figure.blog-video')) {
			const slug = fig.dataset.videoSlug;
			const target = fig.querySelector<HTMLElement>('.blog-video-mount');
			if (!slug || !target) continue;
			target.replaceChildren();
			players.push(
				mount(Video, {
					target,
					props: {
						src: `${MEDIA_BASE}/${slug}/master.m3u8`,
						poster: `${MEDIA_BASE}/${slug}/poster.jpg`,
						aspectRatio: '16/9',
					},
				}),
			);
		}

		// 2. Hydrate galleries. renderDoc SSR-renders the real delightstack Gallery,
		//    so we hydrate (not mount) the existing markup in place — no layout
		//    flash. The Gallery provides its own click→Carousel lightbox. Props
		//    must match the server render exactly for hydration to line up.
		for (const el of root.querySelectorAll<HTMLElement>('div.blog-gallery')) {
			let items: GalleryItem[] = [];
			try {
				items = JSON.parse(el.dataset.items || '[]') as GalleryItem[];
			} catch {
				items = [];
			}
			if (!items.length) continue;
			galleries.push(
				hydrate(Gallery, {
					target: el,
					props: {
						items,
						display: (el.dataset.display || 'masonry') as never,
						size: (el.dataset.size || '2') as never,
						spacing: (el.dataset.spacing || '1') as never,
						radius: (el.dataset.radius || '1') as never,
						fit: (el.dataset.fit || 'contain') as never,
						autoplay: el.dataset.display === 'slideshow',
						autoplay_video: true,
					},
				}),
			);
		}

		// 3. Make every standalone image (body + cover) open the lightbox.
		const figures = Array.from(root.querySelectorAll<HTMLElement>('figure.blog-img'));
		const coverImg = document.querySelector<HTMLImageElement>('figure.post-featured img');
		if (coverImg) {
			const coverFig = coverImg.closest<HTMLElement>('figure');
			figures.push(coverFig ?? coverImg.parentElement!);
		}
		for (const figure of figures) {
			const img = figure.querySelector<HTMLImageElement>('img');
			if (!img) continue;
			img.style.cursor = 'zoom-in';
			img.setAttribute('role', 'button');
			img.setAttribute('tabindex', '0');
			const onClick = (e: Event) => {
				e.preventDefault();
				void openLightbox(img, figure);
			};
			const onKey = (e: KeyboardEvent) => {
				if (e.key === 'Enter' || e.key === ' ') {
					e.preventDefault();
					void openLightbox(img, figure);
				}
			};
			img.addEventListener('click', onClick);
			img.addEventListener('keydown', onKey);
			cleanups.push(() => {
				img.removeEventListener('click', onClick);
				img.removeEventListener('keydown', onKey);
			});
		}

		return () => {
			for (const player of players) unmount(player);
			for (const g of galleries) unmount(g);
			for (const fn of cleanups) fn();
		};
	}

	const summary = $derived(data.post?.summary ?? data.post?.aiSummary ?? '');
	const teaser = $derived(data.post?.teaser ?? '');
	const tags = $derived(data.post?.tags ?? []);
	const postDate = $derived(formatPostDate(data.post?.publishedAt));
	const postYearValue = $derived(postYear(data.post?.publishedAt));
	const featured = $derived(data.post?.featuredImage ?? null);
	const focalX = $derived(data.post?.coverFocalX ?? 50);
	const focalY = $derived(data.post?.coverFocalY ?? 50);
	// Share card. NOT the raw cover: covers are stored as AVIF, which Facebook,
	// X and LinkedIn cannot decode, so linking one directly renders a blank
	// card. /cdn/og/blog/*.jpg is a generated card that composites the cover
	// under the title and date (see image-worker/src/lib/og.ts).
	const ogImage = $derived(data.post ? `/cdn/og/blog/${data.post.slug}.jpg` : null);
	const isAdmin = $derived(
		(page.data.session?.user as { role?: string } | undefined)?.role === 'admin',
	);

	const publishedTime = $derived(
		data.post?.publishedAt ? new Date(data.post.publishedAt).toISOString() : null,
	);
	const modifiedTime = $derived(
		data.post?.updatedAt ? new Date(data.post.updatedAt).toISOString() : null,
	);

	const postJsonLd = $derived.by(() => {
		if (!data.post) return undefined;
		return {
			'@context': 'https://schema.org',
			'@type': 'BlogPosting',
			'@id': `${SITE_URL}/blog/${data.post.slug}#post`,
			mainEntityOfPage: `${SITE_URL}/blog/${data.post.slug}`,
			url: `${SITE_URL}/blog/${data.post.slug}`,
			headline: data.post.title,
			...(summary ? { description: summary } : {}),
			// The real cover, not the share card: Google decodes AVIF fine and
			// wants the article's actual image here, whereas og:image has to be
			// the generated card for the sake of the social scrapers.
			...(featured ? { image: absoluteUrl(`/cdn/image/${featured.path}/default`) } : {}),
			...(publishedTime ? { datePublished: publishedTime } : {}),
			...(modifiedTime ? { dateModified: modifiedTime } : {}),
			...(tags.length ? { keywords: tags.join(', ') } : {}),
			author: { '@type': 'Person', '@id': `${SITE_URL}/#person`, name: AUTHOR_NAME },
			publisher: { '@id': `${SITE_URL}/#person` },
			isPartOf: { '@id': `${SITE_URL}/blog#blog` },
			inLanguage: 'en-US',
		};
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

{#if data.post}
	<Seo
		title="{data.post.title} - Brian Schwabauer"
		description={summary || `${data.post.title} — a post by ${AUTHOR_NAME}.`}
		image={ogImage}
		og_type="article"
		canonical="/blog/{data.post.slug}"
		published_time={publishedTime}
		modified_time={modifiedTime}
		{tags}
		json_ld={postJsonLd}
		noindex={data.isDraftPreview} />
{:else}
	<Seo
		title="Post Not Found - Brian Schwabauer"
		description="This post could not be found."
		noindex />
{/if}

<article class="post-page">
	{#if data.post}
		{#if isAdmin}
			<a
				class="edit-post-fab"
				href={`/admin/blog/${data.post.slug}`}
				title="Edit this post">
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					width="16"
					height="16">
					<path d="M12 20h9M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
				</svg>
				<span>Edit Post</span>
			</a>
		{/if}
		{#if data.isDraftPreview}
			<div class="draft-banner" role="status">
				Draft preview — only visible to admins until published
			</div>
		{/if}
		<header class="post-header">
			<!-- The date rides in the tag row as the first pill: same shape as a
			     topic tag, but it filters /blog by year instead. The month is still
			     shown for reading; only the year is carried into the filter. The
			     Markdown twin carries both in its front matter instead. -->
			<div class="post-tags" data-md="skip">
				{#if postDate}
					<a
						class="tag"
						href="/blog?year={postYearValue}"
						title="Filter posts from {postYearValue}">
						<time datetime={isoPostDate(data.post.publishedAt)}>{postDate}</time>
					</a>
				{/if}

				{#each tags as tag}
					<a
						class="tag"
						href="/blog?tag={encodeURIComponent(tag)}"
						title="Filter posts by {tag}">
						{tag}
					</a>
				{/each}
			</div>

			<h1 class="post-title" style:view-transition-name="post-title-{data.post.slug}">
				{data.post.title}
			</h1>

			{#if teaser}
				<p class="post-teaser">{teaser}</p>
			{/if}
		</header>

		{#if featured}
			<figure
				class="post-featured"
				style={bgStyle(featured)}
				style:view-transition-name="post-image-{data.post.slug}"
				style:view-transition-class="blog-cover">
				<img
					src={`/cdn/image/${featured.path}/default`}
					alt={featured.alt_text ?? ''}
					width={featured.width || undefined}
					height={featured.height || undefined}
					loading="eager"
					fetchpriority="high"
					decoding="async"
					style:object-position={`${focalX}% ${focalY}%`} />
			</figure>
		{/if}

		<div class="post-content prose" bind:this={contentEl}>
			{@html data.contentHtml}
		</div>

		{#if data.related.length > 0}
			<section class="keep-reading" aria-labelledby="keep-reading-title" data-md="skip">
				<h2 id="keep-reading-title">Keep reading</h2>
				<div class="keep-reading-grid" class:single={data.related.length === 1}>
					{#each data.related as post (post.slug)}
						<PostCard {post} morph={false} compact />
					{/each}
				</div>
			</section>
		{/if}

		<footer class="post-footer">
			<Button href="/blog" outline>
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					width="16"
					height="16">
					<line x1="19" y1="12" x2="5" y2="12" />
					<polyline points="12 19 5 12 12 5" />
				</svg>
				Back to Blog
			</Button>
		</footer>
	{:else}
		<div class="not-found">
			<h1>Post Not Found</h1>
			<p>The post you're looking for doesn't exist or has been removed.</p>
			<Button href="/blog">Back to Blog</Button>
		</div>
	{/if}
</article>

<!-- Shared headless lightbox: every standalone image opens here in a Carousel
     (swipe-to-dismiss, ✕ close, keyboard nav). Renders nothing until opened. -->
<Gallery bind:this={lightbox} items={lightboxItems} display="lightbox" autoplay_video />

<style>
	/* ── Page shell — Medium-style two-tier width ────────────────────────
	   The page itself is bounded by --prose-wide so wide images can
	   actually appear at their natural size. Text is bounded by --measure
	   (~80ch) via the shared .prose rules in app.css; only block-level
	   figures opt out and span up to --prose-wide.
	*/
	.post-page {
		position: relative;
		max-width: var(--prose-wide);
		margin: 0 auto;
		padding: var(--space-7) var(--space-3) var(--space-10);
	}

	.edit-post-fab {
		position: fixed;
		bottom: var(--space-3);
		right: var(--space-3);
		z-index: 30;
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-2);
		background: var(--color-surface);
		color: var(--color-text);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-full);
		font-size: var(--text-sm);
		font-weight: 500;
		box-shadow: var(--shadow-md);
		transition:
			color 120ms ease,
			border-color 120ms ease;
	}

	.edit-post-fab:hover {
		transition-duration: 0s;
		color: var(--color-action);
		border-color: var(--color-action);
	}

	.draft-banner {
		max-width: var(--measure);
		margin: 0 auto var(--space-5);
		padding: var(--space-2) var(--space-3);
		text-align: center;
		font-size: var(--text-sm);
		color: var(--color-warning);
		background: color-mix(in oklch, var(--color-warning) 14%, transparent);
		border: 1px solid var(--color-warning);
		border-radius: var(--radius-md);
	}

	@media (min-width: 768px) {
		.post-page {
			padding: var(--space-7) var(--space-7) var(--space-10);
		}
	}

	.post-header {
		max-width: var(--measure);
		margin: 0 auto var(--space-8);
	}

	.post-title {
		font-size: 2.5rem;
		font-weight: 700;
		line-height: 1.15;
		letter-spacing: -0.02em;
		color: var(--color-text);
		margin-bottom: var(--space-5);
	}

	@media (min-width: 768px) {
		.post-title {
			font-size: 3rem;
		}
	}

	.post-teaser {
		font-size: 1.25rem;
		color: var(--color-text-muted);
		line-height: 1.5;
		margin-bottom: var(--space-5);
		font-weight: 400;
	}

	.post-tags {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-bottom: var(--space-3);
		font-size: var(--text-sm);
	}

	/* Registered so the press depth interpolates on its own transition
	   entry — the hover rule's 0s durations can't touch it. Same recipe as
	   the /blog filter chips (see PostFilters.svelte). */
	@property --press {
		syntax: '<number>';
		inherits: false;
		initial-value: 0;
	}

	.tag {
		/* overflow so the pressed pill stays clipped to its own shape. */
		display: inline-block;
		overflow: hidden;
		font-size: var(--text-xs);
		font-weight: 500;
		text-box: trim-both cap alphabetic;
		padding: var(--space-2) var(--space-2);
		background: transparent;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-full);
		color: var(--color-text-muted);
		text-decoration: none;
		-webkit-tap-highlight-color: transparent;
		/* `perspective()` inside the transform so each tag is its own
		   vanishing point instead of tipping toward the row's center. */
		transform: perspective(100px)
			translate3d(
				0,
				calc(var(--press) * 1px),
				calc(var(--press) * clamp(-10px, 0.2em - 12px, -2px))
			);
		transition:
			color var(--duration-fast),
			background-color var(--duration-fast),
			border-color var(--duration-fast),
			--press 200ms ease;
	}
	.tag:hover {
		/* Instant hover-in for everything except --press, which keeps its
		   duration so the :active depress animates even while hovered. */
		transition-duration: 0s, 0s, 0s, 200ms;
		color: var(--color-text);
		background: var(--color-action-bg);
		border-color: var(--color-action);
	}
	.tag:focus {
		outline: none;
	}
	.tag:focus-visible {
		outline: 2px solid var(--color-action);
		outline-offset: 2px;
	}
	.tag:active {
		--press: 1;
	}

	@media (prefers-reduced-motion: reduce) {
		.tag {
			transition: none;
		}
		.tag:active {
			transform: none;
			--press: 0;
		}
	}

	.post-featured {
		margin: 0 auto var(--space-8);
		max-width: var(--measure);
		overflow: hidden;
		border-radius: var(--radius-lg);
		aspect-ratio: 2.35;
	}

	.post-featured img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	/* The .prose class (defined in app.css) handles the inner text-column
	   width and typography. We keep the wrapper full --prose-wide so any
	   wide/full-bleed figure inside can break out beyond --measure. */
	.post-content {
		margin: 0 auto var(--space-8);
	}

	.keep-reading {
		max-width: var(--measure);
		margin: 0 auto var(--space-7);
		padding-top: var(--space-7);
		border-top: 1px solid var(--color-border);
		h2 {
			font-size: var(--text-2xl);
			font-weight: 700;
			color: var(--color-text);
			margin: 0 0 var(--space-4);
		}
	}
	.keep-reading-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-5);
		&.single {
			grid-template-columns: minmax(0, 1fr);
			max-width: calc((100% - var(--space-5)) / 2);
		}
		@media (max-width: 640px) {
			grid-template-columns: minmax(0, 1fr);
			&.single {
				max-width: none;
			}
		}
	}

	.post-footer {
		max-width: var(--measure);
		margin: 0 auto;
		padding-top: var(--space-7);
		border-top: 1px solid var(--color-border);
	}
	.keep-reading + .post-footer {
		padding-top: 0;
		border-top: none;
	}

	.not-found {
		max-width: var(--measure);
		margin: 0 auto;
		text-align: center;
		padding: var(--space-10) 0;
	}

	.not-found h1 {
		font-size: var(--text-3xl);
		margin-bottom: var(--space-3);
	}

	.not-found p {
		color: var(--color-text-muted);
		margin-bottom: var(--space-7);
	}

	/* ── BlogImage rendering ──────────────────────────────────────────────
	   Three width modes set on the saved figure:
	     normal  — sits inside the text column (clamped to --measure)
	     wide    — breaks out up to --prose-wide (centered via 50% trick)
	     full    — full viewport bleed
	*/
	.post-content :global(figure.blog-img) {
		position: relative;
		margin: var(--space-8) auto;
		display: block;
	}

	.post-content :global(figure.blog-img[data-width-mode='normal']) {
		width: var(--blog-img-pct, 100%);
		max-width: var(--measure);
		margin-left: auto;
		margin-right: auto;
	}

	.post-content :global(figure.blog-img[data-width-mode='wide']) {
		width: var(--prose-wide);
		max-width: calc(100vw - 2rem);
		margin-left: 50%;
		transform: translateX(-50%);
	}

	.post-content :global(figure.blog-img[data-width-mode='full']) {
		width: 100vw;
		max-width: 100vw;
		margin-left: 50%;
		transform: translateX(-50%);
		border-radius: 0;
	}

	.post-content :global(figure.blog-img img) {
		display: block;
		width: 100%;
		height: auto;
		background: var(--blog-img-bg, var(--color-bg-muted));
		border-radius: var(--radius-md);
	}

	.post-content :global(figure.blog-img[data-width-mode='full'] img) {
		border-radius: 0;
	}

	/* Crop mode: the figure forces an aspect-ratio (always wider/shorter than
	   the image's natural ratio) and the img fills it via object-fit:cover
	   using the saved focal point. */
	.post-content :global(figure.blog-img.is-cropped) {
		aspect-ratio: var(--blog-img-crop-aspect);
		overflow: hidden;
		border-radius: var(--radius-md);
	}
	.post-content :global(figure.blog-img.is-cropped[data-width-mode='full']) {
		border-radius: 0;
	}
	.post-content :global(figure.blog-img.is-cropped img) {
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: var(--blog-img-focal-x, 50%) var(--blog-img-focal-y, 50%);
		border-radius: 0;
	}

	/* Caption overlay — only emitted when the figure has a caption. Sits over
	   the bottom of the image with a black gradient so light/dark images both
	   stay readable. The figure itself doesn't clip (so wide-mode breakouts
	   keep working); the figcaption uses the image's bounds via absolute
	   positioning at the figure root. */
	.post-content :global(figure.blog-img figcaption) {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		padding: var(--space-7) var(--space-3) var(--space-2);
		color: white;
		font-size: 0.9375rem;
		line-height: 1.4;
		text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
		background: linear-gradient(to top, rgba(0, 0, 0, 0.78), rgba(0, 0, 0, 0));
		border-bottom-left-radius: var(--radius-md);
		border-bottom-right-radius: var(--radius-md);
		pointer-events: none;
	}

	.post-content :global(figure.blog-img[data-width-mode='full'] figcaption) {
		border-radius: 0;
	}

	/* ── BlogGallery ──────────────────────────────────────────────────────
	   Width modes mirror BlogImage. Before hydration a `.blog-gallery-fallback`
	   grid stands in; on mount it's replaced by a delightstack Gallery (which
	   provides the click→Carousel lightbox). */
	.post-content :global(.blog-gallery) {
		margin: var(--space-8) auto;
		display: block;
		/* The delightstack Gallery's grid/masonry layouts use @container queries
		   and cqw units, so its wrapper must establish an inline-size container. */
		container-type: inline-size;
	}
	.post-content :global(.blog-gallery[data-width-mode='normal']) {
		max-width: var(--measure);
		margin-left: auto;
		margin-right: auto;
	}
	.post-content :global(.blog-gallery[data-width-mode='wide']) {
		width: var(--prose-wide);
		max-width: calc(100vw - 2rem);
		margin-left: 50%;
		transform: translateX(-50%);
	}
	.post-content :global(.blog-gallery[data-width-mode='full']) {
		width: 100vw;
		max-width: 100vw;
		margin-left: 50%;
		transform: translateX(-50%);
	}

	/* ── BlogVideo (HLS embed) ────────────────────────────────────────────
	   Three width modes mirror BlogImage. `.blog-video-mount` is the poster
	   placeholder shown until blog/[slug] hydrates a delightstack Video into it. */
	.post-content :global(figure.blog-video) {
		margin: var(--space-8) auto;
		display: block;
	}

	.post-content :global(figure.blog-video[data-width-mode='normal']) {
		width: var(--blog-video-pct, 100%);
		max-width: var(--measure);
		margin-left: auto;
		margin-right: auto;
	}

	.post-content :global(figure.blog-video[data-width-mode='wide']) {
		width: var(--prose-wide);
		max-width: calc(100vw - 2rem);
		margin-left: 50%;
		transform: translateX(-50%);
	}

	.post-content :global(figure.blog-video[data-width-mode='full']) {
		width: 100vw;
		max-width: 100vw;
		margin-left: 50%;
		transform: translateX(-50%);
	}

	.post-content :global(figure.blog-video .blog-video-mount) {
		position: relative;
		aspect-ratio: 16 / 9;
		background: #000;
		border-radius: var(--radius-lg);
		overflow: hidden;
	}

	.post-content :global(figure.blog-video[data-width-mode='full'] .blog-video-mount) {
		border-radius: 0;
	}

	.post-content :global(figure.blog-video .blog-video-poster) {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.post-content :global(figure.blog-video .blog-video-play) {
		position: absolute;
		top: 50%;
		left: 50%;
		width: 72px;
		height: 72px;
		transform: translate(-50%, -50%);
		border-radius: 50%;
		background: rgba(0, 0, 0, 0.5);
		border: 1.5px solid rgba(255, 255, 255, 0.9);
	}

	.post-content :global(figure.blog-video .blog-video-play::before) {
		content: '';
		position: absolute;
		top: 50%;
		left: 54%;
		transform: translate(-50%, -50%);
		border-style: solid;
		border-width: 12px 0 12px 20px;
		border-color: transparent transparent transparent #fff;
	}

	.post-content :global(figure.blog-video figcaption),
	.post-content :global(figure.blog-audio figcaption) {
		margin-top: var(--space-2);
		font-size: 0.9375rem;
		line-height: 1.4;
		color: var(--color-text-muted);
		text-align: center;
	}

	/* ── BlogAudio (native <audio>) ─────────────────────────────────────── */
	.post-content :global(figure.blog-audio) {
		max-width: var(--measure);
		margin: var(--space-8) auto;
		padding: var(--space-3);
		background: var(--color-bg-muted);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-lg);
	}

	.post-content :global(figure.blog-audio .blog-audio-title) {
		display: block;
		font-weight: 600;
		font-size: 0.9375rem;
		margin-bottom: var(--space-2);
		color: var(--color-text-muted);
	}

	.post-content :global(figure.blog-audio audio) {
		width: 100%;
		display: block;
	}
</style>
