import {
	CHAPTER_ACCENTS,
	PAGE_FILMS,
	filmPoster,
	filmPosterSize,
} from '#lib/server/films.ts';
import type { PageServerLoad } from './$types';

/** One card per film with a page, newest first. Only what a card shows. */
export const load: PageServerLoad = () => {
	const films = PAGE_FILMS.toReversed().map((film) => {
		const [poster_width, poster_height] = filmPosterSize(film);
		return {
			slug: film.slug,
			title: film.title,
			year: film.year,
			description: film.description,
			duration: film.duration,
			poster: filmPoster(film),
			poster_width,
			poster_height,
			accent: CHAPTER_ACCENTS[film.chapter.label] ?? '#00f2c3',
		};
	});
	return { films };
};
