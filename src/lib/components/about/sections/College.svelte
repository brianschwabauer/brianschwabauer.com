<script lang="ts">
	import { whenScrollRests } from '../scroll-rest.ts';
	import SectionShell from '../primitives/SectionShell.svelte';
	import YearMark from '../primitives/YearMark.svelte';
	import Reveal from '../primitives/Reveal.svelte';
	import FilmPageLink from '../primitives/FilmPageLink.svelte';
	import ArchiveFrame from '../primitives/ArchiveFrame.svelte';
	import PeekGallery from '../primitives/PeekGallery.svelte';
	import { Carousel, Video, type GalleryItem } from '@delightstack/components/media';
	import { fade } from 'svelte/transition';
	import { Modal, Portal } from '@delightstack/components';
	import { ripple } from '@delightstack/utilities';
	import { imgSrcset, upgradeGalleryItems } from '../media-variants';
	import LightboxGallery from '../primitives/LightboxGallery.svelte';
	import Shelf, { type ShelfItem } from '../primitives/Shelf.svelte';
	import ExtendedCutLink from '../primitives/ExtendedCutLink.svelte';
	import { isExtendedCut } from '../extendedCut.ts';

	// The Extended Cut shows every scene; the home page runs the shorter cut.
	const extended = isExtendedCut();

	const CDN = 'https://cdn.brianschwabauer.com/media/';

	// The archived NODE viewer opens in a dialog from a button under the rig
	// steps; the frame (and its iframe) only exists while the dialog is open.
	const uid = $props.id();
	const node_title_id = `${uid}-node-title`;
	let node_viewer_open = $state(false);
	let node_try_el = $state<HTMLButtonElement>();
	function photo(
		file: string,
		width: number,
		height: number,
		caption?: string,
	): GalleryItem {
		return {
			type: 'image',
			src: `${CDN}${file}`,
			width,
			height,
			...(caption ? { caption, alt: caption } : {}),
		};
	}

	// Every set photo from the Katie Bauer's Breakup shoot, keyed by shoot day.
	const KATIE_BAUER_BTS: GalleryItem[] = (
		[
			['2014-02-22', [['093913', 1536]]],
			[
				'2014-03-21',
				[
					['125906', 1536],
					['184420', 1536],
				],
			],
			[
				'2014-03-22',
				[
					['121746', 1536],
					['124155', 1536],
				],
			],
			[
				'2014-03-23',
				[
					['111947', 1536],
					['161416', 1536],
					['190043', 1536],
					['202421', 1536],
				],
			],
			[
				'2014-03-28',
				[
					['140346', 1536],
					['140431', 1536],
					['153200', 1536],
				],
			],
			[
				'2014-03-29',
				[
					['172611', 1536],
					['175106', 1536],
					['191231', 1536],
				],
			],
			['2014-03-30', [['155731', 1536]]],
		] as const
	).flatMap(([day, times]) =>
		times.map(([time, height]) =>
			photo(
				`${day}_med_562-katie_bauers_breakup_film-behind_the_scenes_set_photo_${time}.avif`,
				2048,
				height,
				"Katie Bauer's Breakup — on set",
			),
		),
	);

	// One camera roll for the whole era: class-project stillframes, every set
	// photo, and the college-years photos that don't appear anywhere else on the
	// page. Roughly chronological.
	const CAMERA_ROLL: GalleryItem[] = [
		photo(
			'2012-02-02_med_365-silent_film-character_looks_up_dramatically.avif',
			1080,
			608,
			'MED 365 — silent film',
		),
		photo(
			'2012-02-02_med_365-silent_film-character_throws_ball_against_wall.avif',
			1080,
			608,
			'MED 365 — silent film',
		),
		photo(
			'2012-04-12_med_365-chase_scene-character_hit_by_car.avif',
			1080,
			608,
			'MED 365 — chase scene',
		),
		photo(
			'2012-04-27_facebook_short_film-everyone_likes_a_post.avif',
			480,
			270,
			'Facebook in Real Life — everyone "likes" a post',
		),
		photo(
			'2012-05-10_med_365-complexity-character_drunkily_stumbles_out_of_bar.avif',
			1080,
			608,
			'MED 365 — Complexity',
		),
		photo(
			'2012-05-01_premier_studios_summer_internship-interns_group_photo.avif',
			2048,
			1375,
			'Premier Studios internship — the interns',
		),
		photo(
			'2012-06-24_premier_studios_summer_internship-target_video_shoot_behind_the_scenes_1.avif',
			2048,
			1536,
			'Premier Studios internship — Target shoot',
		),
		photo(
			'2012-06-24_premier_studios_summer_internship-target_video_shoot_behind_the_scenes_2.avif',
			2048,
			1536,
			'Premier Studios internship — Target shoot',
		),
		photo(
			'2012-06-24_premier_studios_summer_internship-target_video_shoot_behind_the_scenes_3.avif',
			2048,
			1536,
			'Premier Studios internship — Target shoot',
		),
		photo(
			'2012-07-12_premier_studios_summer_internship-green_screen_shoot_1.avif',
			2048,
			1536,
			'Premier Studios internship — green screen shoot',
		),
		photo(
			'2012-07-12_premier_studios_summer_internship-green_screen_shoot_2.avif',
			2048,
			1536,
			'Premier Studios internship — green screen shoot',
		),
		photo(
			'2012-08-01_premier_studios_summer_intership-flash_mob_shoot_group_photo.avif',
			1950,
			1309,
			'Premier Studios internship — flash mob shoot',
		),
		photo(
			'2012-11-09_live_life_green_festival_at_missouri_state_university-brian_holding_first_place_trophy.jpg',
			960,
			720,
			'First place at the Live Life Green festival',
		),
		photo(
			'2012-12-06_art_230_final-stop_action_animation_of_two_people_on_steps.avif',
			480,
			204,
			'ART 230 final — stop motion',
		),
		photo(
			'2013-09-17_video_shoot_behind_the_scenes-filming_dorm_talent_show.avif',
			2048,
			1536,
			'Filming the dorm talent show',
		),
		photo(
			'2013-10-29_ditch_the_pitch-short_film_snapshot-michael_in_silly_light_bulb_costume.jpg',
			1920,
			1080,
			'Ditch the Pitch',
		),
		...KATIE_BAUER_BTS,
		photo(
			'2014-03-06_art_300_project-node-360_short_film-behind_the_scenes_06.avif',
			2048,
			1536,
			'NODE — behind the scenes',
		),
		photo(
			'2014-04-10_art_300-project_3-behind_the_scenes-green_screen_1.avif',
			480,
			270,
			'ART 300 — Disturbance, green screen',
		),
		photo(
			'2014-04-10_art_300-project_3-behind_the_scenes-green_screen_2.avif',
			480,
			270,
			'ART 300 — Disturbance, green screen',
		),
		photo(
			'2014-04-10_art_300-project_3-behind_the_scenes-green_screen_3.avif',
			480,
			270,
			'ART 300 — Disturbance, green screen',
		),
		photo(
			'2014-04-10_art_300-project_3-disturbance-behind_the_scenes-green_screen_clip.avif',
			1080,
			608,
			'ART 300 — Disturbance, green screen',
		),
		photo(
			'2014-04-10_art_300-project_3-disturbance-stillframe_of_character_walking_in_hand_drawn_scene.avif',
			1920,
			1080,
			'ART 300 — Disturbance, finished shot',
		),
		photo(
			'2014-04-10_art_300-project_3-finished_vfx_shot_1.avif',
			480,
			270,
			'ART 300 — Disturbance, finished VFX',
		),
		photo(
			'2014-04-10_art_300-project_3-finished_vfx_shot_2.avif',
			480,
			270,
			'ART 300 — Disturbance, finished VFX',
		),
		photo(
			'2014-04-10_art_300-project_3-finished_vfx_shot_3.avif',
			480,
			270,
			'ART 300 — Disturbance, finished VFX',
		),
		photo('2014-05-03_brian_filming_news_anchor.jpg', 960, 720, 'Filming a news anchor'),
		photo(
			'2014-05-08_video_shoot_behind_the_scenes-green_screen_shoot_at_dorm.avif',
			2048,
			1536,
			'Green screen shoot at the dorm',
		),
		photo(
			'2014-05-15_art_300_final_project-glimpse-zach_laying_on_ground_green_screen_visual_effect.avif',
			480,
			270,
			'ART 300 final — Glimpse',
		),
		photo(
			'2014-05-15_art_300_final_project-glimpse-zach_walking_through_virtual_scene_visual_effect.avif',
			480,
			270,
			'ART 300 final — Glimpse',
		),
		photo(
			'2014-05-15_art_300_final_project-power_trip-character_summons_toothbrush_visual_effect.avif',
			480,
			270,
			'ART 300 final — Power Trip',
		),
		photo(
			'2014-06-16_video_shoot_behind_the_scenes-green_screen_shoot_of_music_video_at_church.avif',
			2048,
			1536,
			'Green screen music video shoot at church',
		),
		photo(
			'2014-09-15_med_465-one_up-behind_the_scenes_set_photo_01.jpg',
			2048,
			1366,
			'One Up — on set',
		),
		photo(
			'2014-09-15_med_465-one_up-behind_the_scenes_set_photo_02.jpg',
			2048,
			1366,
			'One Up — on set',
		),
		photo(
			'2014-09-15_med_465-one_up-behind_the_scenes_set_photo_03.avif',
			2048,
			1366,
			'One Up — on set',
		),
		photo(
			'2014-09-15_med_465-one_up-behind_the_scenes_set_photo_04.jpg',
			2048,
			1366,
			'One Up — on set',
		),
		photo(
			'2014-09-15_med_465-one_up-behind_the_scenes_set_photo_05.jpg',
			2048,
			1366,
			'One Up — on set',
		),
		photo(
			'2014-09-15_med_465-one_up-behind_the_scenes_set_photo_06.jpg',
			2048,
			1366,
			'One Up — on set',
		),
		photo(
			'2014-09-15_med_465-one_up-behind_the_scenes_set_photo_07.jpg',
			2048,
			1366,
			'One Up — on set',
		),
		photo(
			'2014-09-15_med_465-one_up-behind_the_scenes_set_photo_08.jpg',
			640,
			640,
			'One Up — on set',
		),
		photo(
			'2014-10-01_cinematography_class_film_shoot-behind_the_scenes_photo_1.avif',
			2048,
			1536,
			'Cinematography class shoot',
		),
		photo(
			'2014-10-01_cinematography_class_film_shoot-behind_the_scenes_photo_2.avif',
			2048,
			1536,
			'Cinematography class shoot',
		),
		photo(
			'2014-11-01_med_465_film_shoot-behind_the_scenes.avif',
			2048,
			1365,
			'MED 465 film shoot',
		),
		photo(
			'2015-04-12_split_life-sato_48-behind_the_scenes-film_poster.jpg',
			1167,
			1803,
			'Split Life — poster',
		),
		photo(
			'2015-04-14_kats_film_project-behind_the_scenes_set_photo_2.avif',
			960,
			720,
			"On set for Kat's film",
		),
		photo(
			'2015-05-15_missouri_state_university_graduation-brian_and_jordan_hold_diploma.avif',
			2048,
			1365,
			'Graduation day',
		),
	];

	// The finished frame first, then the rig that made it — the whole NODE
	// production in one slider, sitting where the still frame used to.
	const PANORAMA_SRC =
		'https://cdn.brianschwabauer.com/media/2014-03-18_art_300_project-node-360_short_film_panorama_equirectangular.avif';
	const nodeImages: GalleryItem[] = [
		{
			type: 'image',
			src: PANORAMA_SRC,
			width: 2048,
			height: 1024,
			caption: 'The stitched 360° panorama',
			alt: 'NODE — equirectangular panorama still',
			panorama: true,
		},
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2014-03-06_art_300_project-node-360_short_film-behind_the_scenes_01-four_go_pro_mount.avif',
			width: 2048,
			height: 1536,
			caption: 'The rig — four GoPros on a toothpaste box',
			alt: 'NODE behind the scenes — the four-GoPro mount',
		},
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2014-03-06_art_300_project-node-360_short_film-behind_the_scenes_03_four_gopro_mount_in_car.avif',
			width: 2048,
			height: 1536,
			caption: 'The rig riding in the car',
			alt: 'NODE behind the scenes — the four-GoPro mount in a car',
		},
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2014-03-06_art_300_project-node-360_short_film-behind_the_scenes_04.avif',
			width: 2048,
			height: 1536,
			caption: 'On location',
			alt: 'NODE behind the scenes — on location',
		},
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2014-03-06_art_300_project-node-360_short_film-behind_the_scenes_05-all_actors.avif',
			width: 2048,
			height: 1536,
			caption: 'The cast',
			alt: 'NODE behind the scenes — the whole cast',
		},
	];

	/*
	 * NODE's slider: the panorama first, as a 360 you drag to look around, then
	 * the behind-the-scenes photos. The Carousel leaves the panorama slide to its
	 * own drag, so that slide doesn't swipe; the thumbnails and arrows underneath
	 * are the way off it.
	 */
	const node_slides = upgradeGalleryItems(nodeImages, false);
	let node_carousel = $state<ReturnType<typeof Carousel>>();
	let node_index = $state(0);
	let node_gallery = $state<ReturnType<typeof LightboxGallery>>();
	/** Shows until the reader first drags the panorama. */
	let node_hint = $state(true);
	/*
	 * The panorama brings three.js and a 2048px texture with it, and every
	 * section mounts once the page is idle. So the slider only mounts once the
	 * stage comes near the screen; until then it holds a still of the panorama.
	 */
	let node_near = $state(false);

	function goNode(i: number) {
		const next = (i + nodeImages.length) % nodeImages.length;
		if (next === node_index) return;
		node_carousel?.goToSlide(
			next,
			next > node_index ? 'forwards' : 'backwards',
			'button',
		);
	}

	/*
	 * Pressing the panorama retires the hint. A tap on a photo opens it
	 * fullscreen, but a press that moved was a swipe, and the panorama only
	 * opens from the fullscreen button so a drag never throws it open.
	 */
	function nodeStage(el: HTMLElement) {
		let x = 0;
		let y = 0;
		const onControl = (e: Event) =>
			e.target instanceof Element && !!e.target.closest('button');
		const down = (e: PointerEvent) => {
			x = e.clientX;
			y = e.clientY;
			if (node_index === 0 && !onControl(e)) node_hint = false;
		};
		const click = (e: MouseEvent) => {
			if (node_index === 0 || onControl(e)) return;
			if (Math.hypot(e.clientX - x, e.clientY - y) > 6) return;
			node_gallery?.open(node_index, el);
		};
		el.addEventListener('pointerdown', down, { capture: true });
		el.addEventListener('click', click);
		let cancelWait = () => {};
		const near = new IntersectionObserver(
			(entries) => {
				if (!entries.some((entry) => entry.isIntersecting)) return;
				cancelWait = whenScrollRests(() => (node_near = true));
				near.disconnect();
			},
			{ rootMargin: '600px 0px' },
		);
		near.observe(el);
		return () => {
			el.removeEventListener('pointerdown', down, { capture: true });
			el.removeEventListener('click', click);
			near.disconnect();
			cancelWait();
		};
	}

	const sectionExtras: GalleryItem[] = [
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2014-03-18_art_300_project-node-360_short_film_panorama_equirectangular.avif',
			width: 2048,
			height: 1024,
			caption: 'NODE — equirectangular panorama still',
			alt: 'NODE — equirectangular panorama still',
		},
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2015-04-12_split_life-sato_48-film_snapshot_1.avif',
			width: 2048,
			height: 873,
			caption: 'Split Life — perspective A',
			alt: 'Split Life — perspective A',
		},
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2015-04-12_split_life-sato_48-film_snapshot_2.avif',
			width: 2048,
			height: 873,
			caption: 'Split Life — perspective B',
			alt: 'Split Life — perspective B',
		},
		{
			type: 'video',
			src: 'https://cdn.brianschwabauer.com/media/2015-04-12_split_life-sato_48/master.m3u8',
			poster:
				'https://cdn.brianschwabauer.com/media/2015-04-12_split_life-sato_48/poster.jpg',
			width: 2534,
			height: 1080,
			caption: 'Split Life (2015) — 48-hour dual-perspective oner',
			alt: 'Split Life (2015) — 48-hour dual-perspective oner',
		},
		{
			type: 'video',
			src: 'https://cdn.brianschwabauer.com/media/2015-04-22_legacy/master.m3u8',
			poster: 'https://cdn.brianschwabauer.com/media/2015-04-22_legacy/poster.jpg',
			width: 1920,
			height: 818,
			caption: 'Legacy (2015)',
			alt: 'Legacy (2015)',
		},
	];

	// The projects that left the main story. They sit in the shelf at the foot
	// of the section, with the copy they had here.
	const shelf_items: ShelfItem[] = [
		{
			id: 'facebook-in-real-life',
			title: 'Facebook in Real Life',
			year: '2012',
			kind: 'FILM',
			thumb: `${CDN}2012-04-27_facebook_short_film-zolly_shot_of_main_character_falling_in_love.avif`,
			thumb_alt: 'Facebook IRL — the dolly-zoom shot',
			video: `${CDN}2012-04-27_facebook/master.m3u8`,
			body: [
				'A short film I made to try a face-tracked graphics technique: what if Facebook was real life? A character starts college; everyone around him has a floating Facebook status above their head; people speak in social-media tone, "like" each other\'s comments out loud, etc.',
				'The shoot was an excuse to learn face tracking and HUD compositing. The script was an excuse for the shoot.',
			],
		},
		{
			id: 'bear-bus-bash',
			title: 'Bear Bus Bash',
			kind: 'GAME',
			thumb: `${CDN}2013-12-02_bear_bus_bash_flash_game_screen_recording-main_menu.avif`,
			thumb_alt: 'Bear Bus Bash — main menu',
			video: `${CDN}2013-12-02_bear_bus_bash_flash_game_screen_recording/master.m3u8`,
			images: [
				{
					src: `${CDN}2013-12-02_bear_bus_bash_flash_game_screen_recording-gameplay_clip.avif`,
					alt: 'Bear Bus Bash — gameplay',
					width: 1080,
					height: 608,
				},
			],
			body: [
				'A Flash bus-driving game where you pick up MSU campus bus passengers, collect coins, and dodge other cars. There are levels for each real MSU campus route, three drivers with different stats, and a real scoring + achievements system. A teammate hand-drew all the art. I did the programming, animation, and most of the motion graphics.',
				"Flash couldn't really do 3D in 2013, so I faked depth with scaled 2D sprites and crossfade swaps of the bus model from different angles. Clunky, but believable.",
			],
			link: { href: '/games/bear-bus-bash', label: 'Play Bear Bus Bash' },
		},
		{
			id: 'pickvid',
			title: 'PickVid',
			year: '2014',
			kind: 'APP',
			thumb: `${CDN}2014-05-12_pickvid_promo_video-demo_on_phone.avif`,
			thumb_alt: 'PickVid demo on a phone',
			video: `${CDN}2014-05-12_pickvid_promo_video/master.m3u8`,
			body: [
				'Another group project in the same class. Idea: a group of friends downloads the app and gets a prompt ("take a sad selfie", "take a picture of something funny"). Everyone uploads their photo to a shared S3 bucket. The app stitches all the photos into a single hollywood-style movie trailer with intense music and explosions — your friends as the cast. We shipped a working prototype.',
			],
			link: { href: '/pickvid', label: 'Try PickVid' },
		},
		{
			id: 'katie-bauers-breakup',
			title: "Katie Bauer's Breakup",
			year: '2014',
			kind: 'FILM',
			thumb: `${CDN}2014-05-15_katie_bauers_breakup/poster.jpg`,
			thumb_alt: "Katie Bauer's Breakup (2014)",
			video: `${CDN}2014-05-15_katie_bauers_breakup/master.m3u8`,
			body: [
				"Directing-class group film. I script-supervised, edited, and did the VFX. The character realizes she's inside a film and tries to escape it; boom mic crashes the frame on purpose.",
			],
		},
		{
			id: 'one-up',
			title: 'One Up',
			year: '2014',
			kind: 'FILM',
			thumb: `${CDN}2014-09-24_med_465-one_up/poster.jpg`,
			thumb_alt: 'One Up (2014)',
			video: `${CDN}2014-09-24_med_465-one_up/master.m3u8`,
			body: [
				"Cinematography-class short film. Two guys try to one-up each other to land the same job. This film was really about practicing my lighting & camera skills. Of course, I couldn't help but to make the story a little silly.",
			],
		},
		{
			id: 'nice-to-meet-you',
			title: 'Nice to Meet You',
			year: '2014',
			kind: 'FILM',
			thumb: `${CDN}2014-09-02_nice_to_meet_you/poster.jpg`,
			thumb_alt: 'Nice to Meet You (2014)',
			video: `${CDN}2014-09-02_nice_to_meet_you/master.m3u8`,
			body: [
				"The senior-thesis tech rehearsal: Canon RAW on a 5D mkIII with Magic Lantern firmware. A guy chats up a girl on a park bench, not realizing she's on the phone — and her half of the call happens to answer him perfectly. The title is the punchline.",
			],
		},
	];
</script>

<SectionShell id="college" year="2012" label="College" theme="college">
	<div class="container">
		<Reveal>
			<YearMark year="2012" subtitle="Missouri State · Electronic Arts" color="#7a4dff" />
		</Reveal>

		<div class="lockup">
			<Reveal>
				<div class="intro">
					<!-- No kicker: the year mark immediately above already reads
					     "Missouri State · Electronic Arts". -->
					<h2 class="title">
						Four years of <span class="grad">"go make something."</span>
					</h2>
					<!-- prettier-ignore -->
					<p class="lede">
						I majored in <strong>Electronic Arts</strong> — a multidisciplinary major
						covering video production, audio production, animation, and interactive design
						— with a minor in <strong>Computer Science</strong>. Pretty much the perfect
						match for a kid who'd been combining all of those things in his basement since
						he was eleven.
					</p>
				</div>
			</Reveal>
		</div>

		<div class="node-block">
			<Reveal>
				<div class="node-head">
					<span class="lab-tag">EXPERIMENTAL</span>
					<h3 class="sub">NODE — a 360° short film, in 2014</h3>
				</div>
			</Reveal>

			<Reveal variant="up" delay={100}>
				<!-- The story and the steps share the left column, so the text reads
				     top to bottom beside the slider instead of running wide above it. -->
				<div class="node-rig">
					<div class="rig-info">
						<!-- prettier-ignore -->
						<p class="node-intro">
							"Make something cool and impressive," our ART 300 professor said. So my
							group made a <strong>360-degree panoramic short film</strong>. In 2014. When
							you couldn't buy a 360 camera, when YouTube didn't support 360 video, when
							"360 rig" wasn't a thing you could rent.
						</p>
						<ol class="rig-steps">
							<li>Strap four GoPros to a square toothpaste box on a light stand.</li>
							<li>
								Start all four cameras. Clap loudly. Use the audio waveform to sync them
								all.
							</li>
							<li>
								Export each angle to PNG sequences. Photoshop's batch panorama-stitch each
								frame.
							</li>
							<li>
								Build a custom WebGL viewer (three.js) where a video plays on the inside
								of a 3D sphere.
							</li>
						</ol>
						<button
							type="button"
							class="node-try"
							bind:this={node_try_el}
							onclick={() => (node_viewer_open = true)}
							{@attach ripple()}>
							Try the original 360 viewer
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" />
							</svg>
						</button>
					</div>
					<div class="node-gallery">
						<div class="node-stage" {@attach nodeStage}>
							{#if node_near}
								<Carousel
									bind:this={node_carousel}
									bind:slide={node_index}
									inline
									dismissable={false}
									fit="cover"
									items={node_slides}
									style="touch-action: pan-y" />
							{:else}
								<img
									class="stage-still"
									src={PANORAMA_SRC}
									srcset={imgSrcset(PANORAMA_SRC)}
									sizes="(min-width: 769px) 50vw, 100vw"
									alt="" />
							{/if}
							{#if node_index === 0 && node_hint}
								<div
									class="drag-hint"
									aria-hidden="true"
									transition:fade={{ duration: 200 }}>
									<span class="drag-track"><span class="drag-dot"></span></span>
									Drag to look around
								</div>
							{/if}
							<button
								type="button"
								class="stage-expand"
								aria-label="View fullscreen"
								onclick={(e) => node_gallery?.open(node_index, e.currentTarget)}
								{@attach ripple()}>
								<svg viewBox="0 0 24 24" aria-hidden="true">
									<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" />
								</svg>
							</button>
						</div>
						<div class="node-thumbs">
							<button
								type="button"
								class="node-step"
								aria-label="Previous picture"
								onclick={() => goNode(node_index - 1)}
								{@attach ripple()}>
								<svg viewBox="0 0 24 24" aria-hidden="true">
									<path d="M15 5l-7 7 7 7" />
								</svg>
							</button>
							{#each nodeImages as item, i (i)}
								{#if typeof item === 'object' && item.src}
									<button
										type="button"
										class="node-thumb"
										class:active={i === node_index}
										aria-label={item.caption}
										aria-current={i === node_index ? 'true' : undefined}
										onclick={() => goNode(i)}
										{@attach ripple()}>
										<img
											src={item.src}
											srcset={imgSrcset(item.src)}
											sizes="96px"
											alt=""
											loading="lazy" />
										{#if item.panorama}<span class="badge">360°</span>{/if}
									</button>
								{/if}
							{/each}
							<button
								type="button"
								class="node-step"
								aria-label="Next picture"
								onclick={() => goNode(node_index + 1)}
								{@attach ripple()}>
								<svg viewBox="0 0 24 24" aria-hidden="true">
									<path d="M9 5l7 7-7 7" />
								</svg>
							</button>
						</div>
					</div>
				</div>
			</Reveal>
		</div>

		<!-- Split Life borrows the film's own grammar: the synopsis plays as two
		     screens on a hard seam, the 2.35:1 frame runs full bleed, and the
		     production notes are set as the cue sheet that ran the shoot. -->
		<div class="split-life" id="split-life">
			<Reveal>
				<div class="split-head">
					<div class="title-row">
						<h3 class="sub">Split Life — a 48-hour film, in stereo (2015)</h3>
						<FilmPageLink media_key="2015-04-12_split_life-sato_48" title="Split Life" />
					</div>
					<p>
						<strong>SATO 48</strong>
						is the region's 48-hour film race: you're handed a genre, a prop, and a line of
						dialogue at kickoff, then get 48 sleepless hours to write, shoot, score, and cut
						a finished short. I wanted to do something nobody had done before. So I made
						<strong>
							a film shot as two unbroken takes, shown side-by-side in real time.
						</strong>
					</p>
				</div>
			</Reveal>

			<!-- The synopsis staged the way the film is: both screens at once. -->
			<Reveal variant="up" delay={100}>
				<div class="screens">
					<article class="screen">
						<div class="screen-label">PERSPECTIVE A</div>
						<p>The protagonist leaves her house. Later, she comes back.</p>
					</article>
					<article class="screen">
						<div class="screen-label">PERSPECTIVE B</div>
						<p>A man hidden outside breaks in while she's gone.</p>
					</article>
					<p class="convergence">They turn out to know each other. It ends.</p>
				</div>
			</Reveal>

			<!-- No stills: the poster already IS the split screen, so a pair of
			     stillframes above it only said the same thing twice. -->
			<Reveal variant="up" delay={150}>
				<div class="film-strip">
					<Video
						src="https://cdn.brianschwabauer.com/media/2015-04-12_split_life-sato_48/master.m3u8"
						poster="https://cdn.brianschwabauer.com/media/2015-04-12_split_life-sato_48/poster.jpg"
						title="Split Life (2015) — 48-hour dual-perspective oner"
						aspect_ratio="2534 / 1080"
						preload="none" />
				</div>
			</Reveal>

			<Reveal variant="up">
				<div class="cue-sheet" id="cue-sheet">
					<div class="strip-eyebrow">THE CUE SHEET — HOW TWO ONERS STAYED IN SYNC</div>
					<div class="cue-row">
						<div class="cue-key">SYNC</div>
						<div class="cue-body">
							<p>
								To make the two shots line up frame-perfect over multiple minutes, I built
								a master spreadsheet of every event in the film with exact timecodes —
								then recorded my own voice giving every cue at those exact timecodes:
							</p>
							<p class="cue-call">"3, 2, 1, open the door"</p>
							<p>
								…and blasted that audio through the house during filming, so every actor
								and operator knew exactly what should be happening at every moment.
							</p>
						</div>
					</div>
					<div class="cue-row">
						<div class="cue-key">SET</div>
						<div class="cue-body">
							<p>
								The actors had to be at exact locations at exact times — plus a handful of
								hidden cuts I knew I'd have to fix later.
							</p>
						</div>
					</div>
					<div class="cue-row">
						<div class="cue-key">POST</div>
						<div class="cue-body">
							<p>
								The hidden cuts fixed in VFX. The score written myself, late at night, on
								the deadline. Every trace of the cue audio replaced.
							</p>
						</div>
					</div>
				</div>
			</Reveal>

			<Reveal>
				<p class="split-close">
					The story, lighting, and script are all just okay. But I'm still proud of it,
					because I did the thing I set out to do: <em>invent a new kind of edit.</em>
				</p>
			</Reveal>
		</div>

		{#if extended}
			<!-- Lifted out of the old class-project list: the copy beside its film,
			     no card. -->
			<Reveal>
				<div class="legacy">
					<div class="legacy-copy">
						<div class="title-row">
							<h3 class="sub">
								Legacy <span class="film-year">2015</span>
							</h3>
							<FilmPageLink media_key="2015-04-22_legacy" title="Legacy" />
						</div>
						<p>
							A quiet 2-character short for my directing class that I wrote/directed/shot.
							A husband obsessed with his career, a wife who wants him home. At the time,
							I was really obsessed with what it means to leave a legacy and this was my
							attempt to explore that concept.
						</p>
					</div>
					<div class="legacy-film">
						<Video
							src="https://cdn.brianschwabauer.com/media/2015-04-22_legacy/master.m3u8"
							poster="https://cdn.brianschwabauer.com/media/2015-04-22_legacy/poster.jpg"
							title="Legacy (2015)"
							aspect_ratio="1920 / 818"
							preload="none" />
					</div>
				</div>
			</Reveal>

			<Reveal variant="up">
				<div class="strip">
					<div class="strip-eyebrow bleed-head">ON SET · 2012–2015</div>
					<div class="gallery-bleed">
						<PeekGallery
							key="college-camera-roll"
							items={CAMERA_ROLL}
							peek={18}
							display="masonry"
							size="0" />
					</div>
				</div>
			</Reveal>
		{/if}

		<Shelf label="Also from college" items={shelf_items} accent="#7a4dff" />
		<ExtendedCutLink section="college" year="2012" color="#7a4dff" />
	</div>

	<LightboxGallery key="college" items={sectionExtras} autoplay_video />
	<LightboxGallery bind:this={node_gallery} key="college-node" items={nodeImages} />
</SectionShell>

<!-- Portaled to <body>: in place, the fixed-position modal would be captured
     by the section's transformed/isolated ancestors (see ArchiveFrame). -->
<Portal>
	<Modal
		bind:open={node_viewer_open}
		transition_target={node_try_el}
		disable_close_icon
		width="min(1200px, 100vw - 2rem)"
		class="node-modal"
		aria-labelledby={node_title_id}>
		<div class="node-dialog">
			<div class="node-dialog-head">
				<h2 id={node_title_id}>NODE — the original 360 viewer</h2>
				<button
					type="button"
					class="node-close"
					aria-label="Close"
					onclick={() => (node_viewer_open = false)}
					{@attach ripple()}>
					<svg viewBox="0 0 24 24" aria-hidden="true">
						<path d="M6 6l12 12M18 6L6 18" />
					</svg>
				</button>
			</div>
			<div class="node-frame">
				<ArchiveFrame
					src="https://cdn.brianschwabauer.com/site/node/index.html"
					host="brianschwabauer.com/node"
					title="NODE — the WebGL 360 player I built (2014)"
					ratio="16 / 10"
					label="Try the original 360 viewer"
					autoload />
			</div>
		</div>
	</Modal>
</Portal>

<style>
	/* The violet was there already but only as a 10%-opacity hint over black. It
	   is now the actual colour of the room. */
	:global([data-theme='college']) {
		background:
			radial-gradient(
				ellipse 115% 70% at 50% 0%,
				oklch(0.38 0.13 292 / 0.5),
				transparent 62%
			),
			linear-gradient(
				180deg,
				oklch(0.19 0.075 288),
				oklch(0.245 0.1 285) 50%,
				oklch(0.155 0.07 292)
			);
		color: #ece8ff;
	}
	.container {
		max-width: 80rem;
		margin: 0 auto;
		padding: 0 clamp(1rem, 3vw, 2rem);
		position: relative;
		z-index: 1;

		/* #7a4dff is the section's violet, but at ~L 0.54 it only manages about
		   2.4:1 against the room's dark ground — fine as a surface (.lab-tag),
		   too dim as ink. Text derives lifted tints from it instead: labels get
		   the most light (they're small), inline strongs a bit less so they
		   still read as saturated emphasis. */
		--violet-label: oklch(from #7a4dff 0.78 calc(c * 0.72) h);
		--violet-strong: oklch(from #7a4dff 0.7 calc(c * 0.88) h);
	}
	.lockup {
		margin-bottom: 4rem;
		@media (max-width: 768px) {
			margin-bottom: 2rem;
		}
	}
	.title {
		font-size: clamp(2.4rem, 7vw, 5rem);
		font-weight: 900;
		line-height: 1;
		letter-spacing: -0.03em;
		margin: 0 0 1rem;
	}
	.grad {
		color: oklch(from #ff5fb3 0.82 calc(c * 0.9) h);
		/* The quotation is a unit — it starts its own line rather than being
		   broken across one wherever it happens to run out of room. */
		display: block;
	}
	.lede {
		font-size: clamp(1.05rem, 1.5vw, 1.2rem);
		line-height: 1.6;
		max-width: 44rem;
	}
	.lede strong {
		color: var(--violet-strong);
	}
	/* Title and lede side by side rather than stacked — the third section in a
	   row to open with the same left-column block starts to read as a template
	   rather than as a chapter. */
	.intro {
		display: grid;
		gap: 1.25rem clamp(2rem, 5vw, 4.5rem);
	}
	@media (min-width: 900px) {
		.intro {
			/*
			 * Set smaller in the split layout than it would be full-bleed, because
			 * the heading has a column rather than the page to run in. At 5rem the
			 * quotation was 782px against a 612px column, so it broke as `…of "go /
			 * make / something."` — a one-word line in the middle of a heading.
			 * 3.75rem lands it at ~597px: two lines, the lead-in and then the quote
			 * whole. Held in a variable because the optical alignment below needs
			 * to know it.
			 */
			--title-fs: clamp(2.2rem, 4.2vw, 3.75rem);

			grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
			align-items: start;
		}
		.title {
			font-size: var(--title-fs);
		}
		/*
		 * Line the two columns up by their *ink*, not their boxes. Equal box tops
		 * leave them 11px apart: Merriweather's natural line box is 1.257em, so a
		 * heading at line-height 1 has negative half-leading and its caps start
		 * ~0.133em above the box, while the copy at 1.6 starts ~0.156em below its
		 * own. Take the difference off the copy — expressed in ems of each side's
		 * type, so it holds as both clamps move.
		 */
		.lede {
			margin-top: calc(-0.133 * var(--title-fs) - 0.156em);
		}
	}

	.strip {
		margin: 4rem 0;
	}
	.strip-eyebrow {
		font-family: var(--font-mono);
		font-size: 0.72rem;
		letter-spacing: 0.32em;
		color: var(--violet-label);
		margin-bottom: 0.8rem;
		@media (max-width: 768px) {
			letter-spacing: 0;
		}
	}

	.node-block {
		margin: 5rem 0;
		@media (max-width: 768px) {
			margin: 3rem 0;
		}
	}
	.sub {
		font-size: clamp(1.5rem, 2.6vw, 2.1rem);
		font-weight: 800;
		margin: 0 0 0.6rem;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.7rem;
	}

	/* Above the title, not beside it: it labels the whole project, so it reads
	   as a kicker rather than as another word in the headline. */
	.lab-tag {
		display: inline-block;
		margin-bottom: 0.55rem;
		font-family: var(--font-mono);
		font-size: 0.65rem;
		letter-spacing: 0.2em;
		padding: 0.15rem 0.55rem;
		border-radius: 4px;
		background: #7a4dff;
		color: #fff;
		font-weight: 700;
	}
	.node-head {
		max-width: 56rem;
	}
	.node-intro {
		line-height: 1.6;
		margin: 0 0 1rem;

		strong {
			color: var(--violet-strong);
		}
	}
	.node-rig {
		display: grid;
		grid-template-columns: 1fr 1.4fr;
		gap: clamp(1.5rem, 4vw, 3rem);
		align-items: start;
		margin: 1rem 0 2rem;
	}
	@media (max-width: 768px) {
		.node-rig {
			grid-template-columns: 1fr;
		}
	}
	.rig-steps {
		padding-left: 1.2rem;
		line-height: 1.65;
	}
	.rig-steps li {
		margin-bottom: 0.4rem;
	}
	/* A grid item's default `min-width: auto` lets the carousel's own content
	   set the column's floor and push the layout wider than its track. */
	.node-gallery {
		min-width: 0;
		display: grid;
		gap: 0.7rem;
	}
	/* 2:1, the panorama's own shape. The photos are 4:3 and crop to their
	   middle, which keeps every subject in frame. */
	.node-stage {
		position: relative;
		aspect-ratio: 2 / 1;
		overflow: hidden;
		border-radius: 12px;
		background: #000;
		box-shadow:
			0 10px 30px rgba(0, 0, 0, 0.35),
			0 2px 6px rgba(0, 0, 0, 0.25);

		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: 24px;
		}
	}
	.stage-still {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	/* Until the first drag: a dot swaying along a short track, the gesture
	   itself, over the bottom of the panorama. */
	.drag-hint {
		position: absolute;
		left: 50%;
		bottom: 0.8rem;
		z-index: 2;
		display: flex;
		align-items: center;
		gap: 0.65rem;
		translate: -50% 0;
		padding: 0.45rem 0.85rem;
		border-radius: 999px;
		background: rgba(10, 6, 24, 0.6);
		backdrop-filter: blur(6px);
		color: #fff;
		font-family: var(--font-mono);
		font-size: 0.7rem;
		letter-spacing: 0.06em;
		white-space: nowrap;
		pointer-events: none;
	}
	.drag-track {
		position: relative;
		width: 2.4rem;
		height: 2px;
		border-radius: 1px;
		background: rgba(255, 255, 255, 0.35);
	}
	.drag-dot {
		position: absolute;
		top: 50%;
		left: 50%;
		width: 10px;
		height: 10px;
		margin: -5px 0 0 -5px;
		border-radius: 50%;
		background: #fff;
		animation: drag-sway 1.4s cubic-bezier(0.45, 0, 0.55, 1) infinite alternate;
	}
	@keyframes drag-sway {
		from {
			transform: translateX(-1rem);
		}
		to {
			transform: translateX(1rem);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.drag-dot {
			animation: none;
		}
	}
	.stage-expand,
	.node-step {
		position: relative;
		display: grid;
		place-items: center;
		flex: none;
		width: 32px;
		height: 32px;
		margin: 0;
		padding: 0;
		overflow: hidden;
		border: 1px solid rgba(255, 255, 255, 0.16);
		border-radius: 50%;
		background: rgba(10, 6, 24, 0.55);
		color: rgba(255, 255, 255, 0.85);
		cursor: pointer;
		transition:
			background-color 300ms ease,
			border-color 300ms ease,
			color 300ms ease,
			scale 160ms ease;

		svg {
			width: 16px;
			height: 16px;
			fill: none;
			stroke: currentColor;
			stroke-width: 2;
			stroke-linecap: round;
			stroke-linejoin: round;
		}
		&:hover {
			transition-duration: 0s;
			background: oklch(from #7a4dff l c h / 0.75);
			border-color: rgba(255, 255, 255, 0.32);
			color: #fff;
		}
		&:active {
			transition: scale 0s;
			scale: 0.92;
		}
		&:focus-visible {
			outline: 2px solid var(--violet-label);
			outline-offset: 2px;
		}
	}
	.stage-expand {
		position: absolute;
		top: 0.6rem;
		right: 0.6rem;
		z-index: 2;
		backdrop-filter: blur(6px);

		svg {
			width: 14px;
			height: 14px;
		}
	}
	.node-thumbs {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.4rem;
	}
	.node-thumb {
		position: relative;
		flex: 1 1 0;
		min-width: 0;
		max-width: 5.5rem;
		aspect-ratio: 4 / 3;
		margin: 0;
		padding: 0;
		overflow: hidden;
		border: 0;
		border-radius: 6px;
		background: #000;
		opacity: 0.5;
		outline: 2px solid transparent;
		outline-offset: 2px;
		cursor: pointer;
		transition:
			opacity 250ms ease,
			outline-color 250ms ease,
			scale 160ms ease;

		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: 12px;
		}
		img {
			display: block;
			width: 100%;
			height: 100%;
			object-fit: cover;
		}
		&:hover {
			transition-duration: 0s;
			opacity: 0.85;
		}
		&:active {
			transition: scale 0s;
			scale: 0.95;
		}
		&.active {
			opacity: 1;
			outline-color: var(--violet-label);
		}
		&:focus-visible {
			outline-color: #fff;
		}
	}
	.badge {
		position: absolute;
		left: 3px;
		bottom: 3px;
		padding: 0.05rem 0.3rem;
		border-radius: 4px;
		background: rgba(0, 0, 0, 0.65);
		color: #fff;
		font-family: var(--font-mono);
		font-size: 0.55rem;
		letter-spacing: 0.04em;
	}
	/* Opens the archived viewer in a dialog: a compact outlined button in the
	   section's violet, under the steps it caps off. */
	.node-try {
		--violet: #7a4dff;
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: 0.6rem;
		margin-top: 1.1rem;
		padding: 0.6rem 0.95rem;
		overflow: hidden;
		border: 1px solid oklch(from var(--violet) 0.68 c h / 0.6);
		border-radius: 10px;
		background: oklch(from var(--violet) l c h / 0.1);
		color: var(--violet-label);
		font-family: var(--font-mono);
		font-size: 0.78rem;
		letter-spacing: 0.06em;
		cursor: pointer;
		transition:
			background-color 250ms ease,
			border-color 250ms ease,
			color 250ms ease,
			translate 150ms ease;

		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: 20px;
		}
		svg {
			width: 15px;
			height: 15px;
			flex: none;
			fill: none;
			stroke: currentColor;
			stroke-width: 2;
			stroke-linecap: round;
			stroke-linejoin: round;
		}
		&:hover {
			transition-duration: 0s; /* instant on hover-in; animates on hover-out */
			background-color: oklch(from var(--violet) l c h / 0.22);
			border-color: oklch(from var(--violet) 0.76 c h);
			color: #fff;
		}
		&:active {
			translate: 0 1px;
		}
		&:focus-visible {
			outline: 2px solid var(--violet-label);
			outline-offset: 2px;
		}
		@media (prefers-reduced-motion: reduce) {
			transition-property: background-color, border-color, color;
			&:active {
				translate: none;
			}
		}
	}

	.split-life {
		margin: 8rem 0 10rem;
		@media (max-width: 768px) {
			margin: 5rem 0 5rem;
		}
	}
	.split-head {
		width: 100vw;
		margin-inline: calc(50% - 50vw);
		padding-inline: clamp(1rem, 3vw, 2rem);
		box-sizing: border-box;
		h3 {
			max-width: 56rem;
		}
		p {
			line-height: 1.65;
			max-width: 56rem;
		}
	}

	/* The synopsis staged the way the film plays: two screens running at the
	   same time, divided by the seam, breaking out to the full viewport (same
	   breakout as .gallery-bleed) like a frame of the film itself. */
	.screens {
		width: 100vw;
		margin-inline: calc(50% - 50vw);
		padding-inline: clamp(1rem, 3vw, 2rem);
		box-sizing: border-box;
		margin-top: 2rem;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	.screen {
		background: oklch(0.14 0.05 290 / 0.6);
		padding: clamp(1.5rem, 3.5vw, 2.75rem) clamp(1.25rem, 4vw, 3.5rem);
		display: grid;
		gap: 0.7rem;
		align-content: center;
		justify-items: center;
		text-align: center;
		min-height: clamp(8rem, 15vw, 12rem);
	}
	/* The seam. */
	.screen + .screen {
		border-left: 2px solid oklch(0.92 0.02 290 / 0.4);
	}
	.screen-label {
		font-family: var(--font-mono);
		font-size: 0.65rem;
		letter-spacing: 0.3em;
		color: var(--violet-label);
	}
	.screen p {
		font-size: clamp(1.02rem, 1.5vw, 1.2rem);
		line-height: 1.55;
		max-width: 38rem;
		margin: 0;
	}
	.convergence {
		grid-column: 1 / -1;
		text-align: center;
		margin-top: 1.1rem;
		font-style: italic;
		opacity: 0.85;
	}

	/* The 2.35:1 frame gets the whole viewport — it's the section's hero. */
	.film-strip {
		width: 100vw;
		margin-inline: calc(50% - 50vw);
		padding-inline: clamp(1rem, 3vw, 2rem);
		box-sizing: border-box;
		margin-top: 2.5rem;
	}

	/* The production notes set as the document that ran the shoot: a ruled
	   sheet with a mono key gutter, not another run of plain paragraphs. */
	.cue-sheet {
		max-width: 56rem;
		margin: 3.5rem auto 0;
		padding: 0.5rem 1.5rem;
		border-radius: 1rem;
		border: 1px solid rgba(255, 255, 255, 0.18);
	}
	.cue-sheet .strip-eyebrow {
		padding-top: 0.8rem;
	}
	.cue-row {
		display: grid;
		grid-template-columns: 6rem minmax(0, 1fr);
		gap: 1.5rem;
		padding-block: 1.1rem;
		border-top: 1px solid rgba(255, 255, 255, 0.1);
	}
	.cue-key {
		font-family: var(--font-mono);
		font-size: 0.72rem;
		letter-spacing: 0.25em;
		color: var(--violet-label);
		font-weight: 700;
		padding-top: 0.35em;
	}
	.cue-body p {
		line-height: 1.6;
		margin: 0;
		max-width: 44rem;
	}
	.cue-body p + p {
		margin-top: 0.6rem;
	}
	/* The one cue everyone on set actually heard, at the size it was heard. */
	.cue-body .cue-call {
		font-family: var(--font-mono);
		font-size: clamp(1.15rem, 2vw, 1.5rem);
		font-weight: 700;
		color: #ff5fb3;
		border-left: 3px solid #ff5fb3;
		padding-left: 0.9rem;
		margin-block: 0.9rem;
	}

	.split-close {
		max-width: 40rem;
		margin: 5rem auto 0;
		text-align: center;
		font-size: clamp(1.05rem, 2vw, 1.5rem);
		line-height: 1.7;
	}
	.split-close em {
		color: #ff5fb3;
	}

	@media (max-width: 700px) {
		.screens {
			grid-template-columns: minmax(0, 1fr);
		}
		/* Stacked, the seam turns horizontal. */
		.screen + .screen {
			border-left: none;
			border-top: 2px solid oklch(0.92 0.02 290 / 0.4);
		}
		.cue-row {
			grid-template-columns: minmax(0, 1fr);
			gap: 0.4rem;
		}
	}

	/* A title and its quiet "Film page" link share a baseline; the link drops
	   under the title when the line runs out. */
	.title-row {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.3rem 1.25rem;
		margin-bottom: 0.6rem;
		.sub {
			margin: 0;
		}
	}
	.film-year {
		font-family: var(--font-mono);
		font-size: 0.72rem;
		letter-spacing: 0.2em;
		color: var(--violet-label);
		font-weight: 700;
	}
	/* Legacy, lifted out of the old film grid: the sub-heading, its year and
	   one paragraph beside the film, with no card around them. Text first and
	   the player under it at full width on narrow screens. */
	.legacy {
		display: grid;
		gap: 1.25rem;
		margin: 0 0 5rem;
		@media (max-width: 768px) {
			margin-bottom: 3rem;
		}
		@media (min-width: 860px) {
			grid-template-columns: minmax(0, 42fr) minmax(0, 58fr);
			gap: clamp(1.5rem, 4vw, 3rem);
			align-items: center;
		}
		p {
			line-height: 1.6;
			margin: 0;
		}
	}

	/* ---- NODE viewer dialog ---- */
	/* Panel tokens. `div.` outranks the Modal's own single-class rules. The
	   panel radius is concentric with everything inset in it: panel = inner
	   radius + gap. */
	:global(div.modal.node-modal) {
		--node-gap: 12px;
		--node-r: 12px;
		--_radius: calc(var(--node-r) + var(--node-gap));
		--color-surface: #0c0c12;
		--color-border: rgb(255 255 255 / 0.08);
		color: #fff;
	}
	:global(div.modal.node-modal .body) {
		padding: 0;
	}
	/* Full screen on phones: the Modal already spans the width there, so only
	   its height cap (set inline) has to go. */
	@media (max-width: 767px) {
		:global(div.modal.node-modal .body) {
			max-height: none !important;
			height: 100dvh;
		}
	}
	/* The page is near-black, so the default veil (text color at 20%) would
	   lighten it. Darken instead. */
	:global(div.modal.node-modal + .modal-bg::after) {
		background-color: #000;
		opacity: 0.55;
	}
	.node-dialog {
		display: grid;
		gap: var(--node-gap);
		padding: var(--node-gap);

		@media (max-width: 767px) {
			min-height: 100%;
			align-content: center;
			padding-top: max(var(--node-gap), env(safe-area-inset-top));
			padding-bottom: max(var(--node-gap), env(safe-area-inset-bottom));
		}
	}
	.node-dialog-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding-left: 0.5rem;

		h2 {
			margin: 0;
			font-family: var(--font-mono);
			font-size: 0.72rem;
			font-weight: 700;
			letter-spacing: 0.22em;
			text-transform: uppercase;
			color: var(--violet-label, oklch(from #7a4dff 0.78 calc(c * 0.72) h));
		}
	}
	/* The shared frame rounds its own corners plainly; clip it to the same
	   inset radius as the close button so it stays concentric with the panel. */
	.node-frame {
		overflow: clip;
		border-radius: var(--node-r);
		/* Keep the 16:10 frame inside short laptop screens instead of scrolling. */
		width: 100%;
		margin-inline: auto;
		@media (min-width: 769px) {
			max-width: max(30rem, calc((100svh - 11rem) * 1.6));
		}

		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: calc(var(--node-r) * 2);
		}
	}
	/* A rounded square in the panel's corner: radius = panel radius - inset,
	   so its corners run parallel to the panel's. */
	.node-close {
		position: relative;
		display: grid;
		place-items: center;
		flex: none;
		width: 40px;
		height: 40px;
		margin: 0;
		padding: 0;
		overflow: hidden;
		border: 1px solid rgb(255 255 255 / 0.12);
		border-radius: var(--node-r);
		background: rgb(255 255 255 / 0.05);
		color: rgb(255 255 255 / 0.8);
		cursor: pointer;
		transition:
			background-color 300ms ease,
			border-color 300ms ease,
			color 300ms ease,
			translate 200ms ease;

		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: calc(var(--node-r) * 2);
		}
		svg {
			width: 18px;
			height: 18px;
			fill: none;
			stroke: currentColor;
			stroke-width: 2;
			stroke-linecap: round;
		}
		&:hover {
			transition-duration: 0s; /* instant on hover-in; animates on hover-out */
			background-color: oklch(from #7a4dff l c h / 0.16);
			border-color: oklch(from #7a4dff l c h / 0.5);
			color: #fff;
		}
		&:active {
			translate: 0 1px;
		}
		&:focus-visible {
			outline: 2px solid oklch(from #7a4dff 0.8 c h);
			outline-offset: 2px;
		}
		/* Full-screen on phones: pinned to the screen corner, like the shelf
		   dialog's, so it never sits mid-screen with the centred frame. */
		@media (max-width: 767px) {
			position: fixed;
			top: max(var(--node-gap), env(safe-area-inset-top));
			right: var(--node-gap);
			z-index: 2;
			background: rgb(8 8 12 / 0.7);
			backdrop-filter: blur(10px);
		}
		@media (prefers-reduced-motion: reduce) {
			transition-property: background-color, border-color, color;
			&:active {
				translate: none;
			}
		}
	}
</style>
