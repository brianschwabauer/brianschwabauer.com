<script lang="ts">
	import type { BlogPostMeta } from '#lib/server/blog.ts';
	import { bgStyle, thumbnailURL } from '#lib/client/images.ts';
	import { formatPostDate, isoPostDate } from '#lib/utils/date.ts';
	import { ripple } from '@delightstack/utilities';

	interface Props {
		post: BlogPostMeta;
		/** Above-the-fold card: load its image eagerly (and at high priority
		 *  when it is likely the LCP element) instead of loading="lazy" —
		 *  a lazy first card adds ~1.5s of LCP load delay because the
		 *  preload scanner skips lazy images entirely. */
		eager?: boolean;
		priority?: boolean;
		/** Stamp the slug-scoped view-transition names that morph this card
		 *  into the post page's cover and title. Off for cards that sit on a
		 *  post page, which would otherwise morph into the /blog list's cards
		 *  (or out of them) alongside the post you actually clicked. */
		morph?: boolean;
		/** Just the cover, date and title: no summary, no tags. For a short
		 *  list of suggestions rather than the blog itself. */
		compact?: boolean;
	}

	let { post, eager = false, priority = false, morph = true, compact = false }: Props = $props();

	const summary = $derived(post.summary ?? post.aiSummary ?? '');
</script>

<article class="post-card">
	<a href="/blog/{post.slug}" class="post-link" {@attach ripple({ zIndex: 1 })}>
		{#if post.featuredImage}
			<div
				class="post-image"
				style={bgStyle(post.featuredImage)}
				style:view-transition-name={morph ? `post-image-${post.slug}` : undefined}
				style:view-transition-class={morph ? 'blog-cover' : undefined}>
				<img
					src={thumbnailURL(post.featuredImage)}
					alt={post.featuredImage.alt_text ?? ''}
					loading={eager ? 'eager' : 'lazy'}
					fetchpriority={priority ? 'high' : undefined} />
			</div>
		{/if}
		<div class="post-body">
			<div class="post-meta">
				<time class="post-date" datetime={isoPostDate(post.publishedAt)}>
					{formatPostDate(post.publishedAt)}
				</time>
			</div>

			<h2
				class="post-title"
				style:view-transition-name={morph ? `post-title-${post.slug}` : undefined}>
				{post.title}
			</h2>

			{#if !compact && summary}
				<p class="post-excerpt">{summary}</p>
			{/if}

			{#if !compact && post.tags.length > 0}
				<ul class="post-tags" aria-label="Tags">
					{#each post.tags as tag}
						<li class="tag">{tag}</li>
					{/each}
				</ul>
			{/if}
		</div>
	</a>
</article>

<style>
	/* Registered so the press depth interpolates on its own transition
	   entry — the hover rule's 0s durations can't touch it, which is
	   what keeps the press smooth in both directions while hovered. */
	@property --press {
		syntax: '<number>';
		inherits: false;
		initial-value: 0;
	}

	.post-card {
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-xl);
		overflow: hidden;
		/* Hover lift and press depth live in one transform: --lift snaps
		   with the hover rule, --press animates independently. Same
		   press-down recipe as the tag chips and delightstack <Button> —
		   `perspective()` inside the transform so each card is its own
		   vanishing point. */
		transform: translateY(var(--lift, 0px)) perspective(100px)
			translate3d(
				0,
				calc(var(--press) * 1px),
				calc(var(--press) * clamp(-10px, 0.2em - 12px, -2px))
			);
		transition:
			border-color var(--duration-slow),
			transform var(--duration-slow),
			box-shadow var(--duration-slow),
			--press var(--duration-slow);
		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: calc(var(--radius-xl) * 2);
		}
	}

	.post-card:hover {
		/* Instant hover-in for everything except --press, which keeps its
		   duration so the :active depress animates even while hovered. */
		transition-duration: 0s, 0s, 0s, var(--duration-slow);
		border-color: var(--color-action);
		--lift: -4px;
		box-shadow: var(--shadow-lg);
	}

	/* :has(:active) lets us read the active state of the inner <a> from
	   the article so the hover lift composes with the press. */
	.post-card:has(:active) {
		--press: 1;
	}

	.post-link {
		/* Anchors the ripple overlay inside the card. .post-card already
		   has overflow:hidden + border-radius, so the ripple is clipped
		   to the rounded card silhouette. */
		position: relative;
		display: flex;
		flex-direction: column;
		text-decoration: none;
		color: inherit;
		height: 100%;
	}

	.post-image {
		width: 100%;
		aspect-ratio: 2.35 / 1;
		overflow: hidden;
		border-bottom: 1px solid var(--color-border);
	}

	.post-image img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.post-body {
		display: flex;
		flex-direction: column;
		padding: var(--space-5);
		flex: 1;
	}

	.post-meta {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin-bottom: var(--space-2);
		font-size: var(--text-sm);
	}

	.post-date {
		color: var(--color-text-muted);
	}

	.post-title {
		font-size: var(--text-xl);
		font-weight: 600;
		margin-bottom: var(--space-2);
		line-height: var(--leading-tight);
		color: var(--color-text);
	}

	.post-excerpt {
		color: var(--color-text-muted);
		line-height: var(--leading-relaxed);
		margin-bottom: var(--space-3);
		flex: 1;
	}

	.post-tags {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
		margin: auto 0 0;
		padding: 0;
		list-style: none;
	}

	/* Purely decorative here — the whole card is the link, so these stay
	   filled pills rather than the outlined, interactive tag treatment. */
	.tag {
		font-size: var(--text-xs);
		padding: var(--space-1) var(--space-2);
		background: var(--color-bg-muted);
		border-radius: var(--radius-full);
		color: var(--color-text-muted);
	}
</style>
