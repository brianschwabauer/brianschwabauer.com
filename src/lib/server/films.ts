/**
 * Every film that plays on the home page, and which of them get a page at
 * /films/<slug>.
 *
 * THE SWITCH is `has_page`, one per film, off unless set. A film without a
 * page stays only on the home page: its /films/<slug> is the same 404 as any
 * made-up slug, and it is left out of the sitemap, search, the prev/next links
 * and the home lightbox's "Film page" link. This file lives under
 * `src/lib/server`, so nothing here can be imported into a client bundle; the
 * pages only ever receive the one film they show (and their neighbors' titles).
 *
 * The copy comes from each film's home chapter, in Brian's own sentences. A
 * film whose chapter says little gets a single line.
 */

const MEDIA_BASE = 'https://cdn.brianschwabauer.com/media';

export interface FilmStill {
	src: string;
	width: number;
	height: number;
	alt: string;
	caption?: string;
}

export interface Film {
	slug: string;
	/** Give this film a page at /films/<slug>. */
	has_page: boolean;
	title: string;
	/** The year the home page gives the film. */
	year: number;
	/** One line: what the film is. Also the meta description. */
	description: string;
	/** One or two short paragraphs. */
	story: string[];
	/**
	 * The folder on the media CDN, e.g. `2009-12-25_calamity`. The HLS source
	 * and the poster live inside it, and its date is the upload date.
	 */
	media_key: string;
	/** The stream's real frame size (the largest HLS rendition). */
	width: number;
	height: number;
	/**
	 * The poster's pixel size when it differs from the stream's (a few early
	 * posters were saved at the DV frame size before the anamorphic stretch).
	 */
	poster_size?: [number, number];
	/** Seconds, summed from the HLS playlist. */
	duration: number;
	/** Where the film lives in the story: the home page, or the Extended Cut for a
	 * scene the home page leaves out. */
	chapter: { href: string; label: string };
	/** Up to three images the home page already shows for this film. */
	stills?: FilmStill[];
	/** Only what the home page itself states. */
	credits?: { role: string; name: string }[];
	/** Games made for the film, rebuilt at /games/<slug>. */
	games?: { href: string; title: string }[];
}

const media = (name: string) => `${MEDIA_BASE}/${name}`;

/** Each home chapter's accent, the color its YearMark uses. */
export const CHAPTER_ACCENTS: Record<string, string> = {
	'Green Screen': '#22ff90',
	'Music Videos': '#ff66cc',
	'Animation & VFX': '#6c63ff',
	'Festivals & KSMS': '#ff3a3a',
	College: '#7a4dff',
	'The Spunksters': '#ffd934',
	'Senior Thesis': '#00f2c3',
	Freelancer: '#ffb84d',
	Now: '#00f2c3',
};

export const FILMS: Film[] = [
	{
		slug: 'flashlight',
		has_page: false,
		title: 'Flashlight',
		year: 2007,
		description:
			'Our first original song. A guy goes slowly insane looking for a flashlight.',
		story: [],
		media_key: '2007-08-26_flashlight',
		width: 320,
		height: 240,
		poster_size: [352, 240],
		duration: 116,
		chapter: { href: '/extended-cut#music-videos', label: 'Music Videos' },
	},
	{
		slug: 'pac-attack',
		has_page: true,
		title: 'Pac-Attack',
		year: 2008,
		description:
			'A group of friends watching TV. Pac-Man climbs out of the screen. Carnage ensues.',
		story: [
			"We figured out a trick. Our editing software couldn't animate things. But it could do green screen. So we built our animations in PowerPoint, on top of a bright green slide, exported the whole slideshow as a video, and keyed out the green. Suddenly we had a Pac-Man chomping his way across real footage.",
			'We wrote a whole short film around the trick. I also built a small Flash game to launch with the film — you played a Pac-Man eating animated faces. It was the first time I wrote code and watched it become something on a screen.',
		],
		media_key: '2008-01-06_pac-attack',
		width: 644,
		height: 480,
		duration: 503,
		chapter: { href: '/#pac-attack', label: 'Green Screen' },
		stills: [
			{
				src: media('2008-01-06_pac-attack-pacman_eats_kevin_visual_effect.avif'),
				width: 480,
				height: 320,
				alt: 'Pac-Man eats Kevin',
				caption: 'Pac-Man eats Kevin',
			},
			{
				src: media(
					'2008-01-06_pac-attack-pacman_on_green_background_using_powerpoint_for_visual_effect.avif',
				),
				width: 352,
				height: 240,
				alt: 'Pac-Man on green screen — PowerPoint export',
				caption: 'Animated in PowerPoint on a green slide',
			},
			{
				src: media('2008-01-06_pac-attack-pacman_coming_out_of_tv.avif'),
				width: 480,
				height: 320,
				alt: 'Pac-Man keyed onto real footage',
				caption: 'Keyed onto real footage',
			},
		],
		games: [{ href: '/games/pac-attack', title: 'Pac-Attack, the Flash game' }],
	},
	{
		slug: 'austin-fender',
		has_page: false,
		title: 'Austin Fender',
		year: 2008,
		description: 'A 2008 short from the Festivals & KSMS chapter.',
		story: [],
		media_key: '2008-03-19_austin_fender',
		width: 720,
		height: 480,
		duration: 288,
		chapter: { href: '/#festivals-ksms', label: 'Festivals & KSMS' },
	},
	{
		slug: 'nuisance-b-gone',
		has_page: false,
		title: 'Nuisance-B-Gone',
		year: 2008,
		description: 'A rotoscope test we turned into a fake infomercial.',
		story: [
			'Once I learned I could rotoscope in After Effects, I had to test it. Cut out a chair before it vanishes. Cut out a shoe. Stay locked-off on a tripod and let the trick do the work.',
		],
		media_key: '2008-08-21_nuisance-b-gone',
		width: 720,
		height: 480,
		duration: 60,
		chapter: { href: '/extended-cut#green-screen', label: 'Green Screen' },
	},
	{
		slug: 'sideline-huddler',
		has_page: false,
		title: 'Sideline Huddler',
		year: 2009,
		description:
			'A fake commercial that put my sister Amanda into rain, snow, and fire via green screen.',
		story: [
			'My sister Amanda "invented" a warm blanket with a waterproof shell for outdoor sports — basically a Snuggie you could take outside, before Snuggies were everywhere.',
		],
		media_key: '2009-02-13_sideline_huddler',
		width: 720,
		height: 480,
		duration: 60,
		chapter: { href: '/extended-cut#green-screen', label: 'Green Screen' },
	},
	{
		slug: 'yard-sale',
		has_page: true,
		title: 'Yard Sale',
		year: 2009,
		description:
			'A guy holds a yard sale and tries to get rid of his stuffed animals. The stuffed animals come to life. They are not pleased.',
		story: [
			'He flees. They chase. The film ends with an inflatable penguin pecking him on the face and a cut to black. Almost no dialogue.',
			"Some shots used stop-motion. Some used hidden puppeting. I tried to blend them so you couldn't tell which was which. In the climax, twenty-plus animals move together in stop-motion. The shot took so long that a nearby tree's shadow moves across the screen faster than the animals do. I still laugh at that.",
		],
		media_key: '2009-03-22_yard_sale',
		width: 854,
		height: 480,
		duration: 341,
		chapter: { href: '/#yard-sale', label: 'Festivals & KSMS' },
		stills: [
			{
				src: media('2009-03-22_yard_sale-stop_action_all_animals_moving.avif'),
				width: 480,
				height: 320,
				alt: 'Twenty-plus stuffed animals moving at once in stop-motion',
				caption: 'All 20+ at once',
			},
			{
				src: media('2009-03-22_yard_sale-animals_attack_from_behind.avif'),
				width: 480,
				height: 320,
				alt: 'The stuffed animals attack from behind',
				caption: 'Attack scene',
			},
			{
				src: media('2009-03-22_yard_sale-close_up_on_brian_as_animals_attack.avif'),
				width: 480,
				height: 320,
				alt: 'A close-up of Brian as the animals attack',
				caption: 'The penguin gets the last peck',
			},
		],
	},
	{
		slug: 'calamity',
		has_page: true,
		title: 'Calamity',
		year: 2009,
		description:
			'A stop-motion short about a town of Lego figures attacked by a clay monster.',
		story: [
			'We built a city on the floor of my basement, set a ladder over the whole thing so we could lie across it without getting in shot, and moved each Lego figure one frame at a time.',
			'Then in After Effects, I painstakingly rotoscoped every character so I could replace the city behind them with explosions, fireballs, smoke, and planes, plus animated mouths on their faces. Every second has 3–4 VFX layers. It took an obscene amount of time.',
		],
		media_key: '2009-12-25_calamity',
		width: 854,
		height: 480,
		poster_size: [720, 480],
		duration: 340,
		chapter: { href: '/#calamity', label: 'Animation & VFX' },
		stills: [
			{
				src: media('2009-12-25_calamity-monster_fight_scene_with_army.avif'),
				width: 854,
				height: 480,
				alt: 'Lego soldiers firing on the clay monster in the city street',
				caption: 'The army takes on the clay monster',
			},
			{
				src: media('2009-12-25_calamity-dialog_scene_with_animated_mouths.avif'),
				width: 480,
				height: 320,
				alt: 'A dialog scene with mouths animated onto the Lego faces',
				caption: 'Mouths animated on, frame by frame',
			},
			{
				src: media(
					'2009-12-25_calamity-behind_the_scenes-filming_lego_city_with_ladder_and_light.jpg',
				),
				width: 720,
				height: 480,
				alt: 'Filming the Lego city from a ladder',
				caption: 'Behind the scenes — filming the city from a ladder',
			},
		],
		games: [
			{ href: '/games/shooter-pilot', title: 'Calamity Shooter Pilot' },
			{ href: '/games/street-fighter', title: 'Calamity Street Fighter' },
		],
	},
	{
		slug: 'a-midwestside-story',
		has_page: false,
		title: 'A MidWestSide Story',
		year: 2010,
		description: 'A parody short film for KSMS about life in the Midwest.',
		story: [
			'Made with Kevin and a handful of KSMS regulars. It was part of "KSMSmas", where we all made goofy shorts around Christmas for no reason other than to make each other laugh.',
		],
		media_key: '2010-03-20_a_midwestside_story',
		width: 854,
		height: 480,
		duration: 205,
		chapter: { href: '/extended-cut#festivals-ksms', label: 'Festivals & KSMS' },
	},
	{
		slug: 'do-da-flava-g',
		has_page: false,
		title: 'Do Da Flava G',
		year: 2010,
		description:
			'We wrote a rap for a friend and got my whole family to dance in the video, grandparents included.',
		story: ['It placed second at a local film festival.'],
		media_key: '2010-03-25_do_da_flava_g',
		width: 854,
		height: 480,
		poster_size: [720, 480],
		duration: 216,
		chapter: { href: '/extended-cut#music-videos', label: 'Music Videos' },
	},
	{
		slug: 'you-derive-me-crazy',
		has_page: false,
		title: 'You Derive Me Crazy',
		year: 2010,
		description:
			'Our AP Calculus project: a Britney Spears parody full of calc puns, with the whole class green-screened into virtual sets.',
		story: [],
		media_key: '2010-08-10_you_derive_me_crazy',
		width: 854,
		height: 480,
		duration: 141,
		chapter: { href: '/extended-cut#music-videos', label: 'Music Videos' },
	},
	{
		slug: 'ksms-live-broadcast',
		has_page: false,
		title: 'KSMS live broadcast: basketball vs SM-NW',
		year: 2011,
		description:
			'We brought live broadcasts to our sports events — before YouTube had livestreams.',
		story: [
			'I wired a row of cameras into an analog video switcher, ran that into an analog-to-digital converter, and pushed the output through some random live streaming service.',
			'Each camera also fed a tape deck that recorded its input to a DV tape — that was our "instant replay" rig. When something happened we wanted to replay, we\'d rewind, hit play on the deck, and switch the live broadcast to that input. Sometimes it worked. When it worked, it felt like magic.',
		],
		media_key:
			'2011-01-14_ksms_live_broadcast-boys_basketball_vs_smnw-broadcast_beginning_clip',
		width: 874,
		height: 480,
		duration: 72,
		chapter: { href: '/#festivals-ksms', label: 'Festivals & KSMS' },
	},
	{
		slug: 'exposure',
		has_page: true,
		title: 'Exposure',
		year: 2011,
		description:
			'A camera struck by lightning "comes alive", transforms into a Transformers-style robot, and chases a group of friends.',
		story: [
			'My most ambitious VFX project. They eventually defeat it by overexposing it — they shine all their lights directly at it and it overheats.',
			"Over 250 hours went into the post-production. I modeled the camera robot from scratch in 3D, animated the transformation, tracked it to live footage, integrated lighting, and added smoke. For the robot's POV shots, I built a camera mount that strapped to an RC car. We drove it during the chase scene so it could get the low, weaving angle that a human couldn't.",
		],
		media_key: '2011-03-01_exposure',
		width: 1920,
		height: 1080,
		duration: 414,
		chapter: { href: '/#animation', label: 'Animation & VFX' },
		stills: [
			{
				src: media('2011-03-01_exposure-camera_robot_chases_kevin.avif'),
				width: 480,
				height: 270,
				alt: 'The camera robot chasing Kevin down a street',
				caption: 'The robot runs Kevin down',
			},
			{
				src: media('2011-03-01_exposure-camera_robot_shoots_tape_with_3d_effect.avif'),
				width: 480,
				height: 270,
				alt: 'The camera robot firing a DV tape with a 3D bullet-time effect',
				caption: 'Bullet-time — a DV tape modeled in 3D, fired in slow motion',
			},
			{
				src: media(
					'2011-03-01_exposure-behind_the_scenes-brian_controls_rc_car_with_camera_mounted_for_robot_pov_shot.avif',
				),
				width: 480,
				height: 320,
				alt: 'Brian driving an RC car with a camera mounted on it',
				caption: 'Behind the scenes — a camera strapped to an RC car for the POV shots',
			},
		],
	},
	{
		slug: 'xyz-news-special-report',
		has_page: false,
		title: 'XYZ News Special Report',
		year: 2011,
		description: 'A 2011 XYZ News episode from the Animation & VFX chapter.',
		story: [],
		media_key: '2011-03-18_xyz_news_special_report',
		width: 1920,
		height: 1080,
		duration: 520,
		chapter: { href: '/#animation', label: 'Animation & VFX' },
	},
	{
		slug: 'ksms-block-party',
		has_page: false,
		title: 'KSMS Block Party',
		year: 2011,
		description: 'A live, SNL-style variety show in our school auditorium.',
		story: [
			'The senior-year finale, months in the making. We had a full audience, multi-camera coverage, a live band, and a custom motion-graphics package, with stand-up, improv, and pre-recorded sketches in between. It used everything KSMS had taught us, all in one night.',
		],
		media_key: '2011-04-14_ksms_block_party',
		width: 656,
		height: 480,
		duration: 3151,
		chapter: { href: '/extended-cut#festivals-ksms', label: 'Festivals & KSMS' },
	},
	{
		slug: 'this-is-ksms',
		has_page: false,
		title: 'This is KSMS',
		year: 2011,
		description:
			'A trick-shot commercial: a member of KSMS sinks a basketball from an absurd distance.',
		story: [
			'I made it to promote Block Party. (Yes, the make is a VFX trick.) It got people talking.',
		],
		media_key: '2011-04-14_this_is_ksms_basketball_shot',
		width: 656,
		height: 480,
		duration: 30,
		chapter: { href: '/extended-cut#festivals-ksms', label: 'Festivals & KSMS' },
	},
	{
		slug: 'block-party-trailer',
		has_page: false,
		title: 'Block Party trailer',
		year: 2011,
		description: 'The trailer for KSMS Block Party, the senior-year finale.',
		story: [],
		media_key: '2011-04-15_block_party_trailer',
		width: 656,
		height: 480,
		duration: 111,
		chapter: { href: '/extended-cut#festivals-ksms', label: 'Festivals & KSMS' },
	},
	{
		slug: 'long-time-no-see',
		has_page: true,
		title: 'Long Time No See',
		year: 2011,
		description:
			'A fish-out-of-water comedy about a guy meeting his foreign-raised long-lost brother.',
		story: [
			'Kevin and I were headed to different colleges, so we made what we thought was our last film together that summer. Lighter on effects, heavier on story. Our best storytelling at that point.',
		],
		media_key: '2011-08-28_long_time_no_see',
		width: 1920,
		height: 1080,
		duration: 789,
		chapter: { href: '/extended-cut#festivals-ksms', label: 'Festivals & KSMS' },
	},
	{
		slug: 'xyz-news-iprez',
		has_page: true,
		title: 'XYZ News · iPrez',
		year: 2011,
		description:
			'One fake news story: a new iPhone app for the U.S. president that gives him unlimited power.',
		story: [
			'The XYZ News bit, again. By 2011 our skills were "professional" enough that it could\'ve passed for a real Onion segment at the time. A 3D virtual newsroom set with actual jib-style camera moves. Proper green-screen lighting.',
			"This is, embarrassingly, still one of the funnier things I've ever made.",
		],
		media_key: '2011-08-28_xyz_news-iprez',
		width: 1920,
		height: 1080,
		duration: 197,
		chapter: { href: '/#animation', label: 'Animation & VFX' },
		stills: [
			{
				src: media('2011-08-28_xyz_news-iprez-camera_jib_shot_of_studio.avif'),
				width: 480,
				height: 270,
				alt: 'The 3D newsroom set on a jib move',
				caption: 'The 3D newsroom set, on a jib move',
			},
		],
	},
	{
		slug: 'facebook-in-real-life',
		has_page: false,
		title: 'Facebook in Real Life',
		year: 2012,
		description: 'What if Facebook was real life?',
		story: [
			'A short film I made to try a face-tracked graphics technique. A character starts college; everyone around him has a floating Facebook status above their head; people speak in social-media tone, "like" each other\'s comments out loud, etc.',
			'The shoot was an excuse to learn face tracking and HUD compositing. The script was an excuse for the shoot.',
		],
		media_key: '2012-04-27_facebook',
		width: 1920,
		height: 1080,
		duration: 281,
		chapter: { href: '/#college', label: 'College' },
	},
	{
		slug: 'bubbly-bros',
		has_page: false,
		title: 'Bubbly Bros',
		year: 2013,
		description: 'A rap song about two guys who love blowing bubbles.',
		story: [
			'For the show, Kevin and I wrote a song called "Bubbly Bros". It sounds like a constant innuendo. It is not. We\'re really just rapping about bubbles.',
			'We ran out of time to shoot a real music video, so we did a photo shoot, set it to the song, and called it done. It got cheers from a backyard. It belongs there.',
		],
		media_key: '2013-06-22_bubbly_bros',
		width: 1920,
		height: 1080,
		duration: 140,
		chapter: { href: '/extended-cut#spunksters', label: 'The Spunksters' },
	},
	{
		slug: 'power-rangers-iii-trailer',
		has_page: true,
		title: 'Power Rangers 360 III trailer',
		year: 2013,
		description:
			'An adult Kevin — the blue ranger from our childhood movies — has not let his glory days go.',
		story: [
			'For The Spunksters we also cut a fake trailer for a "Power Rangers III". The other rangers have grown up. They have kids. They have jobs. Kevin doesn\'t.',
			'The trailer ends with a gag where the words "in 3D" break the letterbox bars. It still kills me.',
		],
		media_key: '2013-06-22_power_rangers_iii_trailer',
		width: 1920,
		height: 1080,
		duration: 127,
		chapter: { href: '/extended-cut#spunksters', label: 'The Spunksters' },
		stills: [
			{
				src: media('2013-06-22_power_rangers_iii_trailer-logo_animation.avif'),
				width: 480,
				height: 270,
				alt: 'Power Rangers III logo animation',
			},
			{
				src: media(
					'2013-06-22_power_rangers_iii_trailer-kevin_visits_zordons_grave.avif',
				),
				width: 480,
				height: 270,
				alt: "Kevin visits Zordon's grave",
			},
		],
	},
	{
		slug: 'the-spunksters',
		has_page: true,
		title: 'The Spunksters',
		year: 2013,
		description:
			'An awards show, modeled after the Oscars, for ourselves and our films. Awards in every category. Speeches. Livestreamed.',
		story: [
			'By 2013, Kevin and I were two years into college in two different states. Hunky Spunky Productions, the version with our childhood in it, was over, and we both knew it. That deserved more than a quiet fade-out.',
			'So we came home that summer and sent it off the only way we knew how. It was hilarious sitting a few feet away from a live video feed of speeches projected to the size of a house (in the same backyard where the Power Rangers premieres had played).',
		],
		media_key: '2013-06-22_the_spunksters',
		width: 1920,
		height: 1080,
		duration: 2900,
		chapter: { href: '/#spunksters', label: 'The Spunksters' },
		stills: [
			{
				src: media(
					'2013-06-22_the_spunksters-live_show_behind_the_scenes_photos_01.avif',
				),
				width: 2048,
				height: 1365,
				alt: 'Behind the scenes at The Spunksters live show',
			},
			{
				src: media(
					'2013-06-22_the_spunksters-live_show_behind_the_scenes_photos_03.avif',
				),
				width: 2048,
				height: 1365,
				alt: 'Behind the scenes at The Spunksters live show',
			},
			{
				src: media(
					'2013-06-22_the_spunksters-live_show_behind_the_scenes_photos_04.avif',
				),
				width: 2048,
				height: 1365,
				alt: 'Behind the scenes at The Spunksters live show',
			},
		],
	},
	{
		slug: 'bear-bus-bash',
		has_page: false,
		title: 'Bear Bus Bash',
		year: 2013,
		description:
			'A Flash bus-driving game where you pick up MSU campus bus passengers, collect coins, and dodge other cars.',
		story: [
			'There are levels for each real MSU campus route, three drivers with different stats, and a real scoring + achievements system.',
			"Flash couldn't really do 3D in 2013, so I faked depth with scaled 2D sprites and crossfade swaps of the bus model from different angles. Clunky, but believable.",
		],
		media_key: '2013-12-02_bear_bus_bash_flash_game_screen_recording',
		width: 1920,
		height: 1080,
		duration: 292,
		chapter: { href: '/#college', label: 'College' },
		credits: [
			{ role: 'Hand-drawn art', name: 'A teammate' },
			{
				role: 'Programming, animation and most of the motion graphics',
				name: 'Brian Schwabauer',
			},
		],
	},
	{
		slug: 'pickvid',
		has_page: false,
		title: 'PickVid',
		year: 2014,
		description:
			"An app that stitches a group of friends' photos into a single hollywood-style movie trailer.",
		story: [
			'Another group project in the same class. Idea: a group of friends downloads the app and gets a prompt ("take a sad selfie", "take a picture of something funny"). Everyone uploads their photo to a shared S3 bucket. The app stitches all the photos into a single hollywood-style movie trailer with intense music and explosions — your friends as the cast. We shipped a working prototype.',
		],
		media_key: '2014-05-12_pickvid_promo_video',
		width: 1920,
		height: 1080,
		duration: 87,
		chapter: { href: '/#college', label: 'College' },
	},
	{
		slug: 'katie-bauers-breakup',
		has_page: true,
		title: "Katie Bauer's Breakup",
		year: 2014,
		description:
			"Directing-class group film. The character realizes she's inside a film and tries to escape it.",
		story: ['Boom mic crashes the frame on purpose.'],
		media_key: '2014-05-15_katie_bauers_breakup',
		width: 1920,
		height: 1080,
		duration: 1331,
		chapter: { href: '/#college', label: 'College' },
		credits: [{ role: 'Script supervisor, editor and VFX', name: 'Brian Schwabauer' }],
	},
	{
		slug: 'what-makes-us-human',
		has_page: true,
		title: 'What Makes Us Human',
		year: 2015,
		description: 'A short film about teleportation, identity, and what gets left behind.',
		story: [
			"Eve, a journalist, is forced to use a new teleporter in an emergency. The machine scans you, prints a copy at the other end, and destroys the original, which the public doesn't know. The power flickers mid-scan, and now there are two of her.",
			'If a perfect 1:1 copy of you exists, is the copy still "you"? What does this technology do to the meaning of being a person? The film doesn\'t try to answer it. We just wanted it to sit in your stomach for a while.',
		],
		media_key: '2014-06-04_what_makes_us_human',
		width: 1920,
		height: 818,
		duration: 899,
		chapter: { href: '/#senior-thesis', label: 'Senior Thesis' },
		stills: [
			{
				src: media(
					'2014-06-04_what_makes_us_human-villian_lectures_protagonist_in_high_tech_jail_cell.avif',
				),
				width: 480,
				height: 204,
				alt: 'The villain lectures the protagonist in a high-tech jail cell',
			},
			{
				src: media(
					'2014-06-04_what_makes_us_human-main_character_uses_futuristic_computer_hologram_ui_visual_effect.avif',
				),
				width: 480,
				height: 204,
				alt: 'The main character uses a futuristic hologram computer',
			},
			{
				src: media(
					'2014-06-04_what_makes_us_human-drone_show_of_telescan_building_visual_effect.avif',
				),
				width: 480,
				height: 204,
				alt: 'A drone shot of the Telescan building',
			},
		],
	},
	{
		slug: 'nice-to-meet-you',
		has_page: true,
		title: 'Nice to Meet You',
		year: 2014,
		description:
			"A guy chats up a girl on a park bench, not realizing she's on the phone.",
		story: [
			'The senior-thesis tech rehearsal: Canon RAW on a 5D mkIII with Magic Lantern firmware. Her half of the call happens to answer him perfectly. The title is the punchline.',
		],
		media_key: '2014-09-02_nice_to_meet_you',
		width: 1920,
		height: 818,
		duration: 97,
		chapter: { href: '/#college', label: 'College' },
	},
	{
		slug: 'one-up',
		has_page: false,
		title: 'One Up',
		year: 2014,
		description:
			'Cinematography-class short film. Two guys try to one-up each other to land the same job.',
		story: [
			"This film was really about practicing my lighting & camera skills. Of course, I couldn't help but to make the story a little silly.",
		],
		media_key: '2014-09-24_med_465-one_up',
		width: 1920,
		height: 1080,
		duration: 158,
		chapter: { href: '/#college', label: 'College' },
	},
	{
		slug: 'split-life',
		has_page: true,
		title: 'Split Life',
		year: 2015,
		description:
			'A 48-hour film shot as two unbroken takes, shown side-by-side in real time.',
		story: [
			"SATO 48 is the region's 48-hour film race: you're handed a genre, a prop, and a line of dialogue at kickoff, then get 48 sleepless hours to write, shoot, score, and cut a finished short. I wanted to do something nobody had done before.",
			"The protagonist leaves her house. Later, she comes back. A man hidden outside breaks in while she's gone. They turn out to know each other. The story is okay. The lighting is okay. The script is okay. But I did the thing I set out to do, which was: invent a new kind of edit.",
		],
		media_key: '2015-04-12_split_life-sato_48',
		width: 2534,
		height: 1080,
		duration: 246,
		chapter: { href: '/#split-life', label: 'College' },
	},
	{
		slug: 'legacy',
		has_page: true,
		title: 'Legacy',
		year: 2015,
		description:
			'A quiet 2-character short: a husband obsessed with his career, a wife who wants him home.',
		story: [
			'A short for my directing class. At the time, I was really obsessed with what it means to leave a legacy and this was my attempt to explore that concept.',
		],
		media_key: '2015-04-22_legacy',
		width: 1920,
		height: 818,
		duration: 176,
		chapter: { href: '/extended-cut#college', label: 'College' },
		credits: [{ role: 'Written, directed and shot by', name: 'Brian Schwabauer' }],
	},
	{
		slug: 'jordan-and-brian',
		has_page: false,
		title: 'Jordan & Brian',
		year: 2015,
		description:
			'Jordan and I got married in June 2015, and I cut our own highlight film.',
		story: [
			"I shot plenty of wedding films for other couples. The one I'm proudest of is the one I was standing in.",
		],
		media_key: '2015-06-27_jordan_and_brian_wedding-highlight_video',
		width: 1920,
		height: 818,
		duration: 441,
		chapter: { href: '/#wedding', label: 'Freelancer' },
	},
	{
		slug: 'demo-reel-2015',
		has_page: true,
		title: '2015 demo reel',
		year: 2015,
		description: 'Ten years of work. Ninety seconds.',
		story: [
			"By 2015 I had almost a decade behind me — short films, music videos, motion graphics, VFX, wedding films, brand work. This is the reel I cut from all of it. It's still the fastest way to see what these years actually looked like.",
		],
		media_key: '2015-08-24_brian_demo_reel_2015',
		width: 1920,
		height: 818,
		duration: 93,
		chapter: { href: '/#freelancer', label: 'Freelancer' },
	},
	{
		slug: 'the-ancient-movie-of-time',
		has_page: true,
		title: 'The Ancient Movie of TIME',
		year: 2026,
		description:
			"A soccer ball goes over the back fence and lands in a dragon's cave. A brother and sister pack their bags and go get it back.",
		story: [
			'Once a week I teach my kids something, and this time it was filmmaking. My son and I made the movie together. He plays the hero and tells the story, his sister brings the stapler, and their brother is the most fearsome dragon of all time.',
			"I've been building my own video editor, delightvideo, and this was its first real film. Claude did most of the editing and wrote the orchestral score. I gave notes until it was right.",
		],
		media_key: '2026-12-23_the_ancient_movie_of_time',
		width: 1912,
		height: 1080,
		duration: 337,
		chapter: { href: '/#the-ancient-movie-of-time', label: 'Now' },
		stills: [
			{
				src: media('2026-12-23_the_ancient_movie_of_time-before_the_big_kick.avif'),
				width: 1360,
				height: 768,
				alt: 'A soccer ball up close in the grass, with a boy standing far behind it, ready to kick',
				caption: 'Before the big kick',
			},
			{
				src: media('2026-12-23_the_ancient_movie_of_time-note_on_the_back_door.avif'),
				width: 1360,
				height: 768,
				alt: 'Two kids with backpacks walk away from a note on the back door that says "Gone on a dragon hunt. Be home by nap time."',
				caption: 'The note for Mom',
			},
			{
				src: media('2026-12-23_the_ancient_movie_of_time-the_dragon.avif'),
				width: 1360,
				height: 768,
				alt: 'A green dragon in front of a dark tunnel, with embers in the air',
				caption: 'The most fearsome dragon of all time',
			},
		],
	},
];

export const filmSrc = (film: Film) => `${MEDIA_BASE}/${film.media_key}/master.m3u8`;
export const filmPoster = (film: Film) => `${MEDIA_BASE}/${film.media_key}/poster.jpg`;
export const filmPosterSize = (film: Film) =>
	film.poster_size ?? [film.width, film.height];
/** The date in the media key, e.g. `2009-12-25`. */
export const filmUploadDate = (film: Film) => film.media_key.slice(0, 10);

/** The films with a page, in the order prev/next walks them: by year, then date. */
export const PAGE_FILMS = FILMS.filter((film) => film.has_page).toSorted(
	(a, b) => a.year - b.year || filmUploadDate(a).localeCompare(filmUploadDate(b)),
);

export function findPageFilm(slug: string) {
	return PAGE_FILMS.find((film) => film.slug === slug);
}

/** The films on either side of `slug` in PAGE_FILMS. */
export function pageFilmNeighbors(slug: string) {
	const i = PAGE_FILMS.findIndex((film) => film.slug === slug);
	return {
		prev: i > 0 ? PAGE_FILMS[i - 1] : undefined,
		next: i >= 0 && i < PAGE_FILMS.length - 1 ? PAGE_FILMS[i + 1] : undefined,
	};
}

/**
 * Media key → page slug, for films with a page only. The home page hands this
 * to its lightboxes so a playing film can link to its page.
 */
export function filmPageKeys(): Record<string, string> {
	return Object.fromEntries(PAGE_FILMS.map((film) => [film.media_key, film.slug]));
}
