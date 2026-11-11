import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { searchVector } from '@orama/orama';
import { readPersistedVectorIndex, restoreVectorIndex } from '#lib/server/searchIndex.ts';
import { embedText } from '#lib/server/embeddings.ts';
import { env } from 'cloudflare:workers';

export const GET: RequestHandler = async ({ url }) => {
	const q = url.searchParams.get('q')?.trim();
	if (!q) return Response.json({ results: [] });

	if (!env.KV) throw error(500, 'KV not available');
	if (!env.AI) throw error(500, 'AI binding not available');

	const persisted = await readPersistedVectorIndex(env.KV);
	if (!persisted) return Response.json({ results: [] });

	const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '10', 10) || 10, 50);
	const similarity = Math.min(
		Math.max(parseFloat(url.searchParams.get('similarity') ?? '0.6') || 0.6, 0),
		1,
	);

	const queryVector = await embedText(env.AI, q);
	const db = restoreVectorIndex(persisted);

	const results = await searchVector(db, {
		mode: 'vector',
		vector: { value: queryVector, property: 'embedding' },
		similarity,
		limit,
		includeVectors: false,
	});

	return Response.json({
		count: results.count,
		elapsed: results.elapsed,
		results: results.hits.map((h) => ({ id: h.id, score: h.score, doc: h.document })),
	});
};
