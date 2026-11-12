<script lang="ts">
	import SectionShell from '../primitives/SectionShell.svelte';
	import YearMark from '../primitives/YearMark.svelte';
	import Reveal from '../primitives/Reveal.svelte';
	import DetailDialog, { type ShelfItem } from '../primitives/DetailDialog.svelte';
	import { ripple } from '@delightstack/utilities';
	import { imgSrcset } from '../media-variants';

	const CDN = 'https://cdn.brianschwabauer.com/media/';
	const ACCENT = '#00d6ff';

	// Each product's media in the order the long blocks used to show it.
	const TOWER_IMAGES = [
		'2016-01-01_tower_of_the_americas_panorama_app_screenshot_page_a1-home_page.avif',
		'2016-01-01_tower_of_the_americas_panorama-equirectangular.avif',
		'2016-01-01_tower_of_the_americas_panorama_app_screenshot_page_e1-panorama_page.avif',
		'2016-01-01_tower_of_the_americas_panorama_app_screenshot_page_e1-panorama_page_zoomed_in.avif',
		'2016-01-01_tower_of_the_americas_panorama_app_screenshot_page_g1-location_info_page.avif',
		'2016-01-01_tower_of_the_americas_panorama_app_screenshot_page_d3-view_story_page.avif',
		'2016-01-01_tower_of_the_americas_panorama_app_screenshot_page_b1-location_selection.avif',
	].map((file, i) => ({
		src: `${CDN}${file}`,
		width: i === 1 ? 2048 : 1920,
		height: i === 1 ? 1024 : 1080,
		alt: 'Tower of the Americas app screenshot',
	}));
	const TOWER_BTS = [
		{
			src: `${CDN}2016-06-08_tower_of_the_americas_virtual_tour_app-panorama_shoot_behind_the_scenes-brian_with_camera.avif`,
			width: 1080,
			height: 608,
			alt: 'Brian shooting the panorama',
		},
		{
			src: `${CDN}2016-06-30_tower_of_the_americas_virtual_tour_app-demo_video_on_tablet-rotate_tablet_360.avif`,
			width: 1080,
			height: 608,
			alt: 'Demo on the tablet',
		},
	];
	const TAPNOTION_SHOTS = [
		'2017-01-01_tapnotion_app_screenshot_home_page-scores.avif',
		'2017-01-01_tapnotion_app_screenshot_game-item-multiple_choice.avif',
		'2017-01-01_tapnotion_app_screenshot_challenge_page-completed_level.avif',
		'2017-01-01_tapnotion_app_screenshot_game_over-win.avif',
		'2017-01-01_tapnotion_app_screenshot_milestone-start.avif',
		'2017-01-01_tapnotion_app_screenshot_question-multiple_choice-answer_revealed.avif',
	].map((file) => ({
		src: `${CDN}${file}`,
		width: 375,
		height: 812,
		alt: 'TapNotion screenshot',
	}));
	const ENGAGEMENT_IMAGES: Array<{
		src: string;
		width?: number;
		height?: number;
		alt: string;
	}> = [
		{
			src: `${CDN}2016-01-01_engagement_grower_settings_page_mockup.avif`,
			width: 1787,
			height: 2048,
			alt: 'Engagement Grower settings page',
		},
		{
			src: `${CDN}2016-01-01_engagement_grower_settings_page_addons_mockup.avif`,
			width: 1787,
			height: 2048,
			alt: 'Engagement Grower add-ons settings',
		},
		{
			src: `${CDN}2016-01-01_engagement_grower_infinite_scroll_settings_page_mockup.avif`,
			width: 1787,
			height: 2048,
			alt: 'Engagement Grower infinite-scroll settings',
		},
		{
			src: `${CDN}2016-01-01_engagement_grower-fresh_content_addon_animation_for_website.gif`,
			alt: 'Engagement Grower fresh-content add-on animation',
		},
	];

	type Product = {
		id: string;
		name: string;
		tag: string;
		line: string;
		/** First image of the project, if it has any media at all. */
		thumb?: { src: string; alt: string; width?: number; height?: number };
		/** Tall screenshots are letterboxed rather than cropped to a sliver. */
		fit?: 'cover' | 'contain';
	};

	// The compact row. Each card opens the detail dialog at its product, which
	// holds the full story and every photo; the dialog's items are in card
	// order.
	const PRODUCTS: Product[] = [
		{
			id: 'tower-of-the-americas',
			name: 'Tower of the Americas',
			tag: 'KIOSK APP',
			line: "A kiosk app for the San Antonio tower. Point the tablet out the window and it labels what you're looking at.",
			thumb: TOWER_IMAGES[0],
		},
		{
			id: 'tapnotion',
			name: 'TapNotion',
			tag: 'PRODUCT',
			line: 'A swipe-based flashcard game that trains new waiters and bartenders on the menu.',
			thumb: TAPNOTION_SHOTS[0],
			fit: 'contain',
		},
		{
			id: 'engagement-grower',
			name: 'Engagement Grower',
			tag: 'PLUGIN',
			line: 'A WordPress plugin that learned which related posts people actually clicked.',
			thumb: ENGAGEMENT_IMAGES[0],
			fit: 'contain',
		},
		{
			id: 'wyoti',
			name: 'Wyoti',
			tag: 'AGENCY',
			line: 'The WordPress agency I partnered with after Engagement Grower.',
		},
	];
	// The same four products with the long blocks' full copy and media.
	const DETAILS: ShelfItem[] = [
		{
			id: 'tower-of-the-americas',
			title: 'Tower of the Americas',
			year: '2016',
			kind: 'KIOSK APP',
			thumb: TOWER_IMAGES[0].src,
			thumb_alt: TOWER_IMAGES[0].alt,
			images: [...TOWER_IMAGES.slice(1), ...TOWER_BTS],
			body: [
				"I was hired to build an immersive companion app for The Tower of the Americas (in San Antonio). The idea: visitors get a tablet on a kiosk mount, point it where they're looking out the windows, and the app shows them a 360 panorama with landmark labels they can tap to learn more.",
				"I went up the tower, shot photos in every direction, stitched them into a massive 360 panorama, and built the whole thing in Angular. The tablet's compass tracked which way it was pointed and matched that to the panorama angle. Tap a landmark, get a video and info card.",
			],
		},
		{
			id: 'tapnotion',
			title: 'TapNotion',
			year: '2017–2019',
			kind: 'PRODUCT',
			thumb: TAPNOTION_SHOTS[0].src,
			thumb_alt: TAPNOTION_SHOTS[0].alt,
			images: TAPNOTION_SHOTS.slice(1),
			body: [
				'A swipe-based flashcard game to onboard waiters and bartenders. A restaurant owner sets up their menu and drinks in an admin dashboard, then invites new hires. The new hire learns through a quick flashcard game with left/right swipes, points for correct answers, points for speed, and immediate review of anything they got wrong. Owners see employee progress in the dashboard.',
			],
		},
		{
			id: 'engagement-grower',
			title: 'Engagement Grower',
			year: '2016–2017',
			kind: 'PLUGIN',
			thumb: ENGAGEMENT_IMAGES[0].src,
			thumb_alt: ENGAGEMENT_IMAGES[0].alt,
			images: ENGAGEMENT_IMAGES.slice(1),
			body: [
				"A WordPress plugin that picks suggested posts intelligently. It tracks impressions, clicks, and bounce rate on each suggestion, builds a model from that data, and serves the ones with the best signal. The plugin didn't break out commercially. The data pipeline was a good build.",
			],
		},
		{
			id: 'wyoti',
			title: 'Wyoti',
			year: '2017–2018',
			kind: 'AGENCY',
			body: [
				'Spun out of the Engagement Grower work — I partnered with Wyoti to build custom WordPress sites and plugins for clients.',
			],
		},
	];

	let dialog = $state<ReturnType<typeof DetailDialog>>();
	let cards = $state<HTMLUListElement>();

	// `loading="lazy"` inside a `content-visibility: auto` section doesn't
	// reliably start the fetch when the section arrives on screen without a
	// scroll (a #hash landing, a scrubber jump) — see LazyMedia. Once the row
	// comes near, promote its four thumbnails to eager. Reassigning `src` is
	// what restarts a deferred fetch in WebKit.
	$effect(() => {
		const el = cards;
		if (!el || typeof IntersectionObserver === 'undefined') return;
		const obs = new IntersectionObserver(
			(entries) => {
				if (!entries.some((e) => e.isIntersecting)) return;
				for (const img of el.querySelectorAll('img')) {
					if (img.loading !== 'lazy') continue;
					img.loading = 'eager';
					const src = img.getAttribute('src');
					if (src && !img.complete) img.src = src;
				}
				obs.disconnect();
			},
			{ rootMargin: '600px 0px' },
		);
		obs.observe(el);
		return () => obs.disconnect();
	});
</script>

<SectionShell id="entrepreneurship" year="2017" label="Entrepreneurship" theme="entr">
	<!--
	  The board, after somebody has half-wiped it. Boxes and arrows with no labels
	  in them — a diagram you can read the *shape* of but not the content of,
	  which is exactly what the year looked like from inside it. The smears are
	  what makes it a whiteboard rather than a flowchart: nothing here came off
	  cleanly.
	-->
	<svg
		class="board"
		viewBox="0 0 1200 800"
		preserveAspectRatio="xMidYMid meet"
		aria-hidden="true">
		<defs>
			<!-- The eraser, as a mask rather than a blend: white keeps, black
			     removes, and the blur on the strokes is what turns "wiped" into
			     "smeared". A blend mode can't subtract in CSS — only a mask can. -->
			<mask id="board-wipe">
				<rect width="1200" height="800" fill="#fff" />
				<g class="wipe">
					<path d="M40 300 C 300 210, 620 330, 1160 220" />
					<path d="M60 520 C 340 430, 700 560, 1180 470" />
					<path d="M20 700 C 380 620, 760 730, 1190 660" />
				</g>
			</mask>
		</defs>
		<g class="ink" mask="url(#board-wipe)">
			<rect x="88" y="96" width="190" height="92" rx="6" />
			<rect x="430" y="70" width="150" height="80" rx="6" />
			<rect x="760" y="140" width="210" height="98" rx="6" />
			<rect x="180" y="380" width="170" height="86" rx="6" />
			<rect x="560" y="430" width="230" height="104" rx="6" />
			<rect x="880" y="580" width="160" height="80" rx="6" />
			<circle cx="380" cy="250" r="46" />
			<circle cx="1010" cy="380" r="34" />
			<path d="M278 142 C 340 142, 360 110, 430 110" />
			<path d="M580 110 C 660 110, 690 170, 760 180" />
			<path d="M380 296 C 380 340, 300 350, 265 380" />
			<path d="M350 420 C 450 420, 470 450, 560 470" />
			<path d="M790 500 C 850 510, 850 560, 880 600" />
			<path d="M866 238 C 900 290, 980 300, 1008 346" />
			<!-- Arrowheads, drawn as two strokes because that is how a marker draws
			     one — you never lift and fill a triangle. -->
			<path d="M420 108 l-14 -7 M420 112 l-14 8" />
			<path d="M756 178 l-13 -9 M754 182 l-11 10" />
			<path d="M556 468 l-14 -6 M556 472 l-13 9" />
		</g>
	</svg>

	<div class="container">
		<Reveal>
			<YearMark year="2017" subtitle="Entrepreneurship" color="#00d6ff" />
		</Reveal>

		<div class="lockup">
			<Reveal>
				<h2 class="title">
					I stopped
					<br />
					<span class="cross">selling time.</span>
					<br />
					<span class="grad">I started building things.</span>
				</h2>
				<p class="lede">
					Somewhere in this stretch I stopped thinking of myself as a freelancer and
					started thinking of myself as an entrepreneur. I wanted to build products, not
					deliver projects. I wanted to make things that could keep running without me
					there.
				</p>
				<p class="lede">
					Jordan and I were living in Texas by then. She was a residence director at Texas
					State, I was building my first products, and in the summer we floated the
					Guadalupe River.
				</p>
			</Reveal>
		</div>

		<!-- The products, kept small: they are context for the post-mortem below,
		     which is the point of the chapter. -->
		<Reveal variant="up">
			<ul class="products" bind:this={cards}>
				{#each PRODUCTS as product, i (product.id)}
					<li>
						<button
							type="button"
							class="card"
							aria-haspopup="dialog"
							onclick={(e) => dialog?.open(i, e.currentTarget)}
							{@attach ripple()}>
							{#if product.thumb}
								<span class="thumb">
									<img
										src={product.thumb.src}
										srcset={imgSrcset(product.thumb.src)}
										sizes="(width < 36rem) 34vw, (width < 64rem) 50vw, 25vw"
										alt=""
										width={product.thumb.width}
										height={product.thumb.height}
										style:object-fit={product.fit ?? 'cover'}
										loading="lazy"
										decoding="async" />
								</span>
							{:else}
								<span class="type-face" aria-hidden="true">{product.name}</span>
							{/if}
							<span class="text">
								<span class="tag">{product.tag}</span>
								<span class="name">{product.name}</span>
								<span class="line">{product.line}</span>
								<span class="more">
									More <span class="arrow" aria-hidden="true">→</span>
								</span>
							</span>
						</button>
					</li>
				{/each}
			</ul>
		</Reveal>

		<!-- The honest accounting comes after the products, once the reader has
		     met the things being accounted for. Dressed as the section's own
		     furniture: circled on the whiteboard in the same red marker that
		     crossed out "selling time." in the title. -->
		<Reveal>
			<aside class="lessons" id="post-mortem">
				<h3 class="lessons-title">The post-mortem</h3>
				<p>
					For the most part, these products weren't successes. The failures weren't solely
					on me — I built them in partnership with others. I did however learn a lot of
					lessons.
				</p>
				<p>
					TapNotion was a decent product that nobody ever paid for, and I still can't
					untangle how much of that was the build and how much was the sell. Engagement
					Grower taught me the harder one: a well-built product that doesn't solve a
					problem people actually feel isn't a marketing problem — it's the wrong idea,
					executed well.
				</p>
				<p>Every one of them donated lessons to my next project.</p>
			</aside>
		</Reveal>
	</div>

	<DetailDialog bind:this={dialog} items={DETAILS} accent={ACCENT} />
</SectionShell>

<style>
	:global([data-theme='entr']) {
		background:
			radial-gradient(ellipse at 20% 0%, rgba(0, 214, 255, 0.08), transparent 50%),
			radial-gradient(ellipse at 80% 100%, rgba(255, 102, 204, 0.06), transparent 50%),
			linear-gradient(180deg, #050a14, #07101f 50%, #050810);
		color: #e0f1fa;
	}
	/*
	 * Drawn at its own proportions rather than stretched to the section's.
	 * `slice` on a section several screens tall crops to a sliver of the board
	 * and magnifies it, which turned a diagram into two enormous arcs; `meet`
	 * keeps the whole board legible as a board. It occupies the top of the
	 * section — a whiteboard is a thing on a wall, not a texture over everything.
	 */
	.board {
		position: absolute;
		top: 3%;
		left: 0;
		width: 100%;
		height: auto;
		pointer-events: none;
		/* Pulled right back. At 0.4 the diagram was legible enough that you read
		   the boxes instead of the copy in front of them — a background you can
		   follow is a competing subject. This is the level where you notice there
		   is *something* on the wall and then stop looking at it. */
		opacity: 0.16;
		/* And kept out of the middle column entirely. */
		mask-image: linear-gradient(
			90deg,
			#000,
			rgba(0, 0, 0, 0.25) 28%,
			rgba(0, 0, 0, 0.25) 72%,
			#000
		);
	}
	.ink {
		fill: none;
		stroke: #00d6ff;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
		opacity: 0.3;
	}
	/*
	 * The eraser strokes, inside the mask. Black removes; the blur is what stops
	 * the result reading as three clean stripes and makes it a smear instead.
	 * Not quite opaque, so the ink survives faintly even where the cloth went —
	 * a board nobody has cleaned properly since the first meeting.
	 */
	.wipe {
		fill: none;
		stroke: rgba(0, 0, 0, 0.88);
		stroke-width: 110;
		stroke-linecap: round;
		filter: blur(26px);
	}

	.container {
		max-width: 80rem;
		margin: 0 auto;
		padding: 0 clamp(1rem, 3vw, 2rem);
		position: relative;
		z-index: 1;
	}

	.lockup {
		margin-bottom: 4rem;
	}
	.title {
		font-size: clamp(2.4rem, 7vw, 5rem);
		font-weight: 900;
		line-height: 1;
		letter-spacing: -0.03em;
		margin: 0 0 1rem;
		text-wrap: balance;
		@media (max-width: 768px) {
			line-height: 1.1;
		}
		/* The authored breaks split the sentence for wide screens; on a phone
		   each piece wraps again and strands a word alone on a line — drop the
		   breaks there and let `balance` find even lines on its own. */
		br {
			@media (width < 48rem) {
				display: none;
			}
		}
	}
	.cross {
		position: relative;
		opacity: 0.6;
		@media (max-width: 768px) {
			opacity: 1;
		}
	}
	.cross::after {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		top: 52%;
		height: 4px;
		background: #ff6688;
		transform: skewY(-3deg);
		@media (max-width: 768px) {
			display: none;
		}
	}
	.grad {
		color: oklch(from #00f2c3 0.82 calc(c * 0.9) h);
	}
	.lede {
		font-size: clamp(1.05rem, 1.5vw, 1.2rem);
		line-height: 1.6;
		max-width: 44rem;
	}
	.lessons {
		margin: 6rem auto 1rem;
		max-width: 44rem;
		padding: 2rem 2.4rem 2.2rem;
		font-size: clamp(1.05rem, 1.5vw, 1.2rem);
		line-height: 1.6;
		/* Hand-drawn ellipse: mismatched radii wobble the stroke the way a
		   marker circle never quite closes evenly. Same red as .cross above. */
		border: 2.5px solid rgba(255, 102, 136, 0.55);
		border-radius: 255px 25px 225px 25px / 25px 225px 25px 255px;
		rotate: -0.5deg;

		p {
			margin: 0 0 1em;
		}
		p:last-child {
			margin-bottom: 0;
		}
	}
	.lessons-title {
		margin: 0 0 1.2rem;
		font-size: 1.5rem;
		font-weight: 900;
		letter-spacing: -0.02em;
		display: inline-block;
		position: relative;

		&::after {
			content: '';
			position: absolute;
			left: 0;
			right: -0.3em;
			bottom: -0.1em;
			height: 4px;
			background: #ff6688;
			transform: skewY(-2deg);
		}
	}

	/*
	 * Four small cards in one row: thumbnail flush to the card's top edge, then
	 * a mono tag, the name, one line, and a quiet "More →" that says the card
	 * opens. Two by two on tablets, one column on phones. Kept a step quieter
	 * than the post-mortem they set up.
	 */
	.products {
		--accent: #00d6ff;
		--radius: 12px;
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: clamp(0.75rem, 1.6vw, 1.25rem);

		@media (width < 64rem) {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		@media (width < 36rem) {
			grid-template-columns: minmax(0, 1fr);
		}
		> li {
			display: flex;
		}
	}

	.card {
		appearance: none;
		position: relative;
		display: flex;
		flex-direction: column;
		width: 100%;
		margin: 0;
		padding: 0;
		border: 0;
		overflow: hidden;
		font: inherit;
		color: inherit;
		text-align: start;
		cursor: pointer;
		border-radius: var(--radius);
		background: oklch(from var(--accent) 0.2 calc(c * 0.25) h / 0.35);
		box-shadow: inset 0 0 0 1px oklch(from var(--accent) l c h / 0.12);
		transition:
			background-color 300ms ease,
			box-shadow 300ms ease,
			translate 200ms ease,
			scale 200ms ease;

		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: calc(var(--radius) * 2);
		}

		&:hover {
			transition-duration: 0s; /* instant on hover-in; animates on hover-out */
			background-color: oklch(from var(--accent) 0.26 calc(c * 0.3) h / 0.5);
			box-shadow: inset 0 0 0 1px oklch(from var(--accent) l c h / 0.4);
		}
		&:hover img {
			transition-duration: 0s;
			filter: none;
		}
		&:hover .more {
			transition-duration: 0s;
			color: oklch(from var(--accent) 0.92 calc(c * 0.6) h);
		}
		&:hover .arrow {
			transition-duration: 0s;
			translate: 3px 0;
		}
		&:active {
			translate: 0 2px;
			scale: 0.98;
		}
		&:focus-visible {
			outline: 2px solid oklch(from var(--accent) 0.85 c h);
			outline-offset: 3px;
		}
	}

	.thumb {
		display: block;
		aspect-ratio: 16 / 10;
		/* A flex item: without these its automatic minimum height is the tall
		   screenshot's own, and the ratio loses. */
		min-height: 0;
		overflow: hidden;
		/* A plain well, so letterboxed phone shots sit on the same ground as the
		   cropped ones. */
		background: oklch(from var(--accent) 0.16 calc(c * 0.2) h);

		img {
			display: block;
			width: 100%;
			height: 100%;
			/* A notch under full strength at rest; the card wakes up on hover. */
			filter: saturate(0.9) brightness(0.9);
			transition: filter 300ms ease;
		}
	}
	/* No image: the name set large on a tinted panel the size of a thumbnail,
	   so the row stays even. */
	.type-face {
		aspect-ratio: 16 / 10;
		display: flex;
		align-items: flex-end;
		padding: 0.9rem 1rem;
		background: oklch(from var(--accent) 0.26 calc(c * 0.4) h);
		font-size: clamp(1.6rem, 2.4vw, 2rem);
		font-weight: 900;
		letter-spacing: -0.02em;
		line-height: 1;
		color: oklch(from var(--accent) 0.86 calc(c * 0.35) h);
	}
	.text {
		display: flex;
		flex: 1;
		flex-direction: column;
		padding: 0.9rem 1rem 1rem;
	}
	.tag {
		margin-bottom: 0.35rem;
		font-family: var(--font-mono);
		font-size: 0.64rem;
		letter-spacing: 0.22em;
		line-height: 1.4;
		color: oklch(from var(--accent) 0.8 calc(c * 0.7) h);
	}
	.name {
		margin: 0 0 0.35rem;
		font-size: 1.05rem;
		font-weight: 800;
		line-height: 1.25;
	}
	.line {
		font-size: 0.9rem;
		line-height: 1.5;
		color: rgb(224 241 250 / 0.75);
	}
	/* Pinned to the floor of the card, so all four line up across the row. */
	.more {
		margin-top: auto;
		padding-top: 0.85rem;
		font-family: var(--font-mono);
		font-size: 0.66rem;
		font-weight: 600;
		letter-spacing: 0.22em;
		line-height: 1.4;
		text-transform: uppercase;
		color: oklch(from var(--accent) 0.78 calc(c * 0.7) h);
		transition: color 300ms ease;
	}
	.arrow {
		display: inline-block;
		transition: translate 200ms cubic-bezier(0.25, 1, 0.5, 1);
	}

	/* One column on a phone: each card turns sideways, a small picture beside
	   its text, so four of them stay a short run rather than four screens. */
	@media (width < 36rem) {
		.card {
			flex-direction: row;
		}
		.thumb,
		.type-face {
			position: relative;
			flex: 0 0 34%;
			/* Here the text decides the height. */
			aspect-ratio: auto;
		}
		/* Out of flow, so a tall phone screenshot can't set the card's height. */
		.thumb img {
			position: absolute;
			inset: 0;
		}
		.type-face {
			padding: 0.7rem;
			font-size: 1.25rem;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.card {
			transition-property: background-color, box-shadow;
		}
		.card:active {
			translate: none;
			scale: none;
		}
		.arrow {
			transition: none;
		}
		.card:hover .arrow {
			transition-duration: 0s;
			translate: none;
		}
	}
</style>
