import { error } from '@sveltejs/kit';
import { findGame } from '#lib/games/catalog.ts';
import type { PageLoad } from './$types';

export const load: PageLoad = ({ params }) => {
	const game = findGame(params.slug);
	if (!game) error(404, 'Not found');
	return { slug: game.slug };
};
