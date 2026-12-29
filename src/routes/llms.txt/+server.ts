import type { RequestHandler } from './$types';
import { env } from 'cloudflare:workers';
import { listAllPublished } from '#lib/server/blog.ts';
import { PAGE_FILMS } from '#lib/server/films.ts';
import { BOXY, GAMES } from '#lib/games/catalog.ts';
import { SITE_URL } from '#lib/seo.ts';

/**
 * llms.txt (https://llmstxt.org): what the site is and where its Markdown
 * lives. Built per request, like the sitemap, so the film, game and post lists
 * never drift from the site. Every link points at a page's Markdown twin.
 */
export const GET: RequestHandler = async () => {
	const posts = env.KV ? await listAllPublished(env.KV) : [];
	posts.sort((a, b) => (b.publishedAt ?? b.createdAt) - (a.publishedAt ?? a.createdAt));

	const line = (title: string, path: string, note: string) => {
		const text = note.replace(/\s+/g, ' ').trim();
		return `- [${title}](${SITE_URL}${path}.md)${text ? `: ${text}` : ''}`;
	};
	const year = (ms: number) => new Date(ms).getUTCFullYear();

	const text = `# Brian Schwabauer

> Personal site of Brian Schwabauer: twenty years of making things on screens,
> from short films, music videos, motion graphics and Flash games to websites
> and products. The home page tells it as one long story in chapters; the blog
> is where the current thinking lives.

Brian is a software engineer and maker who has been building on the web since
the Flash era, and the founder of Show&Tour. This is a personal portfolio and
blog, not a company site.

Every page has a Markdown version at its URL + \`.md\` (\`/index.md\` for the
home page), and any page URL requested with \`Accept: text/markdown\` returns
the same Markdown. Read those instead of the HTML: the story pages are several
hundred KB of markup. All links below point at the Markdown.

## Pages

- [Home](${SITE_URL}/index.md): The whole story in chapters, each with a year: humble beginnings, first websites, animation, music videos, film festivals, college, freelancing, Show&Tour, and what he's building now.
- [The Extended Cut](${SITE_URL}/extended-cut.md): The same story at full length, with every film, gallery and scene the home page leaves out.
- [Blog](${SITE_URL}/blog.md): Every published post, newest first. Filter by tag with \`/blog.md?tag=Name\`.
- [Contact](${SITE_URL}/contact.md): How to reach Brian. The form itself needs a browser.

## Films

- [All films](${SITE_URL}/films.md): Every film with a page, newest first.
${PAGE_FILMS.map((f) => {
	const title = f.title.includes(String(f.year)) ? f.title : `${f.title} (${f.year})`;
	return line(title, `/films/${f.slug}`, f.description);
}).join('\n')}

## Games and interactive pieces

- [All games](${SITE_URL}/games.md): Every game and rebuilt piece in one list.
${[BOXY, ...GAMES].map((g) => line(`${g.title} (${g.year})`, `/games/${g.slug}`, g.description)).join('\n')}
${line('Hall View (2010)', '/hall-view', 'A Street View–style walk through his high school: a 360° panorama at every hallway junction, rebuilt to run in the browser.')}
${line('KSMS Central Command (2010)', '/ksms', 'The Flash website he built for his high school’s broadcasting class, rebuilt with its elevator intro and its wall of student videos.')}
${line('PickVid (2014)', '/pickvid', 'A demo of his video-making party game: friends answer silly prompts with photos, and the app cuts them into a movie trailer.')}

## Blog posts

${posts.map((p) => line(`${p.title} (${year(p.publishedAt ?? p.createdAt)})`, `/blog/${p.slug}`, p.summary ?? p.aiSummary ?? '')).join('\n')}

## Optional

- [Search index](${SITE_URL}/index.json): Every published post and page as one JSON array (type, title, summary, full body text, tags, date in Unix ms, url, image).
- [RSS feed](${SITE_URL}/blog/rss.xml): The 20 most recent posts.
- [Sitemap](${SITE_URL}/sitemap.xml): Every public URL, with last-modified dates for posts.

Quoting is welcome, with attribution to "Brian Schwabauer" and a link to ${SITE_URL}.
`;

	return new Response(text, {
		headers: {
			'Content-Type': 'text/plain; charset=utf-8',
			'Cache-Control': 'public, max-age=3600',
		},
	});
};
