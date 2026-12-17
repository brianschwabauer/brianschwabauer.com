import { error } from '@sveltejs/kit';
import {
	CHAPTER_ACCENTS,
	filmPoster,
	filmPosterSize,
	filmSrc,
	filmUploadDate,
	findPageFilm,
	pageFilmNeighbors,
	type Film,
} from '#lib/server/films.ts';
import type { PageServerLoad } from './$types';

/** What a neighbor link needs, and nothing more. */
const neighbor = (film: Film | undefined) =>
	film && { slug: film.slug, title: film.title, year: film.year };

export const load: PageServerLoad = ({ params }) => {
	// A film without a page answers exactly like a slug that never existed.
	const film = findPageFilm(params.slug);
	if (!film) error(404, 'Not Found');

	const { prev, next } = pageFilmNeighbors(film.slug);
	const [poster_width, poster_height] = filmPosterSize(film);
	return {
		film: {
			slug: film.slug,
			title: film.title,
			year: film.year,
			description: film.description,
			story: film.story,
			src: filmSrc(film),
			poster: filmPoster(film),
			poster_width,
			poster_height,
			width: film.width,
			height: film.height,
			duration: film.duration,
			upload_date: filmUploadDate(film),
			chapter: film.chapter,
			accent: CHAPTER_ACCENTS[film.chapter.label] ?? '#00f2c3',
			stills: film.stills ?? [],
			credits: film.credits ?? [],
			games: film.games ?? [],
		},
		prev: neighbor(prev),
		next: neighbor(next),
	};
};
