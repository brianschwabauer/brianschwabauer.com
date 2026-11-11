import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	listLatest,
	listAllAdmin,
	savePost,
	getPost,
	slugify,
} from '#lib/server/blog.ts';
import { finishSaveInBackground } from '#lib/server/blogAi.ts';
import type { TipTapDoc } from '#lib/server/renderDoc.ts';
import type { ImageRecord } from '#lib/types/images.ts';
import { env } from 'cloudflare:workers';

function isAdmin(locals: App.Locals): boolean {
	return (locals.session?.user as { role?: string } | undefined)?.role === 'admin';
}

export const GET: RequestHandler = async ({ locals, url }) => {
	if (!env.KV) return Response.json({ posts: [] });

	const includeUnpublished = url.searchParams.get('all') === 'true';
	if (includeUnpublished && !isAdmin(locals)) throw error(403, 'Unauthorized');

	const posts = includeUnpublished
		? await listAllAdmin(env.KV)
		: await listLatest(env.KV);
	return Response.json({ posts });
};

interface CreateBody {
	title?: string;
	content?: TipTapDoc;
	contentText?: string;
	summary?: string | null;
	teaser?: string | null;
	tags?: unknown;
	status?: 'draft' | 'published' | 'archived';
	slug?: string;
	publishedAt?: number | null;
	featuredImage?: ImageRecord | null;
	coverFocalX?: number;
	coverFocalY?: number;
}

export const POST: RequestHandler = async ({ request, locals }) => {
	if (!isAdmin(locals)) throw error(403, 'Unauthorized');
	if (!env.KV) throw error(500, 'KV not available');

	const data = (await request.json()) as CreateBody;
	const {
		title,
		content,
		contentText,
		summary,
		teaser,
		tags,
		status,
		slug,
		publishedAt,
	} = data;

	if (!title || typeof title !== 'string') throw error(400, 'Title is required');
	if (!content || typeof content !== 'object')
		throw error(400, 'Content (JSON doc) is required');
	if (typeof contentText !== 'string') throw error(400, 'contentText is required');

	let explicitSlug: string | undefined;
	if (typeof slug === 'string' && slug.trim()) {
		explicitSlug = slugify(slug);
		if (!explicitSlug) throw error(400, 'Invalid slug');
		const conflict = await getPost(env.KV, explicitSlug);
		if (conflict) throw error(409, 'A post with this slug already exists');
	}

	try {
		const post = await savePost(env.KV, {
			slug: explicitSlug,
			title,
			content,
			contentText,
			summary: summary || null,
			teaser: teaser || null,
			tags: Array.isArray(tags)
				? tags.filter((t): t is string => typeof t === 'string')
				: [],
			status: status || 'draft',
			featuredImage: data.featuredImage ?? null,
			coverFocalX: data.coverFocalX,
			coverFocalY: data.coverFocalY,
			publishedAt:
				typeof publishedAt === 'number'
					? publishedAt
					: publishedAt === null
						? null
						: undefined,
		});
		finishSaveInBackground(post, summary ?? null);
		return Response.json({ post });
	} catch (err) {
		console.error('Failed to create blog post:', err);
		throw error(500, 'Failed to create post');
	}
};
