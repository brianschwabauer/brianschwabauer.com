import type { RequestHandler } from './$types';
import { listLatest } from '#lib/server/blog.ts';
import { env } from 'cloudflare:workers';
import { BOXY, GAMES } from '#lib/games/catalog.ts';
import { PAGE_FILMS } from '#lib/server/films.ts';

// Dynamic sitemap — static pages plus every published blog post. Post slugs
// are slugified (safe characters only), so no XML escaping is required here.
export const GET: RequestHandler = async ({ url }) => {
	const siteUrl = url.origin;
	const posts = env.KV ? await listLatest(env.KV) : [];

	const entries: string[] = [
		`\t<url>\n\t\t<loc>${siteUrl}/</loc>\n\t\t<priority>1.0</priority>\n\t</url>`,
		`\t<url>\n\t\t<loc>${siteUrl}/extended-cut</loc>\n\t\t<priority>0.6</priority>\n\t</url>`,
		`\t<url>\n\t\t<loc>${siteUrl}/blog</loc>\n\t\t<priority>0.8</priority>\n\t</url>`,
		`\t<url>\n\t\t<loc>${siteUrl}/contact</loc>\n\t\t<priority>0.7</priority>\n\t</url>`,
		`\t<url>\n\t\t<loc>${siteUrl}/games</loc>\n\t\t<priority>0.7</priority>\n\t</url>`,
		...[BOXY, ...GAMES].map(
			(game) =>
				`\t<url>\n\t\t<loc>${siteUrl}/games/${game.slug}</loc>\n\t\t<priority>0.5</priority>\n\t</url>`,
		),
		...['hall-view', 'ksms', 'pickvid'].map(
			(path) =>
				`\t<url>\n\t\t<loc>${siteUrl}/${path}</loc>\n\t\t<priority>0.5</priority>\n\t</url>`,
		),
		`\t<url>\n\t\t<loc>${siteUrl}/films</loc>\n\t\t<priority>0.7</priority>\n\t</url>`,
		...PAGE_FILMS.map(
			(film) =>
				`\t<url>\n\t\t<loc>${siteUrl}/films/${film.slug}</loc>\n\t\t<priority>0.6</priority>\n\t</url>`,
		),
		...posts.map((post) => {
			const lastmod = new Date(
				post.updatedAt || post.publishedAt || post.createdAt,
			).toISOString();
			return `\t<url>\n\t\t<loc>${siteUrl}/blog/${post.slug}</loc>\n\t\t<lastmod>${lastmod}</lastmod>\n\t\t<priority>0.6</priority>\n\t</url>`;
		}),
	];

	const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join('\n')}
</urlset>`;

	return new Response(xml, {
		headers: {
			'Content-Type': 'application/xml',
			'Cache-Control': 'max-age=0, s-maxage=3600',
		},
	});
};
