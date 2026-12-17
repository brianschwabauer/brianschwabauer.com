import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readPersistedIndex } from '#lib/server/searchIndex.ts';
import { env } from 'cloudflare:workers';

export const GET: RequestHandler = async () => {
	if (!env.KV) throw error(500, 'KV not available');

	const persisted = await readPersistedIndex(env.KV);

	return new Response(persisted, {
		headers: {
			'Content-Type': 'application/json',
			'Cache-Control': 'public, max-age=60, s-maxage=300',
		},
	});
};
