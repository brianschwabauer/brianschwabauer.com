import type { KVNamespace } from '@cloudflare/workers-types';
import { create, insertMultiple, save, load } from '@orama/orama';
import type { ImageRecord } from '#lib/types/images.ts';
import { listAllPublished, type BlogPost, type BlogPostMeta } from './blog';
import { EMBEDDING_DIM } from './embeddings';
import {
	vectorIndexSchema,
	type SearchEntry,
	type SearchImage,
	type VectorSearchEntry,
} from '#lib/search.ts';
import { BOXY, GAMES } from '#lib/games/catalog.ts';
import { PAGE_FILMS, filmPoster } from './films';

const INDEX_KEY = '/index.json';
const VECTOR_INDEX_KEY = '/index-vectors.json';

/** The thumbnail of an uploaded image, as search results show it. */
export function searchImage(record: ImageRecord | null | undefined): SearchImage | null {
	if (!record) return null;
	const variant =
		record.variants.find((v) => v.name === 'thumbnail') ?? record.variants[0];
	const color = record.background_color;
	return {
		url: `/cdn/image/${record.path}/${variant?.name ?? 'default'}`,
		color: color ? `oklch(${color.l} ${color.c} ${color.h})` : null,
	};
}

function blogEntry(post: BlogPost | BlogPostMeta): SearchEntry {
	const body = 'contentText' in post && post.contentText ? post.contentText : '';
	return {
		type: 'blog',
		title: post.title,
		summary: post.summary ?? post.aiSummary ?? '',
		body,
		tags: post.tags,
		date: post.publishedAt ?? post.createdAt,
		url: `/blog/${post.slug}`,
		image: searchImage(post.featuredImage),
	};
}

const MEDIA_BASE = 'https://cdn.brianschwabauer.com/media';
const mediaImage = (name: string): SearchImage => ({
	url: `${MEDIA_BASE}/${name}`,
	color: null,
});
const plainImage = (url: string): SearchImage => ({ url, color: null });

/**
 * Marks the chapters that are still going (hero, Now); the build swaps in the
 * current time. Workers return 0 from a module-level Date.now().
 */
const NOW = 0;

/** PAGE_FILMS runs oldest to newest. */
const NEWEST_FILM = PAGE_FILMS[PAGE_FILMS.length - 1];

const HOME_SECTIONS: SearchEntry[] = [
	{
		type: 'page',
		title: 'Delivering Delight',
		summary:
			"Hi, I'm Brian Schwabauer. I've loved to make things — short films, Flash games, websites, products.",
		body: '',
		tags: ['About', 'Intro', 'Delivering Delight'],
		date: NOW,
		url: '/#hero',
		image: plainImage('/profile_picture2.webp'),
	},
	{
		type: 'page',
		title: 'Now',
		summary:
			'What I am building today: Show&Tour full-time, the delightstack toolkit, and the side projects — scrmbld.app, Boxy McSquares, markable.page, ForeverFamily, Aquillity, delightviewer, delightfile, DelightMail, ghtui, delight3d, delightvideo, delightmusic, DelightWrite, Video Curator.',
		body: '',
		tags: ['About', 'Current', 'Side Projects', 'delightstack'],
		date: NOW,
		url: '/#now',
		image: mediaImage(
			'2026-01-01_show_and_tour-dashboard_screenshot-dark_mode_project_page.avif',
		),
	},
	{
		type: 'page',
		title: 'Humble Beginnings',
		summary:
			'Two miniDV cameras, stuffed-animal actors, and my best friend Kevin. We called ourselves Hunky Spunky Productions.',
		body: '',
		tags: ['Film', '2006'],
		date: new Date('2006-01-01').getTime(),
		url: '/#humble-beginnings',
		image: mediaImage(
			'2006-11-27_the_fight_scene_ii-kevin_and_brian_fight_with_brooms_and_shovels_3.avif',
		),
	},
	{
		type: 'page',
		title: 'Green Screen',
		summary: 'Painting a wall green and learning compositing.',
		body: '',
		tags: ['Film', 'VFX', '2007'],
		date: new Date('2007-01-01').getTime(),
		url: '/#green-screen',
		image: mediaImage(
			'2007-08-09_xyz_news_episode_i-brian_gives_thumbs_up_while_floating_with_green_screen.avif',
		),
	},
	{
		type: 'page',
		title: 'Feature Length',
		summary:
			'Power Rangers 360 and its 64-minute sequel, premiered on bed sheets in the backyard.',
		body: '',
		tags: ['Film', 'Fan Film', '2008'],
		date: new Date('2008-01-01').getTime(),
		url: '/#feature-length',
		image: mediaImage(
			'2007-06-16_power_rangers_360-premiere-power_rangers_group_photo_1.jpg',
		),
	},
	{
		type: 'page',
		title: 'First Websites',
		summary:
			'A website for Hunky Spunky Productions: iWeb, then Dreamweaver, then Flash.',
		body: '',
		tags: ['Web', '2009'],
		date: new Date('2009-01-01').getTime(),
		url: '/#first-websites',
		image: mediaImage('2009-01-01_hunky_spunky_productions_website_scroll.avif'),
	},
	{
		type: 'page',
		title: 'Music Videos',
		summary: 'Shooting and editing music videos.',
		body: '',
		tags: ['Film', 'Music Video', '2009'],
		date: new Date('2009-01-01').getTime(),
		url: '/extended-cut#music-videos',
		image: mediaImage('2010-03-25_do_da_flava_g-whole_family_dances_in_back_yard.avif'),
	},
	{
		type: 'page',
		title: 'Animation & VFX',
		summary:
			'After Effects and 3D: Calamity, a stop-motion lego short, and Exposure, a camera that transforms into a robot.',
		body: '',
		tags: ['Film', 'Animation', 'VFX', '2010'],
		date: new Date('2010-01-01').getTime(),
		url: '/#animation',
		image: mediaImage(
			'2011-03-01_exposure-animated_on_transparent_background_camera_robot_transforms_from_camera_to_robot.avif',
		),
	},
	{
		type: 'page',
		title: 'Festivals & KSMS',
		summary:
			"Film festivals from 2008 to 2011, and KSMS, Shawnee Mission South High School's broadcast journalism program.",
		body: '',
		tags: ['Film', 'Festival', '2011'],
		date: new Date('2011-06-01').getTime(),
		url: '/#festivals-ksms',
		image: mediaImage('2011-04-14_this_is_ksms-basketball_trick_shot_with_vfx.avif'),
	},
	{
		type: 'page',
		title: 'The Spunksters',
		summary:
			'The Spunksters — an awards show for our own films, modeled after the Oscars and live-streamed.',
		body: '',
		tags: ['Film', '2013'],
		date: new Date('2013-01-01').getTime(),
		url: '/#spunksters',
		image: mediaImage('2013-06-22_the_spunksters-logo_animation.avif'),
	},
	{
		type: 'page',
		title: 'College',
		summary:
			'Electronic Arts at Missouri State: a 360° short film in 2014 and a 48-hour film shot as two unbroken takes.',
		body: '',
		tags: ['About', 'College', '2012'],
		date: new Date('2012-01-01').getTime(),
		url: '/#college',
		image: mediaImage(
			'2012-04-27_facebook_short_film-zolly_shot_of_main_character_falling_in_love.avif',
		),
	},
	{
		type: 'page',
		title: 'Senior Thesis: What Makes Us Human',
		summary:
			'Senior thesis film: a 15-minute short about teleportation, identity, and what gets left behind.',
		body: '',
		tags: ['Film', 'Thesis', '2015'],
		date: new Date('2015-01-01').getTime(),
		url: '/#senior-thesis',
		image: mediaImage(
			'2014-06-04_what_makes_us_human-main_character_stuck_in_high_tech_jail_cell_visual_effect.avif',
		),
	},
	{
		type: 'page',
		title: 'Freelancer',
		summary:
			'Freelancing full time: a 2015 demo reel, logo animations, Kickstarter videos, wedding films, and client sites.',
		body: '',
		tags: ['Work', 'Freelance', '2016'],
		date: new Date('2016-01-01').getTime(),
		url: '/#freelancer',
		image: mediaImage(
			'2015-08-24_brian_demo_reel_2015-logo_animation_over_sunset_timelapse.avif',
		),
	},
	{
		type: 'page',
		title: 'Entrepreneurship',
		summary:
			'Building products, not projects: Tower of the Americas, TapNotion, Engagement Grower, and Wyoti.',
		body: '',
		tags: ['Work', 'Startup', '2017'],
		date: new Date('2017-01-01').getTime(),
		url: '/#entrepreneurship',
		image: mediaImage('2016-01-01_tower_of_the_americas_panorama-little_planet.avif'),
	},
	{
		type: 'page',
		title: 'Show&Tour',
		summary:
			'Show&Tour, built with Josh: a project delivery platform for real estate photographers.',
		body: '',
		tags: ['Work', 'Showandtour', 'Startup', '2019'],
		date: new Date('2019-01-01').getTime(),
		url: '/#showandtour',
		image: mediaImage(
			'2026-01-01_show_and_tour-property_website_screenshot-prairievillageestate.avif',
		),
	},
	// The same story at full length: every scene the home page leaves out.
	{
		type: 'page',
		title: 'The Extended Cut',
		summary:
			'The whole story at full length: every film, gallery and deleted scene the home page leaves out.',
		body: '',
		tags: ['About', 'Film'],
		date: new Date('2006-01-01').getTime(),
		url: '/extended-cut',
		image: plainImage('/profile_picture2.webp'),
	},
	// Every game and rebuilt piece, listed at /games.
	{
		type: 'page',
		title: 'Games',
		summary: 'Every game and rebuilt piece in one list.',
		body: '',
		tags: ['Games'],
		date: new Date('2026-12-21').getTime(),
		url: '/games',
		image: plainImage('/games/boxy-mcsquares/og.jpg'),
	},
	// The Flash games, rebuilt to play at /games/<slug>.
	...GAMES.map((game): SearchEntry => ({
		type: 'page',
		title: game.title,
		summary: game.blurb,
		body: game.description,
		tags: ['Games', 'Flash', game.year],
		date: new Date(`${game.year}-01-01`).getTime(),
		url: `/games/${game.slug}`,
		image: plainImage(`/games/${game.slug}/og.jpg`),
	})),
	{
		type: 'page',
		title: BOXY.title,
		summary: BOXY.blurb,
		body: BOXY.description,
		tags: ['Games', BOXY.year],
		date: new Date('2026-12-21').getTime(),
		url: `/games/${BOXY.slug}`,
		image: plainImage(`/games/${BOXY.slug}/og.jpg`),
	},
	// Hall View, the school panorama viewer, rebuilt to run at /hall-view.
	{
		type: 'page',
		title: 'Hall View',
		summary:
			'Google Street View, but for our school: a 360° panorama at every hallway junction, and a floor plan to click a dot and stand there.',
		body: 'The KSMS Hall View panorama viewer from 2010, first built in Flash and QuickTime VR, rebuilt to run in the browser.',
		tags: ['KSMS', 'Panorama', 'Flash', '2010'],
		date: new Date('2010-08-18').getTime(),
		url: '/hall-view',
		image: plainImage('/hall-view/og.jpg'),
	},
	// The high school broadcasting class's Flash site, rebuilt at /ksms.
	{
		type: 'page',
		title: 'KSMS Central Command',
		summary:
			'The website I built in Flash for our high school broadcasting class, with an elevator ride for an intro and a wall of student videos.',
		body: 'The KSMS website from 2010, first built in Flash Catalyst, rebuilt to run in the browser. Shows, live broadcasts, Southapalooza and the RPS tournament.',
		tags: ['KSMS', 'Website', 'Flash', '2010'],
		date: new Date('2010-07-30').getTime(),
		url: '/ksms',
		image: plainImage('/ksms/og.jpg'),
	},
	// The movie-trailer party game, acted out at /pickvid.
	{
		type: 'page',
		title: 'PickVid',
		summary:
			'You and your friends each take silly pictures, and the app turns them into a movie trailer.',
		body: 'A demo of PickVid, a college group project from 2014: photo prompts, a shared pool of pictures, and a hollywood-style trailer with your friends as the cast.',
		tags: ['App', 'Phone', '2014'],
		date: new Date('2014-05-12').getTime(),
		url: '/pickvid',
		image: plainImage('/pickvid/og.jpg'),
	},
	// Every film with a page, listed at /films.
	{
		type: 'page',
		title: 'Films',
		summary: 'Every film with a page, newest first.',
		body: '',
		tags: ['Films'],
		date: new Date(`${NEWEST_FILM.year}-01-01`).getTime(),
		url: '/films',
		image: plainImage(filmPoster(NEWEST_FILM)),
	},
	// The films with their own page. Title and one line only, so the index
	// stays small; a search for the title is what has to land here.
	...PAGE_FILMS.map((film): SearchEntry => ({
		type: 'page',
		title: film.title,
		summary: film.description,
		body: '',
		tags: ['Film', String(film.year)],
		date: new Date(`${film.year}-01-01`).getTime(),
		url: `/films/${film.slug}`,
		image: plainImage(filmPoster(film)),
	})),
];

async function loadFullPosts(kv: KVNamespace): Promise<BlogPost[]> {
	const metas = await listAllPublished(kv);
	const fulls = await Promise.all(
		metas.map((m) => kv.get(`/blog/${m.slug}.json`, 'json') as Promise<BlogPost | null>),
	);
	return fulls.filter((p): p is BlogPost => p !== null);
}

/**
 * Fingerprint of HOME_SECTIONS, stored as the index's KV metadata. A deploy that
 * edits the list changes it, and the next read rebuilds the index, so nobody has
 * to remember a manual reindex.
 */
async function homeSectionsVersion() {
	const bytes = new TextEncoder().encode(JSON.stringify(HOME_SECTIONS));
	return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)).toHex();
}

type IndexMetadata = { home_version?: string };

async function buildIndex(kv: KVNamespace): Promise<string> {
	const posts = await loadFullPosts(kv);
	const now = Date.now();
	const entries: SearchEntry[] = [
		...posts.map(blogEntry),
		...HOME_SECTIONS.map((entry) =>
			entry.date === NOW ? { ...entry, date: now } : entry,
		),
	];
	return JSON.stringify(entries);
}

async function storeIndex(kv: KVNamespace, json: string) {
	const metadata: IndexMetadata = { home_version: await homeSectionsVersion() };
	await kv.put(INDEX_KEY, json, { metadata });
}

export async function rebuildIndex(kv: KVNamespace): Promise<void> {
	await storeIndex(kv, await buildIndex(kv));
}

export async function rebuildVectorIndex(kv: KVNamespace): Promise<void> {
	const db = create({ schema: vectorIndexSchema });
	const posts = await loadFullPosts(kv);
	const entries: VectorSearchEntry[] = posts
		.filter((p) => p.embedding && p.embedding.length === EMBEDDING_DIM)
		.map((p) => ({
			id: `blog:${p.slug}`,
			type: 'blog',
			title: p.title,
			summary: p.summary ?? p.aiSummary ?? '',
			tags: p.tags,
			date: p.publishedAt ?? p.createdAt,
			url: `/blog/${p.slug}`,
			embedding: p.embedding as number[],
			featuredImage: p.featuredImage ?? null,
		}));
	if (entries.length > 0) {
		await insertMultiple(db, entries as unknown as Record<string, unknown>[]);
	}
	await kv.put(VECTOR_INDEX_KEY, JSON.stringify(save(db)));
}

/**
 * The index this isolate rebuilt itself. KV can take up to a minute to show a
 * write at other locations, so until it does, a read that still finds the old
 * version serves this copy instead of rebuilding again.
 */
let rebuilt: { version: string; json: string; at: number } | null = null;
const KV_PROPAGATION_MS = 60_000;

/**
 * Every public search entry as a JSON array, the body of /index.json. Browsers
 * build their own keyword index from it. Rebuilt when it is missing or was built
 * from a different HOME_SECTIONS.
 */
export async function readPersistedIndex(kv: KVNamespace): Promise<string> {
	const [version, { value, metadata }] = await Promise.all([
		homeSectionsVersion(),
		kv.getWithMetadata<IndexMetadata>(INDEX_KEY),
	]);
	if (value && metadata?.home_version === version) return value;
	if (rebuilt?.version === version && Date.now() - rebuilt.at < KV_PROPAGATION_MS) {
		return rebuilt.json;
	}
	const json = await buildIndex(kv);
	rebuilt = { version, json, at: Date.now() };
	// KV allows one write a second per key, so a request rebuilding at the same
	// moment can lose the race. Its copy is identical; the reader still gets it.
	await storeIndex(kv, json).catch((e) => console.error('Index not stored', e));
	return json;
}

export async function readPersistedVectorIndex(kv: KVNamespace): Promise<string | null> {
	return kv.get(VECTOR_INDEX_KEY);
}

export function restoreVectorIndex(persisted: string) {
	const db = create({ schema: vectorIndexSchema });
	load(db, JSON.parse(persisted));
	return db;
}
