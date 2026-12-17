import type { KVNamespace } from '@cloudflare/workers-types';
import { create, insertMultiple, save, load } from '@orama/orama';
import { listAllPublished, type BlogPost, type BlogPostMeta } from './blog';
import { EMBEDDING_DIM } from './embeddings';
import {
	indexSchema,
	vectorIndexSchema,
	type SearchEntry,
	type VectorSearchEntry,
} from '#lib/search.ts';
import { GAMES } from '#lib/games/catalog.ts';
import { PAGE_FILMS, filmPoster } from './films';

const INDEX_KEY = '/index.json';
const VECTOR_INDEX_KEY = '/index-vectors.json';

function blogEntry(post: BlogPost | BlogPostMeta): SearchEntry {
	const body = 'contentText' in post && post.contentText ? post.contentText : '';
	return {
		id: `blog:${post.slug}`,
		type: 'blog',
		title: post.title,
		summary: post.summary ?? post.aiSummary ?? '',
		body,
		tags: post.tags,
		date: post.publishedAt ?? post.createdAt,
		url: `/blog/${post.slug}`,
		featuredImage: post.featuredImage ?? null,
	};
}

const MEDIA_BASE = 'https://cdn.brianschwabauer.com/media';
const mediaUrl = (name: string) => `${MEDIA_BASE}/${name}`;

/**
 * Marks the chapters that are still going (hero, Now); the build swaps in the
 * current time. Workers return 0 from a module-level Date.now().
 */
const NOW = 0;

const HOME_SECTIONS: SearchEntry[] = [
	{
		id: 'home:hero',
		type: 'home',
		title: 'Delivering Delight',
		summary:
			"Hi, I'm Brian Schwabauer. I've loved to make things — short films, Flash games, websites, products.",
		body: '',
		tags: ['About', 'Intro', 'Delivering Delight'],
		date: NOW,
		url: '/#hero',
		imageUrl: '/profile_picture2.webp',
	},
	{
		id: 'home:now',
		type: 'home',
		title: 'Now',
		summary:
			'What I am building today: Show&Tour full-time, the delightstack toolkit, and the side projects — scrmbld.app, markable.page, ghtui, delightviewer, Video Curator.',
		body: '',
		tags: ['About', 'Current', 'Side Projects', 'delightstack'],
		date: NOW,
		url: '/#now',
		imageUrl: mediaUrl(
			'2026-01-01_show_and_tour-dashboard_screenshot-dark_mode_project_page.avif',
		),
	},
	{
		id: 'home:humble-beginnings',
		type: 'home',
		title: 'Humble Beginnings',
		summary:
			'Two miniDV cameras, stuffed-animal actors, and my best friend Kevin. We called ourselves Hunky Spunky Productions.',
		body: '',
		tags: ['Film', '2006'],
		date: new Date('2006-01-01').getTime(),
		url: '/#humble-beginnings',
		imageUrl: mediaUrl(
			'2006-11-27_the_fight_scene_ii-kevin_and_brian_fight_with_brooms_and_shovels_3.avif',
		),
	},
	{
		id: 'home:green-screen',
		type: 'home',
		title: 'Green Screen',
		summary: 'Painting a wall green and learning compositing.',
		body: '',
		tags: ['Film', 'VFX', '2007'],
		date: new Date('2007-01-01').getTime(),
		url: '/#green-screen',
		imageUrl: mediaUrl(
			'2007-08-09_xyz_news_episode_i-brian_gives_thumbs_up_while_floating_with_green_screen.avif',
		),
	},
	{
		id: 'home:feature-length',
		type: 'home',
		title: 'Feature Length',
		summary:
			'Power Rangers 360 and its 64-minute sequel, premiered on bed sheets in the backyard.',
		body: '',
		tags: ['Film', 'Fan Film', '2008'],
		date: new Date('2008-01-01').getTime(),
		url: '/#feature-length',
		imageUrl: mediaUrl(
			'2007-06-16_power_rangers_360-premiere-power_rangers_group_photo_1.jpg',
		),
	},
	{
		id: 'home:first-websites',
		type: 'home',
		title: 'First Websites',
		summary:
			'A website for Hunky Spunky Productions: iWeb, then Dreamweaver, then Flash.',
		body: '',
		tags: ['Web', '2009'],
		date: new Date('2009-01-01').getTime(),
		url: '/#first-websites',
		imageUrl: mediaUrl('2009-01-01_hunky_spunky_productions_website_scroll.avif'),
	},
	{
		id: 'home:music-videos',
		type: 'home',
		title: 'Music Videos',
		summary: 'Shooting and editing music videos.',
		body: '',
		tags: ['Film', 'Music Video', '2009'],
		date: new Date('2009-01-01').getTime(),
		url: '/extended-cut#music-videos',
		imageUrl: mediaUrl('2010-03-25_do_da_flava_g-whole_family_dances_in_back_yard.avif'),
	},
	{
		id: 'home:animation',
		type: 'home',
		title: 'Animation & VFX',
		summary:
			'After Effects and 3D: Calamity, a stop-motion lego short, and Exposure, a camera that transforms into a robot.',
		body: '',
		tags: ['Film', 'Animation', 'VFX', '2010'],
		date: new Date('2010-01-01').getTime(),
		url: '/#animation',
		imageUrl: mediaUrl(
			'2011-03-01_exposure-animated_on_transparent_background_camera_robot_transforms_from_camera_to_robot.avif',
		),
	},
	{
		id: 'home:festivals-ksms',
		type: 'home',
		title: 'Festivals & KSMS',
		summary:
			"Film festivals from 2008 to 2011, and KSMS, Shawnee Mission South High School's broadcast journalism program.",
		body: '',
		tags: ['Film', 'Festival', '2011'],
		date: new Date('2011-06-01').getTime(),
		url: '/#festivals-ksms',
		imageUrl: mediaUrl('2011-04-14_this_is_ksms-basketball_trick_shot_with_vfx.avif'),
	},
	{
		id: 'home:spunksters',
		type: 'home',
		title: 'The Spunksters',
		summary:
			'The Spunksters — an awards show for our own films, modeled after the Oscars and live-streamed.',
		body: '',
		tags: ['Film', '2013'],
		date: new Date('2013-01-01').getTime(),
		url: '/#spunksters',
		imageUrl: mediaUrl('2013-06-22_the_spunksters-logo_animation.avif'),
	},
	{
		id: 'home:college',
		type: 'home',
		title: 'College',
		summary:
			'Electronic Arts at Missouri State: a 360° short film in 2014 and a 48-hour film shot as two unbroken takes.',
		body: '',
		tags: ['About', 'College', '2012'],
		date: new Date('2012-01-01').getTime(),
		url: '/#college',
		imageUrl: mediaUrl(
			'2012-04-27_facebook_short_film-zolly_shot_of_main_character_falling_in_love.avif',
		),
	},
	{
		id: 'home:senior-thesis',
		type: 'home',
		title: 'Senior Thesis: What Makes Us Human',
		summary:
			'Senior thesis film: a 15-minute short about teleportation, identity, and what gets left behind.',
		body: '',
		tags: ['Film', 'Thesis', '2015'],
		date: new Date('2015-01-01').getTime(),
		url: '/#senior-thesis',
		imageUrl: mediaUrl(
			'2014-06-04_what_makes_us_human-main_character_stuck_in_high_tech_jail_cell_visual_effect.avif',
		),
	},
	{
		id: 'home:freelancer',
		type: 'home',
		title: 'Freelancer',
		summary:
			'Freelancing full time: a 2015 demo reel, logo animations, Kickstarter videos, wedding films, and client sites.',
		body: '',
		tags: ['Work', 'Freelance', '2016'],
		date: new Date('2016-01-01').getTime(),
		url: '/#freelancer',
		imageUrl: mediaUrl(
			'2015-08-24_brian_demo_reel_2015-logo_animation_over_sunset_timelapse.avif',
		),
	},
	{
		id: 'home:entrepreneurship',
		type: 'home',
		title: 'Entrepreneurship',
		summary:
			'Building products, not projects: Tower of the Americas, TapNotion, Engagement Grower, and Wyoti.',
		body: '',
		tags: ['Work', 'Startup', '2017'],
		date: new Date('2017-01-01').getTime(),
		url: '/#entrepreneurship',
		imageUrl: mediaUrl('2016-01-01_tower_of_the_americas_panorama-little_planet.avif'),
	},
	{
		id: 'home:showandtour',
		type: 'home',
		title: 'Show&Tour',
		summary:
			'Show&Tour, built with Josh: a project delivery platform for real estate photographers.',
		body: '',
		tags: ['Work', 'Showandtour', 'Startup', '2019'],
		date: new Date('2019-01-01').getTime(),
		url: '/#showandtour',
		imageUrl: mediaUrl(
			'2026-01-01_show_and_tour-property_website_screenshot-prairievillageestate.avif',
		),
	},
	// The same story at full length: every scene the home page leaves out.
	{
		id: 'page:extended-cut',
		type: 'home',
		title: 'The Extended Cut',
		summary:
			'The whole story at full length: every film, gallery and deleted scene the home page leaves out.',
		body: '',
		tags: ['About', 'Film'],
		date: new Date('2006-01-01').getTime(),
		url: '/extended-cut',
		imageUrl: '/profile_picture2.webp',
	},
	// The Flash games, rebuilt to play at /games/<slug>.
	...GAMES.map((game): SearchEntry => ({
		id: `page:games/${game.slug}`,
		type: 'home',
		title: game.title,
		summary: game.blurb,
		body: game.description,
		tags: ['Games', 'Flash', game.year],
		date: new Date(`${game.year}-01-01`).getTime(),
		url: `/games/${game.slug}`,
		imageUrl: `/games/${game.slug}/og.jpg`,
	})),
	// Hall View, the school panorama viewer, rebuilt to run at /hall-view.
	{
		id: 'page:hall-view',
		type: 'home',
		title: 'Hall View',
		summary:
			'Google Street View, but for our school: a 360° panorama at every hallway junction, and a floor plan to click a dot and stand there.',
		body: 'The KSMS Hall View panorama viewer from 2010, first built in Flash and QuickTime VR, rebuilt to run in the browser.',
		tags: ['KSMS', 'Panorama', 'Flash', '2010'],
		date: new Date('2010-08-18').getTime(),
		url: '/hall-view',
		imageUrl: '/hall-view/og.jpg',
	},
	// The films with their own page. Title and one line only, so the index
	// stays small; a search for the title is what has to land here.
	...PAGE_FILMS.map((film): SearchEntry => ({
		id: `page:films/${film.slug}`,
		type: 'home',
		title: film.title,
		summary: film.description,
		body: '',
		tags: ['Film', String(film.year)],
		date: new Date(`${film.year}-01-01`).getTime(),
		url: `/films/${film.slug}`,
		imageUrl: filmPoster(film),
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
	const db = create({ schema: indexSchema });
	const posts = await loadFullPosts(kv);
	const now = Date.now();
	const entries: SearchEntry[] = [
		...posts.map(blogEntry),
		...HOME_SECTIONS.map((entry) =>
			entry.date === NOW ? { ...entry, date: now } : entry,
		),
	];
	await insertMultiple(db, entries as unknown as Record<string, unknown>[]);
	return JSON.stringify(save(db));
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
 * The persisted keyword index as JSON. Rebuilt when it is missing or was built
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
