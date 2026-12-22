<script lang="ts">
	import { ripple } from '@delightstack/utilities';
	import { onMount, tick } from 'svelte';
	import {
		FEATURES,
		GAMES_2010,
		GAMES_2011,
		NO_BROADCAST,
		NO_TOURNAMENT,
		SPONSORS,
		TOURNAMENT_DAYS,
		VIDEO_PAGES,
		videoSrc,
	} from './videos.ts';

	/**
	 * KSMS Central Command, the 2010 Flash Catalyst site, as real HTML.
	 *
	 * The original was one fixed 1000 x 750 picture. Everything here is placed
	 * with its original coordinates in units of `--u`, a thousandth of the
	 * stage's width; on a phone the panels stack instead.
	 */
	type View =
		| 'start'
		| 'intro'
		| 'home'
		| 'live'
		| 'shows'
		| 'extras'
		| 'palooza'
		| 'rps';
	const TITLES: Partial<Record<View, string>> = {
		home: 'Central Command',
		live: 'Live Broadcasts',
		shows: 'Shows',
		extras: 'Extras',
		palooza: 'Southapalooza',
		rps: 'Rock Paper Scissors',
	};

	let view = $state<View>('start');
	let grid_page = $state(0);
	let feature = $state(0);
	let feature_held = $state(false);
	let sponsor = $state(0);
	let watching = $state<{ id: string; title: string }>();

	let stage = $state<HTMLElement>();
	let intro = $state<HTMLVideoElement>();
	let popup = $state<HTMLDialogElement>();
	let is_visible = $state(true);
	let is_calm = $state(false);

	const is_open = $derived(view !== 'start' && view !== 'intro');
	const is_moving = $derived(is_open && is_visible && !watching && !is_calm);
	const has_sponsors = $derived(view === 'home' || view === 'shows' || view === 'extras');

	onMount(() => {
		is_calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const observer = new IntersectionObserver(([entry]) => {
			is_visible = entry.isIntersecting;
		});
		if (stage) observer.observe(stage);
		return () => observer.disconnect();
	});

	$effect(() => {
		if (!is_moving || feature_held || view !== 'home') return;
		const timer = setInterval(() => (feature = (feature + 1) % FEATURES.length), 6000);
		return () => clearInterval(timer);
	});
	$effect(() => {
		if (!is_moving || !has_sponsors) return;
		const timer = setInterval(() => (sponsor = (sponsor + 1) % SPONSORS.length), 5000);
		return () => clearInterval(timer);
	});

	function start() {
		view = 'intro';
		intro?.play().catch(() => go('home'));
	}
	function go(to: View) {
		intro?.pause();
		view = to;
		feature_held = false;
		if (!stage) return;
		// On a phone the page is taller than the screen, so begin at its top.
		if (stage.getBoundingClientRect().top < 0) stage.scrollIntoView({ block: 'start' });
	}
	async function watch(id: string, title: string) {
		watching = { id, title };
		await tick();
		popup?.showModal();
	}

	/** A muted loop that only runs while the page around it is on screen. */
	const loop = (is_running: boolean) => (el: HTMLVideoElement) => {
		if (is_running) el.play().catch(() => {});
		else el.pause();
	};
	const box = (x: number, y: number, w: number, h: number) =>
		`--x:${x};--y:${y};--w:${w};--h:${h}`;
</script>

{#snippet film(name: string)}
	<video
		muted
		loop
		playsinline
		preload="metadata"
		aria-hidden="true"
		{@attach loop(is_moving)}>
		<source src="/ksms/{name}-av1.mp4" type={'video/mp4; codecs="av01.0.04M.08"'} />
		<source src="/ksms/{name}-h264.mp4" type="video/mp4" />
	</video>
{/snippet}

{#snippet panel_title(text: string)}
	<h3>{text}</h3>
{/snippet}

{#snippet picture(name: string, title: string, onclick: () => void, style: string)}
	<button class="picture" {style} {onclick} {@attach ripple()}>
		<img src="/ksms/{name}.avif" alt="" loading="lazy" />
		<span>{title}</span>
	</button>
{/snippet}

<div class="frame">
	<section
		class="stage"
		class:open={is_open}
		aria-label="KSMS Central Command"
		bind:this={stage}>
		{#if !is_open}
			<div class="opening">
				<button class="word skip" onclick={() => go('home')} {@attach ripple()}>
					Menu
				</button>
				<div class="screen">
					<!-- svelte-ignore a11y_media_has_caption -->
					<video
						bind:this={intro}
						poster="/ksms/intro.avif"
						playsinline
						preload="metadata"
						onended={() => go('home')}>
						<source
							src="/ksms/intro-av1.mp4"
							type={'video/mp4; codecs="av01.0.04M.08"'} />
						<source src="/ksms/intro-h264.mp4" type="video/mp4" />
					</video>
					{#if view === 'start'}
						<button
							class="begin"
							aria-label="Enter the site"
							onclick={start}
							{@attach ripple()}>
							<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
						</button>
					{/if}
				</div>
			</div>
		{:else}
			<div class="backdrop">{@render film('background')}</div>

			<header>
				<button class="logo" onclick={() => go('home')} {@attach ripple()}>KSMS-</button>
				<div class="names">
					<p class="school">Shawnee Mission South</p>
					<h2>{TITLES[view]}</h2>
				</div>
				{#if view !== 'home'}
					<button class="word back" onclick={() => go('home')} {@attach ripple()}>
						Menu
					</button>
				{/if}
			</header>

			<nav class="panel" style={box(690, 9, 300, 220)} aria-label="KSMS">
				<button onclick={() => go('shows')} {@attach ripple()}>
					<span class="loop">{@render film('button-shows')}</span>
					Shows
				</button>
				<button onclick={() => go('live')} {@attach ripple()}>
					<span class="loop">{@render film('button-live')}</span>
					Live Broadcasts
				</button>
				<a href="/hall-view" {@attach ripple()}>
					<span class="loop">{@render film('button-hallview')}</span>
					KSMS HallView
				</a>
				<button onclick={() => go('extras')} {@attach ripple()}>
					<span class="loop">{@render film('button-extras')}</span>
					Extras
				</button>
			</nav>

			{#if has_sponsors}
				<section class="panel sponsors" style={box(692, 239, 300, 105)}>
					{@render panel_title('KSMS Sponsors')}
					<div class="logos" data-md="skip">
						{#each SPONSORS as group, i (i)}
							<div class:shown={i === sponsor} aria-hidden={i !== sponsor}>
								{#each group as [name, file, x, y, w] (file)}
									<img
										src="/ksms/sponsor-{file}.avif"
										alt={name}
										style="--x:{x};--y:{y - 20};--w:{w}" />
								{/each}
							</div>
						{/each}
					</div>
				</section>
			{/if}

			{#key view}
				<div class="page">
					{#if view === 'home'}
						<!-- svelte-ignore a11y_no_static_element_interactions -->
						<div
							class="features"
							style={box(10, 72, 670, 270)}
							onpointerenter={() => (feature_held = true)}
							onpointerleave={() => (feature_held = false)}>
							{#each FEATURES as item, i (item.image)}
								<button
									class:shown={i === feature}
									inert={i !== feature}
									disabled={!item.video && !item.page}
									onclick={() => {
										if (item.page) go(item.page);
										else if (item.video) watch(item.video, item.title);
									}}
									{@attach ripple({ enabled: !!(item.video || item.page) })}>
									<img src="/ksms/{item.image}.avif" alt="" />
									<span class="caption">
										<b>{item.title}</b>
										{item.caption}
									</span>
								</button>
							{/each}
						</div>

						<section
							class="panel grid"
							style={box(12, 356, 978, 380)}
							aria-label="Videos">
							<button
								class="turn left"
								aria-label="Previous videos"
								onclick={() =>
									(grid_page = (grid_page + VIDEO_PAGES.length - 1) % VIDEO_PAGES.length)}
								{@attach ripple()}>
							</button>
							{#key grid_page}
								<ul>
									{#each VIDEO_PAGES[grid_page] as video, i (video?.id ?? i)}
										<li class:gap={!video}>
											{#if video}
												<button
													disabled={video.has_video === false}
													onclick={() => watch(video.id, video.title)}
													{@attach ripple({ enabled: video.has_video !== false })}>
													<img src="/ksms/thumbs/{video.id}.avif" alt="" />
													<span>
														{video.title}
														{#if video.is_new}<b>NEW!</b>{/if}
													</span>
												</button>
											{/if}
										</li>
									{/each}
								</ul>
							{/key}
							<button
								class="turn right"
								aria-label="More videos"
								onclick={() => (grid_page = (grid_page + 1) % VIDEO_PAGES.length)}
								{@attach ripple()}>
							</button>
						</section>
						<p class="credit">Site Developed and Designed By&nbsp; Brian Schwabauer</p>
					{:else if view === 'live'}
						<section class="panel" style={box(10, 72, 670, 157)}>
							{@render panel_title('Live Video')}
							<div class="beside">
								{@render picture(
									'live',
									'',
									() => watch(NO_BROADCAST, 'Live Video'),
									box(0, 0, 186, 124),
								)}
								<p>
									<b>
										Use the link to the leff to watch live broadcasts of SMS sports games
									</b>
									Most of the time, the broadcast starts 15 min before the game. The quality
									is lowered for the live broadcast. Right after the game a recording will be
									available using the live video link, and a higher quality version will be
									available a few days after the event using the recorded video links below
								</p>
							</div>
						</section>
						<section class="panel" style={box(10, 240, 980, 243)}>
							{@render panel_title('Recorded Broadcast Video 2010-2011')}
							<div class="games">
								{#each GAMES_2011 as [file, title] (file)}
									{@render picture(
										file,
										title,
										() => watch(NO_BROADCAST, title),
										box(0, 0, 160, 107),
									)}
								{/each}
							</div>
						</section>
						<section class="panel" style={box(10, 493, 486, 247)}>
							{@render panel_title('Recorded Broadcast Video 2009-2010')}
							<div class="games">
								{#each GAMES_2010 as [file, title] (file)}
									{@render picture(
										file,
										title,
										() => watch(NO_BROADCAST, title),
										box(0, 0, 225, 150),
									)}
								{/each}
							</div>
						</section>
						<section class="panel small" style={box(506, 493, 484, 247)}>
							{@render panel_title('Broadcast DVD’s')}
							<p>
								If you would like to buy a DVD for $10 of one of the above broadcasts,
								then email KSMS at:
							</p>
							<p>contactus@southksms.com</p>
							<p>
								The quality of the broadcast online is lowered so it will download fast,
								but the DVD provides full quality. Also, after the season , a DVD of all
								the games broadcasted by KSMS might fit on one DVD and be available.
							</p>
						</section>
					{:else if view === 'shows'}
						<section class="panel" style={box(10, 72, 670, 200)}>
							{@render panel_title('KSMS Block Party')}
							<div class="beside small">
								{@render picture(
									'block-party',
									'',
									() => watch('block-party', 'KSMS Block Party'),
									box(0, 0, 325, 150),
								)}
								<p>
									KSMS Block Party is a show unlike any other. It is designed much like
									Saturday Night Live,with hilarious recorded videos and other live
									segments. The show features live performances by The Shade, the SMS
									Improv Troupe, and Stand-Up Comedy.
								</p>
							</div>
						</section>
						<section class="panel" style={box(10, 285, 670, 200)}>
							{@render panel_title('KSMS 2011 Show 3')}
							<div class="beside small">
								<img class="photo" src="/ksms/show-3.avif" alt="KSMS 2011 Show 3" />
								<p>KSMS 2011 Show 3</p>
							</div>
						</section>
						<section class="panel" style={box(10, 498, 670, 200)}>
							{@render panel_title('Encounter Shawnee Mission- KSMS Show 2')}
							<div class="beside small">
								<img
									class="photo"
									src="/ksms/show-2.avif"
									alt="A skeleton holding a KSMS microphone" />
								<p>Encounter Shawnee Mission- KSMS Show 2</p>
							</div>
						</section>
					{:else if view === 'extras'}
						<section
							class="panel tiles"
							style={box(10, 72, 670, 150)}
							aria-label="Extras">
							<a href="/games/scott-hirons-experience" {@attach ripple()}>
								<img src="/ksms/extras-games.avif" alt="" />
								Games
							</a>
							<button onclick={() => go('palooza')} {@attach ripple()}>
								<img src="/ksms/extras-southapalooza.avif" alt="" />
								Southapalooza
							</button>
							<button onclick={() => go('rps')} {@attach ripple()}>
								<img src="/ksms/extras-rps.avif" alt="" />
								RPS Tournament
							</button>
							<a
								href="https://www.youtube.com/user/southksms"
								target="_blank"
								rel="noopener"
								{@attach ripple()}>
								<img src="/ksms/extras-youtube.avif" alt="" />
								Youtube Page
							</a>
						</section>
						<section class="panel" style={box(10, 235, 670, 230)}>
							{@render panel_title('Tryout Info')}
							<p>
								Tryouts are held in the fall and the spring. You tryout to get on next
								year's staff. The tryout process includes:
							</p>
							<p>
								Making a storyboard
								<br />
								Doing a stand-up on camera
								<br />
								Doing a five minute radio show
							</p>
						</section>
						<section class="panel" style={box(692, 355, 298, 110)}>
							{@render panel_title('KSMS Contact Info')}
							<p>
								If you have any questions or comments, then email us at
								contactus@southksms.com
							</p>
						</section>
					{:else if view === 'palooza'}
						<section class="panel" style={box(10, 72, 670, 268)}>
							{@render panel_title('JEA Southapalooza Seminar')}
							<div class="beside small">
								{@render picture(
									'southapalooza-jea',
									'',
									() => watch(NO_BROADCAST, 'JEA Southapalooza Seminar'),
									box(0, 0, 314, 209),
								)}
								<p>
									For the first year in KSMS history, we hosted a seminar at the national
									JEA convention in Kansas City on November 13, 2010. The seminar went
									through the requirements needed to make your own live interactive video
									event. Along with learning, participants had a great time playing games,
									winning prizes, and singing to favorite songs. Southapalooza uses fairly
									cheap equipment in a creative way to create a great show.
								</p>
							</div>
						</section>
						<section class="panel" style={box(10, 351, 670, 268)}>
							{@render panel_title('Lunch Room Southapalooza 2009')}
							<div class="beside small">
								{@render picture(
									'southapalooza',
									'',
									() => watch(NO_BROADCAST, 'Lunch Room Southapalooza 2009'),
									box(0, 0, 314, 209),
								)}
								<p>
									Southapalooza is a game show put on by KSMS during Lunch. It is a three
									day event and includes games, prizes, and fun movie clips. The 2009-2010
									School year was the first year of Southapalooza. To get a feel of what
									it is like watch the video to the left. Due to some technical
									difficulties the video is cropped and there are some sound issues.
								</p>
							</div>
						</section>
						<section class="panel small" style={box(10, 632, 670, 108)}>
							{@render panel_title('Future Southapalooza Events')}
							<p>
								The next Southapalooza Event will most likely be held in Spring 2011. It
								will be a three day event and will most likely end on a big Southapalooza
								Show after school on a Friday. Be looking for anouncements regarding
								Southapalooza in the future.
							</p>
						</section>
					{:else if view === 'rps'}
						<section class="panel" style={box(10, 72, 670, 268)}>
							{@render panel_title('KSMS’s Annual Rock Paper Scissors Tournament')}
							<div class="tournament">
								<p>
									Every year KSMS hosts the annual Rock, Paper, Scissors Tournament. 64
									people from each lunch play RPS to become the ultimate champion.
									<b>
										Click on the links to the left to watch the recording of each days
										tournament.
									</b>
									The recordings will not be available until after school the same day.
								</p>
								{#each [1, 2] as lunch (lunch)}
									<div>
										<h4>Lunch {lunch}</h4>
										{#each TOURNAMENT_DAYS as day (day)}
											<button
												class="word"
												onclick={() => watch(NO_TOURNAMENT, `Lunch ${lunch}, ${day}`)}
												{@attach ripple()}>
												{day}
											</button>
										{/each}
									</div>
								{/each}
								<button
									class="word championship"
									onclick={() => watch(NO_TOURNAMENT, 'Championship')}
									{@attach ripple()}>
									Championship
								</button>
							</div>
						</section>
						<section class="panel" style={box(692, 242, 298, 150)}>
							{@render panel_title('Official RPS Rules')}
							<p>
								1. No Verticle Paper
								<br />
								2. No Horizontal Scissors
								<br />
								3. Games are played best two out of three
							</p>
							<p>More Rules to Come</p>
						</section>
					{/if}
				</div>
			{/key}
		{/if}
	</section>
</div>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog
	bind:this={popup}
	aria-label={watching?.title}
	onclick={(event) => event.target === popup && popup?.close()}
	onclose={() => (watching = undefined)}>
	{#if watching}
		<div class="player">
			<button class="word close" onclick={() => popup?.close()} {@attach ripple()}>
				Close <span aria-hidden="true">✕</span>
			</button>
			<!-- svelte-ignore a11y_media_has_caption -->
			<video src={videoSrc(watching.id)} controls autoplay playsinline></video>
		</div>
	{/if}
</dialog>

<style>
	.frame {
		container-type: inline-size;
		max-width: min(100%, calc((100svh - 13rem) * 4 / 3));
		min-width: min(100%, 40rem);
		margin-inline: auto;
	}
	.stage {
		--u: 0.1cqw;
		--radius: calc(12 * var(--u));
		--glow-blue: oklch(0.62 0.19 262);
		--glow-green: oklch(0.72 0.24 142);
		position: relative;
		aspect-ratio: 4 / 3;
		overflow: hidden;
		border-radius: calc(26 * var(--u));
		background: #000;
		color: #fff;
		font-family: Arial, Helvetica, sans-serif;
		font-size: calc(20 * var(--u));
		line-height: 1.18;
		scroll-margin-top: 5rem;
	}

	button,
	a {
		position: relative;
		overflow: hidden;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-decoration: none;
		cursor: pointer;
		&:disabled {
			cursor: default;
		}
		&:focus-visible {
			outline: 2px solid #fff;
			outline-offset: 2px;
		}
	}
	img {
		display: block;
		max-width: none;
	}
	p,
	h2,
	h3,
	h4,
	ul {
		margin: 0;
		padding: 0;
		color: inherit;
		font: inherit;
		letter-spacing: normal;
	}

	/* Plain white words that work as links: Menu, Close, the tournament days. */
	.word {
		padding: 0.15em 0.5em;
		border-radius: 0.3em;
		transition:
			color 300ms ease,
			background-color 300ms ease,
			scale 200ms ease;
		&:hover {
			transition: scale 200ms ease;
			background: rgb(255 255 255 / 0.18);
		}
		&:active {
			scale: 0.95;
		}
	}

	/* --- The elevator down to Central Command --- */
	.opening {
		position: absolute;
		inset: 0;
		display: grid;
		grid-template-rows: auto auto;
		align-content: center;
		justify-items: center;
		gap: calc(8 * var(--u));
	}
	.skip {
		font-size: calc(36 * var(--u));
	}
	.screen {
		position: relative;
		width: calc(720 * var(--u));
		aspect-ratio: 3 / 2;
		video {
			display: block;
			width: 100%;
			height: 100%;
		}
	}
	.begin {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		svg {
			width: clamp(4rem, 14cqw, 7rem);
			padding: 1.1rem;
			border-radius: 50%;
			background: rgb(0 0 0 / 0.55);
			fill: #fff;
			transition:
				background-color 300ms ease,
				scale 200ms ease;
		}
		path {
			translate: -4% 0;
		}
		&:hover svg {
			transition: scale 200ms ease;
			background: oklch(0.55 0.2 142 / 0.85);
			scale: 1.06;
		}
		&:active svg {
			scale: 0.95;
		}
	}

	/* --- Every page --- */
	.backdrop {
		position: absolute;
		inset: 0;
		background: linear-gradient(#5d5b5e, #7a787b 30%, #7a787b 70%, #4c4a4d);
		video {
			width: 100%;
			height: 100%;
			object-fit: cover;
		}
	}
	header {
		position: absolute;
		inset: 0 auto auto 0;
		display: flex;
		align-items: center;
		width: calc(680 * var(--u));
		height: calc(72 * var(--u));
	}
	.logo {
		position: absolute;
		left: calc(30 * var(--u));
		top: calc(16 * var(--u));
		padding: 0 calc(5 * var(--u));
		border-radius: 0.15em;
		font-size: calc(54 * var(--u));
		line-height: 1.05;
		text-shadow:
			0 0 0.08em var(--glow-blue),
			0 0 0.2em var(--glow-blue),
			0 0 0.35em var(--glow-blue);
		transition: translate 200ms ease;
		&:active {
			translate: 0 2px;
		}
	}
	.names {
		position: absolute;
		left: calc(212 * var(--u));
		top: calc(23 * var(--u));
		white-space: nowrap;
	}
	.school {
		text-shadow:
			0 0 0.15em var(--glow-green),
			0 0 0.4em var(--glow-green);
	}
	h2 {
		font-size: calc(23 * var(--u));
		line-height: 1;
	}
	.back {
		position: absolute;
		left: calc(436 * var(--u));
		top: calc(32 * var(--u));
		font-size: calc(26 * var(--u));
	}

	.panel,
	.features {
		position: absolute;
		left: calc(var(--x) * var(--u));
		top: calc(var(--y) * var(--u));
		width: calc(var(--w) * var(--u));
		height: calc(var(--h) * var(--u));
	}
	.panel {
		border-radius: var(--radius);
		background: linear-gradient(
			rgb(214 212 216 / 0.28),
			rgb(214 212 216 / 0.42) 60%,
			rgb(226 224 228 / 0.62)
		);
		> p {
			padding: calc(8 * var(--u)) calc(10 * var(--u)) 0;
			font-size: calc(19 * var(--u));
		}
	}
	h3 {
		overflow: hidden;
		height: calc(21 * var(--u));
		border-radius: calc(10 * var(--u));
		background: #fff;
		color: #000;
		font-size: calc(19 * var(--u));
		line-height: calc(21 * var(--u));
		text-align: center;
		white-space: nowrap;
	}
	.small {
		font-size: calc(16 * var(--u));
		&.panel > p {
			font-size: inherit;
		}
	}

	nav {
		display: grid;
		grid-template-columns: 1fr 1fr;
		padding: calc(8 * var(--u)) calc(4 * var(--u)) 0;
		align-content: start;
		justify-items: center;
		row-gap: calc(1 * var(--u));
		font-size: calc(18 * var(--u));
		> * {
			display: grid;
			justify-items: center;
			gap: calc(2 * var(--u));
			width: calc(136 * var(--u));
			height: calc(106 * var(--u));
			align-content: start;
			border-radius: calc(8 * var(--u));
			white-space: nowrap;
			transition:
				background-color 300ms ease,
				scale 200ms ease;
			&:hover {
				transition: scale 200ms ease;
				background: rgb(255 255 255 / 0.2);
				.loop::after {
					transition: none;
					opacity: 0.6;
				}
			}
			&:active {
				scale: 0.96;
			}
		}
	}
	.loop {
		position: relative;
		display: block;
		width: calc(120 * var(--u));
		height: calc(80 * var(--u));
		background: #333;
		video {
			display: block;
			width: 100%;
			height: 100%;
			object-fit: cover;
		}
		/* The whole picture washed out to white under the pointer. */
		&::after {
			content: '';
			position: absolute;
			inset: 0;
			background: #fff;
			opacity: 0;
			transition: opacity 300ms ease;
		}
	}

	.logos {
		position: relative;
		height: calc(84 * var(--u));
		> div {
			position: absolute;
			inset: 0;
			opacity: 0;
			transition: opacity 500ms ease;
			&.shown {
				opacity: 1;
			}
		}
		img {
			position: absolute;
			left: calc(var(--x) * var(--u));
			top: calc(var(--y) * var(--u));
			width: calc(var(--w) * var(--u));
		}
	}

	.page {
		animation: arrive 500ms ease both;
	}
	@keyframes arrive {
		from {
			opacity: 0;
		}
	}

	/* --- Central Command --- */
	.features {
		overflow: hidden;
		border-radius: calc(16 * var(--u));
		background: #333;
		button {
			position: absolute;
			inset: 0;
			opacity: 0;
			transition: opacity 500ms ease;
			&.shown {
				opacity: 1;
			}
		}
		img {
			width: 100%;
			height: 100%;
			object-fit: cover;
		}
		&:hover .caption {
			transition: none;
			opacity: 1;
		}
	}
	.caption {
		position: absolute;
		inset: auto 0 0;
		min-height: calc(63 * var(--u));
		padding: calc(5 * var(--u)) calc(8 * var(--u)) calc(6 * var(--u));
		background: rgb(0 0 0 / 0.55);
		font-size: calc(14 * var(--u));
		line-height: 1.2;
		text-align: left;
		opacity: 0;
		transition: opacity 200ms ease;
		b {
			display: block;
			font-size: calc(16 * var(--u));
			font-weight: 400;
		}
	}
	.features button:focus-visible {
		outline-offset: -3px;
		.caption {
			opacity: 1;
		}
	}

	.grid ul {
		display: grid;
		grid-template-columns: repeat(5, 1fr);
		grid-auto-rows: calc(74.5 * var(--u));
		padding: calc(6 * var(--u)) calc(6 * var(--u)) 0 calc(8 * var(--u));
		list-style: none;
		animation: arrive 500ms ease both;
	}
	.grid li button {
		display: flex;
		gap: calc(2 * var(--u));
		width: calc(186 * var(--u));
		height: calc(72 * var(--u));
		border-radius: calc(6 * var(--u));
		color: #111;
		text-align: left;
		transition:
			background-color 300ms ease,
			scale 200ms ease;
		&:hover:enabled {
			transition: scale 200ms ease;
			background: rgb(255 255 255 / 0.85);
		}
		&:active:enabled {
			scale: 0.97;
		}
		img {
			flex: none;
			width: calc(103 * var(--u));
			height: calc(71 * var(--u));
			object-fit: cover;
		}
		span {
			flex: 1;
			padding-top: calc(3 * var(--u));
			font-size: calc(13 * var(--u));
			line-height: 1.1;
		}
		b {
			display: block;
			margin-top: calc(9 * var(--u));
			color: oklch(0.42 0.14 268);
			font-size: calc(17 * var(--u));
			font-weight: 400;
			text-align: center;
		}
	}
	.turn {
		position: absolute;
		z-index: 1;
		top: 50%;
		width: max(24px, calc(30 * var(--u)));
		height: calc(64 * var(--u));
		translate: 0 -50%;
		&::before {
			content: '';
			position: absolute;
			inset: calc(16 * var(--u)) calc(7 * var(--u));
			background: #fff;
			clip-path: polygon(100% 0, 100% 100%, 0 50%);
			opacity: 0.85;
			transition: opacity 300ms ease;
		}
		&:hover::before {
			transition: none;
			opacity: 1;
		}
		&:active {
			scale: 0.9;
		}
		&.left {
			left: calc(-13 * var(--u));
		}
		&.right {
			right: calc(-11 * var(--u));
			&::before {
				clip-path: polygon(0 0, 0 100%, 100% 50%);
			}
		}
	}
	.credit {
		position: absolute;
		right: calc(34 * var(--u));
		bottom: 0;
		font-size: calc(13 * var(--u));
		line-height: 1;
	}

	/* --- The other pages --- */
	.beside {
		display: flex;
		gap: calc(12 * var(--u));
		padding: calc(7 * var(--u)) calc(9 * var(--u));
		p {
			flex: 1;
			font-size: calc(15.5 * var(--u));
			line-height: 1.2;
		}
	}
	.picture {
		display: block;
		flex: none;
		width: calc(var(--w) * var(--u));
		font-size: calc(18 * var(--u));
		transition: scale 200ms ease;
		img {
			width: 100%;
			height: calc(var(--h) * var(--u));
			object-fit: cover;
			transition: filter 300ms ease;
		}
		span {
			display: block;
			padding-top: calc(8 * var(--u));
			&:empty {
				display: none;
			}
		}
		&:hover img {
			transition: none;
			filter: brightness(1.35);
		}
		&:active {
			scale: 0.97;
		}
	}
	[style*='--w:325'] img {
		object-fit: contain;
	}
	.photo {
		width: calc(250 * var(--u));
		height: calc(166 * var(--u));
		object-fit: cover;
	}
	.games {
		display: flex;
		justify-content: space-around;
		padding-top: calc(10 * var(--u));
		span {
			padding-inline: calc(8 * var(--u));
		}
	}
	.tiles {
		display: flex;
		justify-content: space-between;
		padding: calc(8 * var(--u));
		font-size: calc(20 * var(--u));
		> * {
			display: grid;
			gap: calc(3 * var(--u));
			align-content: start;
			justify-items: center;
			width: calc(158 * var(--u));
			height: 100%;
			border-radius: calc(6 * var(--u));
			white-space: nowrap;
			transition:
				background-color 300ms ease,
				scale 200ms ease;
			&:hover {
				transition: scale 200ms ease;
				background: rgb(255 255 255 / 0.3);
			}
			&:active {
				scale: 0.96;
			}
		}
		img {
			width: calc(150 * var(--u));
			height: calc(102 * var(--u));
			object-fit: cover;
		}
	}
	.tournament {
		display: grid;
		grid-template-columns: calc(326 * var(--u)) 1fr 1fr;
		padding: calc(12 * var(--u)) calc(9 * var(--u)) 0;
		column-gap: calc(8 * var(--u));
		.word {
			padding-inline: 0.3em;
			font-size: calc(19 * var(--u));
			white-space: nowrap;
		}
		p {
			grid-row: span 2;
			font-size: calc(17 * var(--u));
		}
		div {
			display: grid;
			justify-items: center;
			align-content: start;
			+ div {
				border-left: 1px solid #fff;
			}
		}
		h4 {
			width: 100%;
			margin-bottom: calc(6 * var(--u));
			border-bottom: 1px solid #fff;
			font-size: calc(26 * var(--u));
			text-align: center;
		}
	}
	.championship {
		grid-column: 2 / -1;
		justify-self: center;
	}

	/* --- The player --- */
	dialog {
		width: 100vw;
		max-width: none;
		height: 100dvh;
		max-height: none;
		margin: 0;
		padding: 0;
		border: 0;
		background: none;
		&[open] {
			display: grid;
			place-items: center;
			animation: arrive 180ms cubic-bezier(0.25, 1, 0.5, 1);
		}
		&::backdrop {
			background: rgb(0 0 0 / 0.86);
		}
	}
	.player {
		display: grid;
		width: min(94vw, 960px, calc((100dvh - 7rem) * 1.5));
		color: #fff;
		font-family: Arial, Helvetica, sans-serif;
		video {
			width: 100%;
			aspect-ratio: 3 / 2;
			background: #000;
		}
	}
	.close {
		justify-self: end;
		min-height: 2.25rem;
		margin-bottom: 0.25rem;
		font-size: 1.1rem;
		font-weight: 700;
	}

	/* --- Phones: the same panels, one under the other --- */
	@media (max-width: 640px) {
		.stage {
			--u: 1px;
			--radius: 12px;
			border-radius: 14px;
		}
		.stage {
			aspect-ratio: auto;
		}
		.opening {
			position: relative;
			padding: 14px 0 34px;
		}
		.stage.open {
			display: flex;
			flex-direction: column;
			gap: 10px;
			min-height: 100svh;
			padding: 10px;
		}
		.screen {
			width: 100%;
		}
		header,
		.names,
		.logo,
		.back,
		.panel,
		.features {
			position: relative;
			inset: auto;
			width: auto;
			height: auto;
		}
		header {
			gap: 6px;
		}
		.logo {
			flex: none;
			font-size: 34px;
		}
		.school {
			font-size: 14px;
		}
		h2 {
			font-size: 19px;
		}
		.back {
			margin-left: auto;
			padding: 8px 10px;
			font-size: 20px;
		}
		.page {
			display: grid;
			gap: 10px;
			min-width: 0;
		}
		/* What was picked comes first, the way around the site after it. */
		.page {
			order: 1;
		}
		nav {
			order: 2;
		}
		.sponsors {
			order: 3;
		}
		.grid {
			background: linear-gradient(rgb(214 212 216 / 0.6), rgb(226 224 228 / 0.72));
		}
		.panel {
			padding-bottom: 10px;
			> p {
				font-size: 16px;
			}
		}
		h3 {
			height: auto;
			padding: 3px 8px;
			font-size: 17px;
			white-space: normal;
		}
		nav {
			padding: 10px 4px 0;
			row-gap: 6px;
			> * {
				width: 96%;
				height: auto;
				padding: 6px 0;
			}
		}
		.loop {
			width: min(100%, 150px);
			height: auto;
			aspect-ratio: 3 / 2;
		}
		.logos {
			width: 300px;
			margin-inline: auto;
		}
		.features {
			aspect-ratio: 670 / 330;
		}
		.caption {
			opacity: 1;
		}
		.grid ul {
			grid-template-columns: 1fr 1fr;
			grid-auto-rows: auto;
			gap: 8px;
			padding: 10px 10px 48px;
		}
		.grid .gap {
			display: none;
		}
		.grid li button {
			display: block;
			width: 100%;
			height: 100%;
			img {
				width: 100%;
				height: auto;
				aspect-ratio: 3 / 2;
			}
			span {
				display: block;
				padding: 4px 4px 6px;
				font-size: 15px;
			}
			b {
				display: inline;
				margin: 0 0 0 4px;
				font-size: 14px;
			}
		}
		.turn {
			top: auto;
			bottom: 4px;
			width: 72px;
			height: 44px;
			translate: none;
			&::before {
				inset: 10px 28px;
			}
			&.left {
				left: 6px;
			}
			&.right {
				right: 6px;
			}
		}
		.credit {
			position: static;
			text-align: center;
		}
		.beside {
			flex-direction: column;
			p {
				font-size: 16px;
			}
			.picture,
			.photo {
				width: 100%;
				height: auto;
				img {
					height: auto;
				}
			}
		}
		.games {
			display: grid;
			grid-template-columns: 1fr 1fr;
			gap: 10px;
			padding: 10px 10px 0;
			.picture {
				width: auto;
				font-size: 15px;
				img {
					height: auto;
					aspect-ratio: 3 / 2;
				}
			}
		}
		.tiles {
			display: grid;
			grid-template-columns: 1fr 1fr;
			gap: 10px;
			> * {
				width: auto;
				height: auto;
				font-size: 17px;
			}
			img {
				width: 100%;
				height: auto;
				aspect-ratio: 3 / 2;
			}
		}
		.tournament {
			grid-template-columns: 1fr 1fr;
			row-gap: 12px;
			padding-top: 12px;
			p {
				grid-column: 1 / -1;
				grid-row: auto;
				font-size: 16px;
			}
			.word {
				min-height: 36px;
				font-size: 17px;
			}
		}
		.championship {
			grid-column: 1 / -1;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.features button,
		.logos > div {
			transition: none;
		}
	}
</style>
