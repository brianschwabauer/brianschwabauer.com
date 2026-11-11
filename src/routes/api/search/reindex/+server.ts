import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { rebuildIndex, rebuildVectorIndex } from '#lib/server/searchIndex.ts';
import { invalidateFuzzyCache } from '#lib/server/fuzzyRedirect.ts';
import { env } from 'cloudflare:workers';

function isAdmin(locals: App.Locals): boolean {
	return (locals.session?.user as { role?: string } | undefined)?.role === 'admin';
}

export const POST: RequestHandler = async ({ locals }) => {
	if (!isAdmin(locals)) throw error(403, 'Unauthorized');
	if (!env.KV) throw error(500, 'KV not available');

	await Promise.all([rebuildIndex(env.KV), rebuildVectorIndex(env.KV)]);
	// Drop the cached in-worker Orama instance used for 404 fuzzy redirects so
	// the next miss reads the freshly rebuilt index.
	invalidateFuzzyCache();
	return Response.json({ success: true });
};
