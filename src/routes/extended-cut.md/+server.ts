import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { pageMarkdown } from '#lib/server/pageMarkdown.ts';
import { SITE_URL } from '#lib/seo.ts';

/** The Extended Cut as Markdown, made from the page itself so the two never drift. */
export const GET: RequestHandler = async ({ fetch }) => {
	// No cookies: the Markdown is cached publicly, so it must be the page a
	// signed-out visitor gets.
	const page = await fetch('/extended-cut', { credentials: 'omit' });
	if (!page.ok) throw error(page.status, 'Extended Cut failed to render');
	return new Response(pageMarkdown(await page.text(), `${SITE_URL}/extended-cut`), {
		headers: {
			'Content-Type': 'text/markdown; charset=utf-8',
			'Cache-Control': 'public, max-age=300',
		},
	});
};
