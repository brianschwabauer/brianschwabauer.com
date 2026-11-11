import type { PageServerLoad } from './$types';
import { listLatest } from '#lib/server/blog.ts';
import { env } from 'cloudflare:workers';

export const load: PageServerLoad = async () => {
	if (!env.KV) return { posts: [] };
	const posts = await listLatest(env.KV);
	return { posts };
};
