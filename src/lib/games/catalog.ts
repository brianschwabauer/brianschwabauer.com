/**
 * The three Flash games rebuilt for /games/[slug]. Copy here sticks to what
 * the home page says and what the original files show.
 */
export type GameSlug = 'pac-attack' | 'shooter-pilot' | 'street-fighter';

export interface GameInfo {
	slug: GameSlug;
	title: string;
	year: string;
	/** One line under the title: what the game was. */
	blurb: string;
	/** Meta description. */
	description: string;
	width: number;
	height: number;
	/** The accent of the home chapter it comes from. */
	accent: string;
	chapter: { href: string; label: string };
	/** Short control hint shown under the stage. */
	keys: string;
	/** Short control hint shown on touch screens. */
	touch: string;
}

export const GAMES: GameInfo[] = [
	{
		slug: 'pac-attack',
		title: 'Pac-Attack',
		year: '2009',
		blurb:
			'The Flash game I built to launch alongside our short film Pac-Attack. You play a Pac-Man eating floating Brian-faces.',
		description:
			'Play Pac-Attack, the Flash game Brian Schwabauer built as a teenager to launch alongside his short film: a Pac-Man eating floating faces, rebuilt to run in the browser.',
		width: 550,
		height: 400,
		accent: '#22ff90',
		chapter: { href: '/#green-screen', label: 'Green Screen' },
		keys: 'Arrow keys or WASD to move',
		touch: 'Hold the pad to move',
	},
	{
		slug: 'shooter-pilot',
		title: 'Calamity Shooter Pilot',
		year: '2010',
		blurb:
			'One of two games on the Flash website I built for Calamity, our stop-motion Lego film. Steer the plane through the city from the cockpit.',
		description:
			'Play Calamity Shooter Pilot, a Flash game Brian Schwabauer built for the website of his stop-motion Lego film Calamity, rebuilt to run in the browser.',
		width: 720,
		height: 480,
		accent: '#ff66cc',
		chapter: { href: '/#first-websites', label: 'First Websites' },
		keys: 'Arrow keys or WASD to steer',
		touch: 'Hold the pad to steer',
	},
	{
		slug: 'street-fighter',
		title: 'Calamity Street Fighter',
		year: '2010',
		blurb:
			'One of two games on the Flash website I built for Calamity, our stop-motion Lego film. Move a Lego character around and watch its walk cycle animate.',
		description:
			'Play Calamity Street Fighter, a Flash game Brian Schwabauer built for the website of his stop-motion Lego film Calamity, rebuilt to run in the browser.',
		width: 720,
		height: 480,
		accent: '#ff66cc',
		chapter: { href: '/#first-websites', label: 'First Websites' },
		keys: 'Click the menus · arrow keys or WASD to walk, up to jump',
		touch: 'Tap the menus · hold the pad to walk, up to jump',
	},
];

/**
 * Boxy McSquares: not a Flash rebuild and not played on GamePlayer's stage, so
 * it has its own full-screen page and only shares the listings.
 */
export const BOXY = {
	slug: 'boxy-mcsquares',
	title: 'Boxy McSquares',
	year: '2026',
	blurb:
		'Dr. Curvy has trapped the McSquares in your screen. Tap any square nothing is covering to rescue it, before the pile fills up.',
	description:
		'Play Boxy McSquares, a fast tapping game by Brian Schwabauer, 13 years in the making: rescue the McSquares from the pile before Dr. Curvy fills your screen.',
	accent: '#21b4ff',
} as const;

/** Everything playable, for what lists or opens any of them. */
export type AnyGameSlug = GameSlug | typeof BOXY.slug;

export function findGame(slug: string) {
	return GAMES.find((game) => game.slug === slug);
}
