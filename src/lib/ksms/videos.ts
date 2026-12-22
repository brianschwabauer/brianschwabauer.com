const CDN = 'https://cdn.brianschwabauer.com/media/games/ksms';
export const videoSrc = (id: string) => `${CDN}/${id}.mp4`;

export interface KsmsVideo {
	id: string;
	title: string;
	is_new?: boolean;
	/** Silly Bandz is on the page, but clicking it never played anything. */
	has_video?: boolean;
}

/** The video grid's three pages, five across, in the order the site laid them out. */
export const VIDEO_PAGES: (KsmsVideo | null)[][] = [
	[
		{ id: 'a-midwestside-story', title: 'A MidWestSide Story' },
		{ id: 'farmville', title: 'Farmville' },
		{ id: 'ksms-show-intro-09', title: "KSMS Show Intro 09'" },
		{ id: 'the-patriot', title: 'The Patriot', is_new: true },
		{ id: 'talent-show', title: 'Talent Show', is_new: true },
		{ id: 'harry-potter-premiere', title: 'Harry Potter Premiere', is_new: true },
		{ id: 'youth-in-government', title: 'Youth In Government', is_new: true },
		{ id: 'fred-phelps-protest', title: 'Fred Phelps Protest' },
		{ id: 'ksms-quiz-time', title: 'KSMS Quiz Time' },
		{ id: 'the-shade', title: 'The Shade', is_new: true },
		{ id: 'stand-vs-coalition', title: 'Stand Vs. Coalition', is_new: true },
		{ id: 'holidays', title: 'Holidays', is_new: true },
		{ id: 'this-is-ksms', title: 'This is KSMS' },
		{ id: 'silly-bandz', title: 'Silly Bandz', has_video: false },
		{ id: 'haireotypes', title: 'Haireotypes' },
		{ id: 'sophomore-parking-lot', title: 'Sophomore Parking Lot' },
		{ id: 'ksms-show-outro-09', title: "KSMS Show Outro 09'" },
		{ id: 'underground-boxing', title: 'Underground Boxing' },
		{ id: 'peachwave', title: 'Peachwave' },
		{ id: 'would-you-rather', title: 'Would You Rather?' },
		{ id: 'parkour', title: 'Parkour' },
		{ id: 'what-is-that', title: 'What is That?!' },
		{ id: 'headstart', title: 'Headstart', is_new: true },
		{ id: '3d-movies', title: '3D Movies' },
		{ id: 'the-distlinator', title: 'The Distlinator' },
	],
	[
		{ id: 'stop-motion-race', title: 'Stop Motion Race' },
		{ id: 'c-i-s', title: 'C.I.S.' },
		{ id: 'game-club', title: 'Game Club' },
		{ id: '5-30-a-m-pep-rally', title: '5:30 A.M. Pep Rally' },
		{ id: 'faculty-basketball-game', title: 'Faculty Basketball Game' },
		{ id: 'shredder-wes', title: 'Shredder Wes' },
		{ id: 'merv', title: 'Merv' },
		{ id: 'smart-boards', title: 'Smart Boards' },
		{ id: 'baconater', title: 'Baconater' },
		{ id: 'cyber-bullying', title: 'Cyber Bullying' },
		{ id: 'we-like-to-eat', title: 'We Like To Eat' },
		{ id: 'bell-music', title: 'Bell Music' },
		{ id: 'cross-country', title: 'Cross Country' },
		{ id: 'ksms-show-outro-08', title: "KSMS Show Outro 08'" },
		{ id: 'city-on-the-move', title: 'City on the Move' },
		{ id: 'coalition', title: 'Coalition' },
		{ id: 'coalition-walk', title: 'Coalition Walk' },
		{ id: 'ksms-show-outro-07', title: "KSMS Show Outro 07'" },
		{ id: 'we-like-to-read', title: 'We Like to Read' },
		{ id: 'urban-dictionary', title: 'Urban Dictionary' },
		{ id: 'gaming', title: 'Gaming' },
		{ id: 'ksms-show-intro-08', title: "KSMS Show Intro 08'" },
		{ id: 'we-are-shawnee-mission-south', title: 'We Are Shawnee Mission South' },
		{ id: 'the-dress-bet', title: 'The Dress Bet' },
		{ id: 'sms-come-to-the-rescue', title: 'SMS Come To The Rescue' },
	],
	[
		{ id: 'sms-at-the-k', title: 'SMS At the K' },
		{ id: 'the-friend-zone', title: 'The Friend Zone' },
		null,
		{ id: 'mark-wood', title: 'Mark Wood' },
		{ id: 'octoberfest', title: 'Octoberfest' },
		{ id: 'weston', title: 'Weston' },
		{ id: 'sleep-deprivation', title: 'Sleep Deprivation' },
		null,
		null,
		{ id: 'ksms-snuggie', title: 'KSMS Snuggie' },
		{ id: 'glory-days', title: 'Glory Days' },
		{ id: 'mountain-biking', title: 'Mountain Biking' },
	],
];

/** What every recorded game and tournament round really played on the site. */
export const NO_BROADCAST = 'broadcast-unavailable';
export const NO_TOURNAMENT = 'tournament-unavailable';

/** The front page's slideshow. */
export const FEATURES: {
	image: string;
	title: string;
	caption: string;
	/** The video it plays; the tournament's opens its page. */
	video?: string;
	page?: 'rps';
}[] = [
	{
		image: 'feature-story',
		title: 'KSMS Halloween Contest',
		caption: 'KSMS put on its annual Halloween Contest.',
	},
	{
		image: 'feature-parkour',
		title: 'Parkour',
		caption:
			'Brian and Kevin report on two students at school who have made the suburban landscape their playground.',
		video: 'parkour',
	},
	{
		image: 'feature-peachwave',
		title: 'Peachwave',
		caption: 'A report on the new hot spot for frozen yogurt- Peachwave',
		video: 'peachwave',
	},
	{
		image: 'feature-government',
		title: 'Youth in Government',
		caption:
			'Every year students at Shawnee Mission South and other Kansas schools partticpate in Youth in Government. Students go to the State Capital and have a mock legislator. Watch the video for more info',
		video: 'youth-in-government',
	},
	{
		image: 'feature-rps',
		title: 'KSMS Annual RPS Tournament',
		caption:
			'KSMS is putting on its annual Rock, Papaer, Scissors Tournament. Click to look at a recording of each round of RPS',
		page: 'rps',
	},
	{
		image: 'feature-shade',
		title: 'The Shade',
		caption:
			'A look at The Shade behind the scenes in their studio and an exclusive interview',
		video: 'the-shade',
	},
];

/** The sponsor panel's pictures, [name, file, x, y, width] in a 302 x 107 box. */
export const SPONSORS: [name: string, file: string, x: number, y: number, w: number][][] =
	[
		[
			['Cinzetti’s', 'cinzettis', 8, 25, 138],
			['Last Tangle', 'last-tangle', 10, 69, 136],
			['Sonic', 'sonic', 150, 25, 144],
		],
		[
			['Innovadex', 'innovadex', 9, 22, 180],
			['Trip Mate', 'trip-mate', 9, 58, 145],
			['Chipotle', 'chipotle', 202, 22, 94],
		],
		[
			['Underground Boxing Company', 'ubc', 6, 28, 165],
			['Applebee’s', 'applebees', 178, 25, 115],
		],
		[
			['Hy-Vee', 'hy-vee', 9, 21, 112],
			['Smith & Boucher', 'smith-boucher', 9, 64, 122],
			['Chick-fil-A', 'chick-fil-a', 134, 28, 162],
		],
		[
			['Best Buy', 'best-buy', 21, 25, 110],
			['First Watch', 'firstwatch', 152, 22, 130],
		],
		[
			['Rosati’s', 'rosatis', 7, 34, 166],
			['SPIN!', 'spin', 179, 23, 114],
		],
	];

/** The Live Broadcasts page. */
export const GAMES_2011 = [
	['game-smw-boys', 'Boys Basketball- Vs SMW 02/18/11'],
	['game-smw-girls', 'Girls Basketball- Vs SMW 02/17/11'],
	['game-smnw-basketball', 'Boys Basketball- Vs SMNW 01/14/11'],
	['game-sme-blackout', 'Boys Basketball- Vs SME Blackout Game'],
	['game-smnw-substate', 'Boys Soccer- VS. SMNW Sub-State Game'],
	['game-smnw-regular', 'Boys Soccer- VS. SMNW Regular Season Game'],
] as const;
export const GAMES_2010 = [
	['game-smw-soccer', 'Girls Soccer- VS. SM West Regular Season Game'],
	['game-sme', 'Boys Basketball- VS. SM East Game'],
] as const;

export const TOURNAMENT_DAYS = [
	'Day 1 (2/4/11)',
	'Day 2 (2/7/11)',
	'Day 3 (2/8/11)',
	'Day 4 (2/9/11)',
	'Day 5 (2/10/11)',
];
