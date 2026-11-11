import type { PageServerLoad } from './$types';
import { listAllAdmin } from '#lib/server/blog.ts';
import { env } from 'cloudflare:workers';

export const load: PageServerLoad = async ({ locals }) => {
	// Defense in depth: the +layout.server.ts guard already blocks non-admins,
	// but server load functions run in parallel, so guard here too rather than
	// run listAllAdmin (which returns drafts) for a non-admin request.
	const role = (locals.session?.user as { role?: string } | undefined)?.role;
	if (role !== 'admin') return { posts: [] };
	if (!env.KV) return { posts: [] };
	const posts = await listAllAdmin(env.KV);
	return { posts };
};
