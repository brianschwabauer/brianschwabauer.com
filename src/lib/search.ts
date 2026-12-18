import type { ImageRecord } from '#lib/types/images.ts';

export const EMBEDDING_DIM = 768;

export const indexSchema = {
	type: 'string',
	title: 'string',
	summary: 'string',
	body: 'string',
	tags: 'string[]',
	date: 'number',
	url: 'string',
} as const;

export const vectorIndexSchema = {
	id: 'string',
	type: 'string',
	title: 'string',
	summary: 'string',
	tags: 'string[]',
	date: 'number',
	url: 'string',
	embedding: `vector[${EMBEDDING_DIM}]`,
} as const;

export type SearchEntryType = 'blog' | 'page';

export interface SearchImage {
	url: string;
	/** CSS color shown behind the image while it loads. */
	color: string | null;
}

/** One entry of the public /index.json, and a search result. */
export interface SearchEntry {
	type: SearchEntryType;
	title: string;
	summary: string;
	body: string;
	tags: string[];
	date: number;
	url: string;
	image: SearchImage | null;
}

/** A deep-search result from /api/search/vector. */
export type VectorSearchHit = Omit<SearchEntry, 'body'> & { score: number };

export interface VectorSearchEntry {
	id: string;
	type: 'blog';
	title: string;
	summary: string;
	tags: string[];
	date: number;
	url: string;
	embedding: number[];
	featuredImage?: ImageRecord | null;
}

/** Short label shown above the title in a search result. */
export function entryLabel(entry: { type: SearchEntryType; tags?: string[] }): string {
	if (entry.type === 'blog') return 'Blog Post';
	if (entry.tags && entry.tags.length > 0) return entry.tags[0];
	return 'Page';
}
