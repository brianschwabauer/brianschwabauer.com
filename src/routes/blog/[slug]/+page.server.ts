import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getPost, listAllPublished, type BlogPostMeta } from '#lib/server/blog.ts';
import { renderDoc } from '#lib/server/renderDoc.ts';
import { env } from 'cloudflare:workers';

const KEEP_READING_COUNT = 2;

/**
 * The posts to suggest after this one: most tags in common first, ties broken
 * by the closest publish date. Works off the index metadata only — no full
 * post is loaded for a suggestion.
 */
function keepReading(
	current: {
		slug: string;
		tags: string[];
		publishedAt: number | null;
		createdAt: number;
	},
	posts: BlogPostMeta[],
): BlogPostMeta[] {
	const tags = new Set(current.tags.map((t) => t.toLowerCase()));
	const date = current.publishedAt ?? current.createdAt;
	return posts
		.filter((p) => p.slug !== current.slug)
		.map((post) => ({
			post,
			shared: post.tags.filter((t) => tags.has(t.toLowerCase())).length,
			distance: Math.abs((post.publishedAt ?? post.createdAt) - date),
		}))
		.sort((a, b) => b.shared - a.shared || a.distance - b.distance)
		.slice(0, KEEP_READING_COUNT)
		.map(({ post }) => post);
}

export const load: PageServerLoad = async ({ params, locals }) => {
	if (!env.KV) return { post: null, contentHtml: '', isDraftPreview: false, related: [] };
	const [post, published] = await Promise.all([
		getPost(env.KV, params.slug),
		listAllPublished(env.KV),
	]);
	const isAdmin =
		(locals.session?.user as { role?: string } | undefined)?.role === 'admin';
	// Admins can preview drafts on the public page (the Edit Post button is
	// always reachable that way). For everyone else, a missing or unpublished
	// post is a 404 — that lets the smart-redirect hook in hooks.server.ts try
	// to map it to a legacy URL or fuzzy-match it to another post before the
	// 404 page renders.
	if (!post || (post.status !== 'published' && !isAdmin)) {
		throw error(404, 'Post Not Found');
	}
	// Pre-render the TipTap JSON to HTML on the server so the client just
	// {@html}s it. Cheap enough to run on every request (sub-ms for typical posts).
	const contentHtml = renderDoc(post.content);
	return {
		post,
		contentHtml,
		isDraftPreview: post.status !== 'published',
		related: keepReading(post, published),
	};
};
