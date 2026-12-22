import type { Action } from './engine.ts';

/**
 * The Flash games rebuilt for /games/[slug]. Copy here sticks to what
 * the home page says and what the original files show.
 */
export type GameSlug =
	| 'pac-attack'
	| 'shooter-pilot'
	| 'street-fighter'
	| 'bear-bus-bash'
	| 'scott-hirons-experience'
	| 'flava-g'
	| 'search-for-the-treasure';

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
	/** Keys beyond the arrows, WASD, Enter and Space, by `KeyboardEvent.code`. */
	bindings?: Record<string, Action>;
	/** Buttons beside the touch pad, for those keys. */
	buttons?: { action: Action; label: string }[];
	/** Has music or effects, so it gets a mute button. */
	sound?: boolean;
	/** Played by tapping alone: no touch pad. */
	padless?: boolean;
}

const NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export const GAMES: GameInfo[] = [
	{
		slug: 'bear-bus-bash',
		title: 'Bear Bus Bash',
		year: '2013',
		blurb:
			'The Flash game I built at Missouri State. Pick a driver, run the campus shuttle routes, stop for every passenger, and try not to hit anything.',
		description:
			'Play Bear Bus Bash, the Flash racing game Brian Schwabauer built at Missouri State: drive the campus shuttle through seven routes, picking up passengers and dodging traffic.',
		width: 960,
		height: 540,
		accent: '#ff7a8a',
		chapter: { href: '/#college', label: 'College' },
		keys: 'Arrow keys or WASD to drive · Shift to boost · P to pause',
		touch: 'Hold the pad to drive, up to go',
		bindings: { ShiftLeft: 'boost', ShiftRight: 'boost', KeyP: 'pause' },
		buttons: [{ action: 'boost', label: 'Boost' }],
		sound: true,
	},
	{
		slug: 'scott-hirons-experience',
		title: 'The Scott Hirons Experience',
		year: '2010',
		blurb:
			'A Flash game starring a friend from high school. Scott is on the moon, the astronauts are not happy about it, and all he has is tennis balls.',
		description:
			'Play The Scott Hirons Experience, a Flash game Brian Schwabauer built in high school: throw tennis balls at astronauts on the moon, in a one-minute run or endless waves.',
		width: 720,
		height: 480,
		accent: '#c8f03c',
		chapter: { href: '/#festivals-ksms', label: 'Festivals & KSMS' },
		keys: 'Arrow keys or WASD, up to jump · Space to throw · Z to boost',
		touch: 'Hold the pad to move, up to jump',
		bindings: { Space: 'fire', KeyZ: 'boost' },
		buttons: [
			{ action: 'fire', label: 'Throw' },
			{ action: 'boost', label: 'Boost' },
		],
		sound: true,
	},
	{
		slug: 'flava-g',
		title: 'Flava G',
		year: '2010',
		blurb:
			'A Flash site for Flava G, the rapper from our music video. Press the number keys and he busts a different move while the song plays.',
		description:
			'Play Flava G, a Flash game Brian Schwabauer built in high school for a rapper friend: nine dance moves on the number keys, four raps and the Do Da Flava G music video.',
		width: 720,
		height: 480,
		accent: '#ff4d6a',
		chapter: { href: '/extended-cut#music-videos', label: 'Music Videos' },
		keys: 'Click the menus · 1 to 9 for the dance moves',
		touch: 'Tap the menus · 1 to 9 for the dance moves',
		bindings: Object.fromEntries(
			NUMBERS.flatMap((n) => [
				[`Digit${n}`, `key${n}`],
				[`Numpad${n}`, `key${n}`],
			]),
		),
		buttons: NUMBERS.map((n) => ({ action: `key${n}`, label: `${n}` })),
		sound: true,
		padless: true,
	},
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
	{
		slug: 'search-for-the-treasure',
		title: 'Search for the Treasure',
		year: '2008',
		blurb:
			'A create-your-own-adventure movie we made for DVD, played with the remote. My basketball rolls across the street, and you decide what happens next. Most of it goes badly.',
		description:
			'Play Search for the Treasure, a branching create-your-own-adventure movie Brian Schwabauer made on DVD as a teenager: 56 scenes, 20 ways to die, 4 ways to win.',
		width: 640,
		height: 480,
		accent: '#ff3355',
		chapter: { href: '/#feature-length', label: 'Feature Length' },
		keys: 'Click a choice, or use the arrow keys and Enter',
		touch: 'Tap a choice',
		sound: true,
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
