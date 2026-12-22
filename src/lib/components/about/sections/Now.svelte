<script lang="ts">
	import SectionShell from '../primitives/SectionShell.svelte';
	import YearMark from '../primitives/YearMark.svelte';
	import Reveal from '../primitives/Reveal.svelte';
	import LazyMedia from '../primitives/LazyMedia.svelte';
	import FlipText from '../primitives/FlipText.svelte';
	import PlayFilm from '../primitives/PlayFilm.svelte';
	import { type GalleryItem } from '@delightstack/components/media';
	import LightboxGallery from '../primitives/LightboxGallery.svelte';
	import { markOffscreen } from '../primitives/offscreen';
	import { ripple } from '@delightstack/utilities';
	import { isExtendedCut } from '../extendedCut.ts';
	import BoxyCard from '#lib/components/games/BoxyCard.svelte';

	// The Extended Cut shows every scene; the home page runs the shorter cut.
	const extended = isExtendedCut();

	/** Clicking the board spells out a sentence, a word per click, then wraps back
	 * to SCRMBLD. Only characters in the split-flap alphabet. */
	const flapEggs = ['HELLO', 'YOU', 'FOUND', 'THE', 'EASTER', 'EGG :)'];

	/**
	 * The side projects, minus SCRMBLD and Boxy McSquares — those are the
	 * breakouts above and keep their own treatment. Everything in here renders through one card shape:
	 * cover, name, tagline, a paragraph, and a button when there is somewhere
	 * public to send people. Adding the next project is
	 * adding an entry to this array, which is the point — the shape is fixed so
	 * the collection stays a shelf rather than a pile of one-offs.
	 *
	 * `images[0]` is the cover, and clicking it opens the whole set in the
	 * lightbox — so the ones with more to show don't have to spend more card.
	 */
	type Shot = {
		src: string;
		width: number;
		height: number;
		caption: string;
		alt: string;
	};
	type Project = {
		name: string;
		tagline: string;
		body: string;
		/** Where the button goes, and its label. Left out for a private project. */
		href?: string;
		cta?: string;
		/** Deep-link key for this project's lightbox (`?media=<key>`). */
		key: string;
		/** Cover first; the rest only ever appear in the lightbox. */
		images: Shot[];
	};

	const PROJECTS: Project[] = [
		{
			name: 'markable.page',
			tagline: 'A PDF planner builder for e-ink tablets.',
			body: 'Generates deeply customizable planner PDFs with working internal links, built for devices like the reMarkable. Started life as “Remarkably Organized”; now open source, with 200+ stars on GitHub.',
			href: 'https://markable.page',
			cta: 'Visit markable.page',
			key: 'now-markable',
			images: [
				{
					src: 'https://cdn.brianschwabauer.com/media/2024-01-01_remarkably_organized_app-home_page_screenshot.avif',
					width: 1907,
					height: 979,
					caption: 'markable.page · the builder',
					alt: 'markable.page builder',
				},
				{
					src: 'https://cdn.brianschwabauer.com/media/2024-01-01_remarkably_organized_app-settings_popup_screenshot.avif',
					width: 1532,
					height: 1222,
					caption: 'Planner settings',
					alt: 'markable.page planner settings',
				},
				{
					src: 'https://cdn.brianschwabauer.com/media/2024-01-01_remarkably_organized_planner-picture_of_planner_on_remarkable_device-close_up_on_navigation.avif',
					width: 2048,
					height: 1536,
					caption: 'On the reMarkable · navigation',
					alt: 'Planner navigation on a reMarkable tablet',
				},
				{
					src: 'https://cdn.brianschwabauer.com/media/2024-01-01_remarkably_organized_planner-picture_of_planner_on_remarkable_device-shallow_depth_of_field_year_view.avif',
					width: 2048,
					height: 1536,
					caption: 'On the reMarkable · year view',
					alt: 'Planner year view on a reMarkable tablet',
				},
				{
					src: 'https://cdn.brianschwabauer.com/media/2024-01-01_remarkably_organized_planner-picture_of_planner_on_remarkable_device-title_page_close_up.avif',
					width: 2048,
					height: 1536,
					caption: 'On the reMarkable · title page',
					alt: 'Planner title page on a reMarkable tablet',
				},
			],
		},
		{
			name: 'ForeverFamily',
			tagline: 'A private home for a family’s memories.',
			body: 'Photos, stories, recipes and the family tree in one place, instead of scattered across phones, shoeboxes and one relative’s genealogy software. The whole family can add to it. No ads, and you can export everything whenever you want.',
			href: 'https://foreverfamily.app',
			cta: 'Visit foreverfamily.app',
			key: 'now-foreverfamily',
			images: [
				{
					src: 'https://cdn.brianschwabauer.com/media/2026-12-22_foreverfamily_screenshot-family_tree.avif',
					width: 1600,
					height: 1000,
					caption: 'ForeverFamily · the family tree',
					alt: 'ForeverFamily showing four generations of a sample family as a tree',
				},
				{
					src: 'https://cdn.brianschwabauer.com/media/2026-12-22_foreverfamily_screenshot-people.avif',
					width: 1600,
					height: 1000,
					caption: 'Everyone, and how they’re related to you',
					alt: 'ForeverFamily grid of people, each labeled with their relationship to you',
				},
			],
		},
		{
			name: 'Aquillity',
			tagline: 'E-signatures and paperwork for real estate.',
			body: 'An agent types the deal in once and it fills every document in the packet. Buyers and sellers sign on their phones with no account to make, and every view and signature goes into a sealed audit trail.',
			href: 'https://aquillity.com',
			cta: 'Visit aquillity.com',
			key: 'now-aquillity',
			images: [
				{
					src: 'https://cdn.brianschwabauer.com/media/2026-12-22_aquillity_screenshot-home_page.avif',
					width: 1600,
					height: 942,
					caption: 'aquillity.com',
					alt: 'Aquillity home page with a sample purchase agreement you can sign',
				},
				{
					src: 'https://cdn.brianschwabauer.com/media/2026-12-22_aquillity_screenshot-transaction.avif',
					width: 1600,
					height: 1184,
					caption: 'Everything in one sale',
					alt: 'Aquillity showing a sample sale with its price, dates and signed documents',
				},
			],
		},
		{
			name: 'delightviewer',
			tagline: 'A quick-look media viewer for Linux.',
			body: 'Opens basically anything — photos and RAW files, video, PDFs, fonts, 3D models — in a native Wayland window that is up before you notice it. Annotate, crop, grade and trim without ever touching the original, and export a new version when you like the result. The Carousel gesture system from delightstack, ported to native. Written in Rust, GPL-3.',
			href: 'https://github.com/brianschwabauer/delightviewer',
			cta: 'delightviewer on GitHub',
			key: 'now-delightviewer',
			// Grading leads: it is the shot that shows this is more than a viewer.
			images: [
				{
					src: 'https://cdn.brianschwabauer.com/media/2026-08-09_delightviewer_screenshot-photo_grade.avif',
					width: 1600,
					height: 1000,
					caption: 'delightviewer · grading a photo',
					alt: 'delightviewer grade panel open over a photograph',
				},
				{
					src: 'https://cdn.brianschwabauer.com/media/2026-08-09_delightviewer_screenshot-annotate.avif',
					width: 1600,
					height: 1000,
					caption: 'Annotating a still',
					alt: 'delightviewer annotation tools marking up a night photograph',
				},
				{
					src: 'https://cdn.brianschwabauer.com/media/2026-08-09_delightviewer_screenshot-pdf.avif',
					width: 1600,
					height: 1000,
					caption: 'Reading a PDF',
					alt: 'delightviewer showing a two-page PDF spread',
				},
				{
					src: 'https://cdn.brianschwabauer.com/media/2026-08-09_delightviewer_screenshot-3d_model.avif',
					width: 1600,
					height: 1000,
					caption: 'A 3D model, turned by hand',
					alt: 'delightviewer previewing a 3D model on a grid floor',
				},
			],
		},
		{
			name: 'delightfile',
			tagline: 'A keyboard-first file manager for Linux.',
			body: 'Started as a replacement for yazi and kept its keymap. What it adds is everything a terminal can’t do: drag files into other apps, play video right in the preview, undo a delete. It’s the file manager I use every day. Written in Rust and drawn on the GPU.',
			href: 'https://github.com/brianschwabauer/delightfile',
			cta: 'delightfile on GitHub',
			key: 'now-delightfile',
			images: [
				{
					src: 'https://cdn.brianschwabauer.com/media/2026-12-22_delightfile_screenshot-grid_view.avif',
					width: 1400,
					height: 900,
					caption: 'delightfile · grid view',
					alt: 'delightfile showing a folder of photographs as a thumbnail grid with a large preview',
				},
				{
					src: 'https://cdn.brianschwabauer.com/media/2026-12-22_delightfile_screenshot-list_view.avif',
					width: 1400,
					height: 900,
					caption: 'The same folder as a list',
					alt: 'delightfile showing the same folder as a list of files',
				},
			],
		},
		{
			name: 'DelightMail',
			tagline: 'An email client you host yourself.',
			body: 'One calm inbox for several Gmail accounts and your own domains, with no ads. Every action has a key, and it opens from a local copy, so you’re reading before the network has answered. Runs on your own Cloudflare account for about $5 a month.',
			href: 'https://github.com/brianschwabauer/delightmail',
			cta: 'DelightMail on GitHub',
			key: 'now-delightmail',
			images: [
				{
					src: 'https://cdn.brianschwabauer.com/media/2026-12-22_delightmail_screenshot-inbox.avif',
					width: 1600,
					height: 862,
					caption: 'DelightMail · the inbox',
					alt: 'DelightMail inbox with folders, a list of sample messages and an open conversation',
				},
			],
		},
		{
			name: 'ghtui',
			tagline: 'A fast, minimal terminal UI for GitHub.',
			body: 'Triage your notification inbox without leaving the terminal. Open pull requests, comment, review, merge — all keyboard-first, no browser tab required.',
			href: 'https://github.com/brianschwabauer/ghtui',
			cta: 'ghtui on GitHub',
			key: 'now-ghtui',
			images: [
				{
					src: 'https://cdn.brianschwabauer.com/media/2026-01-01_ghtui_screen_recording.avif',
					width: 1080,
					height: 608,
					caption: 'ghtui · terminal UI for GitHub',
					alt: 'ghtui in action',
				},
			],
		},
		// From here down the repos are private, so there is no button. They come
		// last so the projects people can open lead.
		{
			name: 'delight3d',
			tagline: '3D modeling for 3D prints and decks.',
			body: 'Made for two jobs: parts for a 3D printer, in millimeters, and things like decks and shelves, in feet and inches with real lumber sizes. Draw the way you would in SketchUp, then go back and change any step on the timeline. Claude can model in the same document while you work.',
			key: 'now-delight3d',
			images: [
				{
					src: 'https://cdn.brianschwabauer.com/media/2026-12-22_delight3d_screenshot-mic_mount.avif',
					width: 1600,
					height: 1000,
					caption: 'delight3d · a microphone mount',
					alt: 'delight3d with a 3D-printable microphone mount open and its timeline along the bottom',
				},
			],
		},
		{
			name: 'delightvideo',
			tagline: 'A keyboard-driven video editor for Linux.',
			body: 'Import clips, cut them, arrange them, fix the audio, export. Cut words out of the transcript and the video follows, and one button removes every “um”.',
			key: 'now-delightvideo',
			images: [
				{
					src: 'https://cdn.brianschwabauer.com/media/2026-12-22_delightvideo_screenshot-color.avif',
					width: 1600,
					height: 1000,
					caption: 'Sintel © Blender Foundation, CC BY 3.0',
					alt: 'delightvideo editing four clips from the film Sintel over a music track',
				},
			],
		},
		{
			name: 'delightmusic',
			tagline: 'An app for making a whole song.',
			body: 'Record, program drums, arrange, mix and export, and the music never stops while you do it. Hum a tune and it becomes notes. Beatbox and it becomes drums.',
			key: 'now-delightmusic',
			images: [
				{
					src: 'https://cdn.brianschwabauer.com/media/2026-12-22_delightmusic_screenshot-mixer.avif',
					width: 1600,
					height: 1000,
					caption: 'delightmusic · mixing a song',
					alt: 'delightmusic with vocal, drum, bass and keys tracks on a timeline above a mixer',
				},
			],
		},
		{
			name: 'DelightWrite',
			tagline: 'A writing app for notes and novels.',
			body: 'Built to replace both Obsidian and Scrivener. It works offline, remembers every version of every document, and keeps a plain markdown copy of all of it, so nothing is ever lost or locked in.',
			key: 'now-delightwrite',
			images: [
				{
					src: 'https://cdn.brianschwabauer.com/media/2026-12-22_delightwrite_screenshot-editor.avif',
					width: 1600,
					height: 1000,
					caption: 'DelightWrite · the editor',
					alt: 'DelightWrite open to the first chapter of Treasure Island, with the book’s outline in the sidebar',
				},
				{
					src: 'https://cdn.brianschwabauer.com/media/2026-12-22_delightwrite_screenshot-corkboard.avif',
					width: 1600,
					height: 1000,
					caption: 'The corkboard',
					alt: 'DelightWrite corkboard with a card and a synopsis for each chapter',
				},
			],
		},
		{
			name: 'Video Curator',
			tagline: 'Intelligent curation for action-camera footage.',
			body: 'Works through huge volumes of video on its own: drops the pocket shots, surfaces the clips and stills worth keeping, and finds the moments where the kids are laughing. Mostly aimed at GoPro footage from family trips.',
			key: 'now-video-curator',
			// Clips page leads: it is the screen the project is actually about.
			images: [
				{
					src: 'https://cdn.brianschwabauer.com/media/2026-01-01_video_curator_screenshot-clips_page.avif',
					width: 1920,
					height: 993,
					caption: 'Video Curator · clips page',
					alt: 'Video Curator clips page',
				},
				{
					src: 'https://cdn.brianschwabauer.com/media/2026-01-01_video_curator_screenshot-dashboard.avif',
					width: 1920,
					height: 993,
					caption: 'Video Curator · dashboard',
					alt: 'Video Curator dashboard',
				},
			],
		},
	];

	/**
	 * Which project row the pointer (or keyboard focus) is on, for the home
	 * page's preview card, and where that row's middle sits in the list. `shown`
	 * outlives the hover, so the card keeps its content while it fades out.
	 */
	let peek = $state<number | null>(null);
	let shown = $state<number | null>(null);
	let peek_y = $state(0);

	function peekAt(i: number, row: HTMLElement) {
		peek = i;
		shown = i;
		peek_y = row.offsetTop + row.offsetHeight / 2;
	}

	/** Leaving the list (not just a row) hides the card, so it slides between
	 * rows instead of blinking out at every border. */
	function unpeekOnLeave(el: HTMLElement) {
		const leave = () => (peek = null);
		el.addEventListener('pointerleave', leave);
		return () => el.removeEventListener('pointerleave', leave);
	}

	/** The same shots as gallery items, indexed alongside `PROJECTS`. */
	const PROJECT_ITEMS: GalleryItem[][] = PROJECTS.map((project) =>
		project.images.map((shot) => ({ type: 'image', ...shot })),
	);

	/** One lightbox per project, indexed alongside `PROJECTS`. */
	let galleries = $state<Array<ReturnType<typeof LightboxGallery> | undefined>>([]);

	/** The one photograph in this section, and the only non-screenshot on it. */
	const bio_photo = {
		src: 'https://cdn.brianschwabauer.com/media/2026-07-17_family_photo_in_arkansas.avif',
		width: 2048,
		height: 1536,
		alt: 'Schwabauer family photo on a small mountain in Arkansas',
	};

	/**
	 * Motes rising through the light. Hand-placed across the width, with no two
	 * periods matching, so the field never falls into step — the moment a handful
	 * of drifting particles start moving together they stop reading as dust and
	 * start reading as an animation.
	 */
	const MOTES = [
		{ x: 4, size: 3, o: 0.5, sway: 26, dur: 27, delay: -3 },
		{ x: 11, size: 2, o: 0.36, sway: -18, dur: 34, delay: -19 },
		{ x: 18, size: 4, o: 0.44, sway: 32, dur: 22, delay: -11 },
		{ x: 24, size: 2, o: 0.3, sway: -24, dur: 41, delay: -30 },
		{ x: 31, size: 3, o: 0.48, sway: 14, dur: 29, delay: -7 },
		{ x: 37, size: 5, o: 0.26, sway: -30, dur: 47, delay: -24 },
		{ x: 44, size: 2, o: 0.42, sway: 22, dur: 25, delay: -16 },
		{ x: 51, size: 3, o: 0.34, sway: -16, dur: 38, delay: -2 },
		{ x: 57, size: 4, o: 0.4, sway: 28, dur: 31, delay: -35 },
		{ x: 63, size: 2, o: 0.28, sway: -22, dur: 44, delay: -13 },
		{ x: 70, size: 3, o: 0.46, sway: 18, dur: 24, delay: -27 },
		{ x: 76, size: 5, o: 0.24, sway: -34, dur: 52, delay: -6 },
		{ x: 82, size: 2, o: 0.38, sway: 20, dur: 33, delay: -21 },
		{ x: 88, size: 3, o: 0.32, sway: -14, dur: 28, delay: -38 },
		{ x: 94, size: 4, o: 0.44, sway: 30, dur: 36, delay: -9 },
		{ x: 98, size: 2, o: 0.3, sway: -20, dur: 43, delay: -32 },
	];
</script>

<SectionShell id="now" year={new Date().getFullYear().toString()} label="Now" theme="now">
	<!--
	  Not the bokeh field. That belongs to 2019 and to the awards show, and using
	  it a third time made "now" read as a reprise of a chapter you'd already had.
	  This is the present tense instead: a glow rising off the bottom edge with
	  motes drifting up through it, the way dust moves in a room somebody is still
	  working in. Nothing here has arrived anywhere — it is all still going.
	-->
	<div class="active" aria-hidden="true" {@attach markOffscreen}>
		<span class="glow"></span>
		{#each MOTES as m, i (i)}
			<span
				class="mote"
				style:--x="{m.x}%"
				style:--size="{m.size}px"
				style:--o={m.o}
				style:--sway="{m.sway}px"
				style:--dur="{m.dur}s"
				style:--delay="{m.delay}s">
			</span>
		{/each}
	</div>

	<div class="container">
		<Reveal>
			<YearMark year="NOW" color="#00f2c3" />
		</Reveal>

		<div class="snt">
			<Reveal variant="up">
				<h2 class="title">
					Still building <span class="accent">Show&amp;Tour.</span>
				</h2>
				<p class="lede">
					Show&amp;Tour is my full-time work, today and for the foreseeable future.
					Thousands of photographers deliver their projects through it, and the roadmap is
					longer than it has ever been. Six years in, it still gets the best hours of my
					day.
				</p>
				<p class="lede" id="delight">
					About a year after we launched, a photographer sent us a video nobody had asked
					for. It was just them, talking to the camera about how much they loved the
					software and where it was headed. Software users are usually faceless. This one
					had a face, and I could see the delight on it. It's the closest I've come,
					building software, to being a kid in a backyard watching someone watch my film.
					That feeling still fuels me.
				</p>
				<div class="ctas">
					<PlayFilm
						href="https://showandtour.com"
						target="_blank"
						rel="noopener"
						icon="arrow"
						label="Visit showandtour.com"
						color="#00f2c3" />
				</div>
			</Reveal>
		</div>

		<div class="toolkit" id="delightstack-block">
			<Reveal variant="up">
				<h3>delightstack</h3>
				<p class="tagline">
					A full-stack toolkit for building delightful apps on Cloudflare.
				</p>
				<p class="body">
					Every opinion I've formed about how software should feel, extracted into code.
					It runs under this site and everything I start now.
				</p>
			</Reveal>

			<Reveal variant="up" delay={100}>
				<div class="links">
					<a href="https://thedelight.co" target="_blank" rel="noopener">
						thedelight.co
						<svg viewBox="0 0 24 24" aria-hidden="true">
							<path
								d="M5 12h14M13 6l6 6-6 6"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								stroke-linejoin="round" />
						</svg>
					</a>
					<a href="https://docs.thedelight.co" target="_blank" rel="noopener">
						docs.thedelight.co
						<svg viewBox="0 0 24 24" aria-hidden="true">
							<path
								d="M5 12h14M13 6l6 6-6 6"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								stroke-linejoin="round" />
						</svg>
					</a>
				</div>
			</Reveal>
		</div>

		<div class="projects">
			<Reveal variant="up">
				<h3 class="sub">…and whatever else I feel like building.</h3>
				<p class="lede">
					Nights, weekends, and the occasional all-consuming obsession. Only one of these
					is finished, and I haven't given up on the rest, so the list keeps getting
					longer.
				</p>
			</Reveal>

			<!-- The breakout. It is the centrepiece of the collection and is meant to
			     be bigger than everything under it. -->
			<Reveal variant="up" delay={80}>
				<article class="card breakout" id="scrmbld">
					<h4>
						<a href="https://scrmbld.app" target="_blank" rel="noopener">scrmbld.app</a>
						<span class="dash">— a daily word game in split-flap style</span>
					</h4>
					<p>
						You're given 8 letters. One is a decoy. Unscramble the other 7 into the day's
						word. Letters animate on like a split-flap display — I spent a stupid amount
						of time hand-crafting the look and feel of that animation.
					</p>
					<div class="splitflap">
						<FlipText word="SCRMBLD" eggWords={flapEggs} />
					</div>
				</article>
			</Reveal>

			<!-- The finished one, and it's playable right here. -->
			<Reveal variant="up" delay={80}>
				<article class="card breakout" id="boxy-mcsquares">
					<h4>
						<a href="/games/boxy-mcsquares">Boxy McSquares</a>
						<span class="dash">— a fast tapping game, 13 years in the making</span>
					</h4>
					<p>
						Dr. Curvy has trapped the McSquares in your screen. Tap any square nothing is
						covering to rescue it. I started this one in Flash in 2013 and kept rebuilding
						it over the years.
					</p>
					<div class="boxy">
						<BoxyCard />
					</div>
				</article>
			</Reveal>

			{#if extended}
				<!-- One shape, repeated: cover, name, tagline, paragraph, button. The
				     cards are deliberately identical — the breakout above is where the
				     variety lives, and a shelf only reads as a shelf if the things on it
				     line up. -->
				<div class="grid">
					{#each PROJECTS as project, i (project.key)}
						<Reveal variant="up" delay={80 + i * 60}>
							<article class="card project">
								<div class="cover">
									<LazyMedia
										src={project.images[0].src}
										alt={project.images[0].alt}
										ratio="16 / 9"
										rounded={false}
										shadow={false}
										onclick={(e) => galleries[i]?.open(0, e.currentTarget)} />
									{#if project.images.length > 1}
										<span class="count">{project.images.length} shots</span>
									{/if}
								</div>
								<div class="card-body">
									<h4>{project.name}</h4>
									<p class="card-tagline">{project.tagline}</p>
									<p>{project.body}</p>
									<!-- Pinned to the bottom of the body, so the buttons sit on one
									     line across the row however long the paragraphs run. -->
									{#if project.href && project.cta}
										<div class="cta">
											<PlayFilm
												href={project.href}
												target="_blank"
												rel="noopener"
												icon="arrow"
												label={project.cta}
												color="#00f2c3" />
										</div>
									{/if}
								</div>
							</article>
						</Reveal>
					{/each}
				</div>
			{:else}
				<Reveal variant="up" delay={80}>
					<!-- One row per project. Where there's a mouse and room beside the
					     taglines, hovering a row slides a preview card next to it: the
					     cover and the paragraph the Extended Cut's card carries. -->
					<div class="compact-wrap" {@attach unpeekOnLeave}>
						<ul class="compact">
							{#each PROJECTS as project, i (project.key)}
								<li
									onpointerenter={(e) => {
										if (e.pointerType === 'mouse') peekAt(i, e.currentTarget);
									}}
									onfocusin={(e) => peekAt(i, e.currentTarget)}
									onfocusout={() => (peek = null)}>
									{#if project.href}
										<a
											class="row"
											href={project.href}
											target="_blank"
											rel="noopener"
											{@attach ripple()}>
											<span class="row-text">
												<span class="row-name">{project.name}</span>
												<span class="row-tagline">{project.tagline}</span>
											</span>
											<svg class="row-arrow" viewBox="0 0 24 24" aria-hidden="true">
												<path
													d="M5 12h14M13 6l6 6-6 6"
													fill="none"
													stroke="currentColor"
													stroke-width="2"
													stroke-linecap="round"
													stroke-linejoin="round" />
											</svg>
										</a>
									{:else}
										<div class="row">
											<span class="row-text">
												<span class="row-name">{project.name}</span>
												<span class="row-tagline">{project.tagline}</span>
											</span>
										</div>
									{/if}
								</li>
							{/each}
						</ul>
						{#if shown !== null}
							{@const project = PROJECTS[shown]}
							<div
								class="hover-card"
								class:open={peek !== null}
								style:--peek-y="{peek_y}px"
								aria-hidden="true">
								<img
									src={project.images[0].src}
									alt=""
									width={project.images[0].width}
									height={project.images[0].height} />
								<p>{project.body}</p>
							</div>
						{/if}
					</div>
				</Reveal>
			{/if}
		</div>

		<!-- The page is the site's de-facto About page and otherwise never says who
		     any of this belongs to. It is not folded away behind a "learn more":
		     the family is the point of the block, not an appendix to it. Creed's
		     "Nothing is ever final" tenet links here (#off-the-clock). -->
		<div class="bio" id="off-the-clock" class:with-photo={Boolean(bio_photo)}>
			<Reveal variant="up">
				<p>
					When I'm not shipping, I'm in Kansas City with Jordan and our four kids. The
					first was born in 2020, in the middle of covid, and another has shown up about
					every year and a half since. It's exhausting in the best way.
				</p>
				<p>
					Once a week we have Daddy School. I pick something I think they should know and
					we spend the afternoon on it: how to introduce yourself, how to use power tools,
					how to change a tire, who the Wright brothers were. Right now the subject is
					filmmaking. We're making a short film and the kids are doing most of the work.
					They're getting an earlier start than I did, and a much better camera.
				</p>
				<p>
					The rest of the time I'm building them a treehouse, camping, running, or halfway
					through a renovation. I play guitar and write songs. I 3D-print things we
					could've just bought.
				</p>
			</Reveal>
			{#if bio_photo}
				<Reveal variant="left" delay={120}>
					<div class="snapshot">
						<LazyMedia
							src={bio_photo.src}
							alt={bio_photo.alt}
							ratio="{bio_photo.width} / {bio_photo.height}"
							shadow={false} />
					</div>
				</Reveal>
			{/if}
		</div>
	</div>

	{#each PROJECTS as project, i (project.key)}
		<LightboxGallery
			bind:this={galleries[i]}
			key={project.key}
			items={PROJECT_ITEMS[i]} />
	{/each}
</SectionShell>

<style>
	/*
	 * NOW owns its own theme. It used to share `snt` with the Show&Tour chapter,
	 * but Show&Tour has moved onto the brand palette (FOCUS blue), and this
	 * section keeps the green — same room, later in the day, and the split lets
	 * the two chapters read as different places.
	 */
	:global([data-theme='now']) {
		background:
			radial-gradient(
				ellipse 110% 70% at 50% 0%,
				oklch(0.42 0.1 197 / 0.55),
				transparent 62%
			),
			radial-gradient(
				ellipse 95% 60% at 82% 100%,
				oklch(0.38 0.09 212 / 0.45),
				transparent 66%
			),
			linear-gradient(
				180deg,
				oklch(0.22 0.052 200),
				oklch(0.28 0.072 196) 55%,
				oklch(0.18 0.048 214)
			);
		color: #e8faf6;
	}

	/* Pinned, so the room stays around you for the whole chapter rather than
	   scrolling past as a panel. */
	.active {
		position: sticky;
		top: 0;
		height: 100svh;
		margin-bottom: -100svh;
		overflow: clip;
		pointer-events: none;
	}
	/*
	 * Light coming up off the bottom edge. Warm at its base and cooling into the
	 * section's teal as it rises — the two ends of a working day in one gradient,
	 * and the only warm note anywhere in the Show&Tour chapters.
	 */
	.glow {
		position: absolute;
		inset: auto 0 0;
		height: 62%;
		background:
			radial-gradient(
				ellipse 70% 100% at 50% 100%,
				rgba(0, 242, 195, 0.13),
				transparent 72%
			),
			radial-gradient(
				ellipse 42% 80% at 22% 100%,
				rgba(255, 168, 92, 0.09),
				transparent 70%
			);
		animation: breathe 19s ease-in-out infinite alternate;
	}
	/* The glow and the motes hold while the section is out of view (see
	   markOffscreen); gated on the sticky layer, which the motes rise through. */
	.active:global([data-offscreen]) :is(.glow, .mote) {
		animation-play-state: paused;
	}
	@keyframes breathe {
		from {
			opacity: 0.72;
		}
		to {
			opacity: 1;
		}
	}
	.mote {
		position: absolute;
		left: var(--x);
		bottom: 0;
		width: var(--size);
		aspect-ratio: 1;
		border-radius: 50%;
		background: #7ff5dd;
		box-shadow: 0 0 6px rgba(0, 242, 195, 0.5);
		opacity: 0;
		animation: rise var(--dur) linear var(--delay) infinite;
	}
	/*
	 * `svh` rather than percentages: a percentage translate resolves against the
	 * mote's own 3px box, so the whole field would have travelled nine pixels.
	 */
	@keyframes rise {
		0% {
			translate: 0 0;
			opacity: 0;
		}
		9% {
			opacity: var(--o);
		}
		50% {
			translate: var(--sway) -52svh;
		}
		86% {
			opacity: var(--o);
		}
		100% {
			translate: 0 -104svh;
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.glow {
			animation: none;
		}
		/* Dust that isn't moving is not dust. */
		.mote {
			display: none;
		}
	}

	.container {
		max-width: 80rem;
		margin: 0 auto;
		padding: 0 clamp(1rem, 3vw, 2rem);
		position: relative;
		z-index: 1;
	}
	/* ── Show&Tour, present tense ───────────────────────────────────────── */
	.snt {
		max-width: 44rem;
		margin-bottom: clamp(5rem, 10vw, 8rem);
	}
	.title {
		font-size: clamp(2.4rem, 7vw, 5rem);
		font-weight: 900;
		line-height: 1.02;
		letter-spacing: -0.03em;
		margin: 0 0 1.2rem;
	}
	.accent {
		color: oklch(from #00f2c3 0.84 calc(c * 0.86) h);
	}
	.lede {
		font-size: clamp(1.05rem, 1.5vw, 1.2rem);
		line-height: 1.6;
		color: rgba(255, 255, 255, 0.82);
		margin: 0;
	}
	.snt .lede + .lede {
		margin-top: 1rem;
	}
	.ctas {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
		margin-top: 1.8rem;
	}

	/* ── delightstack ───────────────────────────────────────────────────── */
	.toolkit {
		margin-bottom: clamp(5rem, 10vw, 8rem);
		padding: clamp(1.6rem, 4vw, 3rem);
		border: 1px solid rgba(0, 242, 195, 0.2);
		border-radius: 18px;
		background: rgba(0, 242, 195, 0.03);
	}
	.toolkit h3 {
		font-size: clamp(2.2rem, 5.5vw, 3.4rem);
		font-weight: 900;
		letter-spacing: -0.035em;
		line-height: 1;
		margin: 0 0 0.6rem;
	}
	.tagline {
		font-family: var(--font-mono);
		font-size: clamp(0.85rem, 1.3vw, 1rem);
		letter-spacing: 0.02em;
		color: #00f2c3;
		margin: 0 0 1.4rem;
	}
	.body {
		font-size: 1.02rem;
		line-height: 1.65;
		max-width: 46rem;
		color: rgba(255, 255, 255, 0.8);
		margin: 0 0 2rem;
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 1.6rem;
	}
	.links a {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		font-family: var(--font-mono);
		font-size: 0.9rem;
		color: #00f2c3;
		text-decoration: underline;
		text-decoration-color: rgba(0, 242, 195, 0.4);
		text-underline-offset: 5px;
		transition: color 250ms ease;
	}
	.links a:hover {
		transition-duration: 0s;
		color: #fff;
	}
	.links svg {
		width: 14px;
		height: 14px;
	}

	/* ── Side projects ──────────────────────────────────────────────────── */
	.sub {
		font-size: clamp(1.8rem, 4vw, 2.8rem);
		font-weight: 800;
		letter-spacing: -0.02em;
		margin: 0 0 0.8rem;
	}
	.projects .lede {
		max-width: 40rem;
		margin-bottom: 2.5rem;
	}
	.card {
		display: flex;
		flex-direction: column;
		gap: 0.7rem;
		padding: 1.5rem;
		background: rgba(255, 255, 255, 0.02);
		border: 1px solid rgba(0, 242, 195, 0.15);
		border-radius: 14px;
		transition: border-color 250ms ease;
	}
	.card:hover {
		transition-duration: 0s;
		border-color: rgba(0, 242, 195, 0.35);
	}
	.card h4 {
		font-size: clamp(1.25rem, 2.2vw, 1.6rem);
		font-weight: 800;
		margin: 0;
		line-height: 1.25;
	}
	.dash {
		font-weight: 500;
		opacity: 0.72;
	}
	.card h4 a {
		color: #00f2c3;
		text-decoration: underline;
		text-underline-offset: 5px;
	}
	.card h4 a:hover {
		transition-duration: 0s;
		color: #fff;
	}
	.card p {
		font-size: 0.95rem;
		line-height: 1.6;
		margin: 0;
		color: rgba(255, 255, 255, 0.8);
	}
	.card-tagline {
		font-family: var(--font-mono);
		font-size: 0.92rem;
		color: #00f2c3;
	}

	.breakout {
		margin-bottom: 1.5rem;
		padding: clamp(1.5rem, 3.5vw, 2.5rem);
		border-color: rgba(0, 242, 195, 0.28);
		background: rgba(0, 242, 195, 0.04);
	}
	.breakout p {
		max-width: 48rem;
	}
	/* The board is 11.34em wide at any size, so dividing the container width by that
	   makes it span the card exactly. */
	.splitflap {
		container-type: inline-size;
		display: flex;
		justify-content: center;
		/* The frame overhangs the flaps by 0.12em, so leave a little room beside it */
		padding: 2.5rem 1rem 1.75rem;
		--flip-size: calc(100cqi / 11.34);
	}
	.splitflap :global(.flip-text) {
		box-shadow: 0 18px 44px rgba(0, 0, 0, 0.55);
	}

	.boxy {
		margin-top: 1.25rem;
	}

	/* Three across, and every card the same height: the projects differ in how
	   much they have to show, but the collection is supposed to read as one
	   shelf, so the cover ratio is fixed and the button is pinned to the floor of
	   the card. A ragged last row is fine — that is the honest shape of a list
	   that only grows. */
	.grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 1.5rem;
	}
	@media (max-width: 1100px) {
		.grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (max-width: 700px) {
		.grid {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	/* Reveal wraps each card in a div of its own, so the stretch has to be handed
	   down a level before the card can fill the row. */
	.grid :global(.reveal) {
		display: flex;
	}

	.project {
		width: 100%;
		padding: 0;
		gap: 0;
		overflow: clip;
	}
	/* Full-bleed cover: the card clips it, so the top corners are the card's own
	   radius rather than a second rounded rectangle inset inside one. */
	.cover {
		position: relative;
		border-bottom: 1px solid rgba(0, 242, 195, 0.15);
	}
	.count {
		position: absolute;
		right: 0.6rem;
		bottom: 0.6rem;
		padding: 0.15rem 0.45rem;
		border-radius: 5px;
		background: rgba(4, 16, 18, 0.72);
		backdrop-filter: blur(3px);
		font-family: var(--font-mono);
		font-size: 0.68rem;
		color: rgba(255, 255, 255, 0.85);
		pointer-events: none;
	}
	.card-body {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 0.55rem;
		padding: 1.4rem;
	}
	.cta {
		margin-top: auto;
		/* The button carries its own top margin for sitting under prose; here it
		   is the last thing in a flex column that already spaces itself. */
		--play-film-offset: 1.1rem;
	}

	/* ── Off the clock ──────────────────────────────────────────────────── */
	.bio {
		margin: clamp(5rem, 10vw, 8rem) 0 0;
		max-width: 44rem;
	}
	.bio p {
		font-size: clamp(1.02rem, 1.4vw, 1.15rem);
		line-height: 1.65;
		color: rgba(255, 255, 255, 0.8);
		margin: 0;
	}
	.bio p + p {
		margin-top: 1rem;
	}
	/* Only when the photo lands: text-only, the block keeps its single measure. */
	.bio.with-photo {
		max-width: none;
		display: grid;
		gap: clamp(1.5rem, 4vw, 3rem);
		align-items: center;
	}
	@media (min-width: 900px) {
		.bio.with-photo {
			grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
		}
	}
	/* A snapshot, not a product shot — no glow, no teal rim, just a frame. */
	.snapshot {
		border-radius: 10px;
		overflow: hidden;
		border: 1px solid rgba(255, 255, 255, 0.14);
	} /* The home page's cut: one row per project, linking out. The wrapper is the
	   preview card's positioning box, and its width decides whether there is
	   room for the card beside the taglines. */
	.compact-wrap {
		position: relative;
		container-type: inline-size;
	}
	.compact {
		list-style: none;
		margin: 0;
		padding: 0;
		border: 1px solid rgba(0, 242, 195, 0.15);
		border-radius: 14px;
		overflow: clip;
		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: 28px;
		}
	}
	.compact li + li {
		border-top: 1px solid rgba(0, 242, 195, 0.1);
	}
	/* Text on the left, arrow pinned to the right edge: the arrow never wraps
	   onto a line of its own, whatever the name and tagline do. */
	.row {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		column-gap: 1rem;
		padding: 1.05rem clamp(1rem, 3vw, 1.5rem);
		color: inherit;
		text-decoration: none;
		transition:
			background-color 300ms ease,
			scale 150ms ease;
	}
	.row-text {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: 1rem;
		row-gap: 0.25rem;
	}
	.row-name {
		font-size: clamp(1.1rem, 2vw, 1.3rem);
		font-weight: 800;
		transition: color 300ms ease;
	}
	.row-tagline {
		flex: 1 1 16rem;
		font-family: var(--font-mono);
		font-size: 0.88rem;
		color: rgba(255, 255, 255, 0.62);
	}
	.row-arrow {
		width: 16px;
		height: 16px;
		flex: none;
		color: rgba(0, 242, 195, 0.6);
		transition:
			color 300ms ease,
			translate 200ms ease;
	}
	a.row {
		&:hover {
			transition: scale 150ms ease;
			background-color: rgba(0, 242, 195, 0.06);
			.row-name {
				transition-duration: 0s;
				color: #00f2c3;
			}
			.row-arrow {
				transition: translate 200ms ease;
				color: #00f2c3;
				translate: 3px 0;
			}
		}
		&:active {
			background-color: rgba(0, 242, 195, 0.1);
			scale: 0.99;
		}
		&:focus-visible {
			outline: 2px solid #00f2c3;
			outline-offset: -2px;
		}
	}

	/* The preview: one card that slides to whichever row is hovered, centered
	   on it, in the empty stretch between the tagline and the arrow. It never
	   takes the pointer, so the rows it overlaps stay hoverable. Only shown
	   where there's a mouse and the list is wide enough that the card misses
	   the longest tagline. */
	.hover-card {
		display: none;
		position: absolute;
		top: 0;
		right: 3.5rem;
		z-index: 2;
		width: 22rem;
		padding: 0.6rem;
		box-sizing: border-box;
		pointer-events: none;
		background: oklch(from #0b2a2c calc(l + 0.03) c h);
		border: 1px solid rgba(0, 242, 195, 0.28);
		border-radius: 16px;
		box-shadow:
			0 24px 60px rgba(0, 0, 0, 0.55),
			0 4px 14px rgba(0, 0, 0, 0.35);
		translate: 0 calc(var(--peek-y) - 50%);
		scale: 0.96;
		opacity: 0;
		transition:
			opacity 200ms ease,
			scale 200ms ease,
			translate 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: 32px;
		}
		img {
			display: block;
			width: 100%;
			height: auto;
			aspect-ratio: 16 / 9;
			object-fit: cover;
			border-radius: 10px;
			@supports (corner-shape: squircle) {
				corner-shape: squircle;
				border-radius: 20px;
			}
		}
		p {
			margin: 0.75rem 0.5rem 0.4rem;
			font-size: 0.85rem;
			line-height: 1.55;
			color: rgba(255, 255, 255, 0.8);
		}
		&.open {
			scale: 1;
			opacity: 1;
			transition:
				opacity 120ms ease,
				scale 160ms ease,
				translate 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
		}
	}
	@media (hover: hover) and (pointer: fine) {
		@container (min-width: 62rem) {
			.hover-card {
				display: block;
			}
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.hover-card {
			scale: 1;
			transition: opacity 150ms ease;
		}
	}
</style>
