import type { RequestHandler } from './$types';
import { env } from 'cloudflare:workers';
import { storyChapters } from '#lib/storyChapters.ts';

// Cookieless chapter-reach counter for the story pages (see
// src/lib/components/about/reach.ts). Stores a per-day count per page and
// chapter, nothing else: no cookie, IP, user agent or session.

export const prerender = false;

/** The chapters each story page may report, plus `_view` for the page load. */
const ALLOWED = new Map<string, Set<string>>([
	['/', new Set(['_view', ...storyChapters(false).map((chapter) => chapter.id)])],
	[
		'/extended-cut',
		new Set(['_view', ...storyChapters(true).map((chapter) => chapter.id)]),
	],
]);

const BOT = /bot|crawl|spider|headless/i;

/** Same answer for every request, counted or not, so it reveals nothing. */
const done = () =>
	new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });

function sameOrigin(request: Request, url: URL) {
	const site = request.headers.get('sec-fetch-site');
	if (site !== null) return site === 'same-origin';
	const origin = request.headers.get('origin');
	if (!origin) return false;
	try {
		return new URL(origin).host === url.host;
	} catch {
		return false;
	}
}

export const POST: RequestHandler = async ({ request, url, locals }) => {
	if (!sameOrigin(request, url)) return done();
	if (BOT.test(request.headers.get('user-agent') ?? '')) return done();
	// Brian reading his own site doesn't count. The session is already decoded
	// by the hooks (a JWT, no lookup), so this costs nothing.
	if ((locals.session?.user as { role?: string } | undefined)?.role === 'admin')
		return done();
	if (!env.DB) return done();

	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return done();
	}
	if (typeof body !== 'object' || body === null) return done();
	const { page, chapter } = body as { page?: unknown; chapter?: unknown };
	if (typeof page !== 'string' || typeof chapter !== 'string') return done();
	if (!ALLOWED.get(page)?.has(chapter)) return done();

	const day = new Date().toISOString().slice(0, 10);
	try {
		await env.DB.prepare(
			'INSERT INTO chapter_reach (day, page, chapter, views) VALUES (?, ?, ?, 1) ON CONFLICT (day, page, chapter) DO UPDATE SET views = views + 1',
		)
			.bind(day, page, chapter)
			.run();
	} catch (err) {
		console.error('chapter_reach insert failed:', err);
	}
	return done();
};
