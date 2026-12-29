import type { PageServerLoad } from './$types';
import { env } from 'cloudflare:workers';
import { storyChapters } from '#lib/storyChapters.ts';

type ChapterReach = { id: string; label: string; views: number; percent: number };
type PageReach = { page: string; label: string; views: number; chapters: ChapterReach[] };

const PAGES = [
	{ page: '/', label: 'Home', extended: false },
	{ page: '/extended-cut', label: 'Extended Cut', extended: true },
];

/** Days counted, today (UTC) included. */
const DAYS = 30;

export const load: PageServerLoad = async ({ locals }) => {
	// Defense in depth: the +layout.server.ts guard already blocks non-admins,
	// but server load runs in parallel with the layout, so guard here too.
	const role = (locals.session?.user as { role?: string } | undefined)?.role;
	if (role !== 'admin') return { pages: [] as PageReach[] };

	const since = new Date(Date.now() - (DAYS - 1) * 86_400_000).toISOString().slice(0, 10);
	const counts = new Map<string, number>();
	if (env.DB) {
		const { results } = await env.DB.prepare(
			'SELECT page, chapter, SUM(views) AS views FROM chapter_reach WHERE day >= ? GROUP BY page, chapter',
		)
			.bind(since)
			.all<{ page: string; chapter: string; views: number }>();
		for (const row of results)
			counts.set(`${row.page} ${row.chapter}`, Number(row.views));
	}

	const pages: PageReach[] = PAGES.map(({ page, label, extended }) => {
		const views = counts.get(`${page} _view`) ?? 0;
		return {
			page,
			label,
			views,
			chapters: storyChapters(extended).map((chapter) => {
				const reached = counts.get(`${page} ${chapter.id}`) ?? 0;
				return {
					id: chapter.id,
					label: chapter.label,
					views: reached,
					percent: views ? (reached / views) * 100 : 0,
				};
			}),
		};
	});
	return { pages };
};
