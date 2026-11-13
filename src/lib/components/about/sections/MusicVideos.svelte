<script lang="ts">
	import SectionShell from '../primitives/SectionShell.svelte';
	import YearMark from '../primitives/YearMark.svelte';
	import Reveal from '../primitives/Reveal.svelte';
	import DeletedScenes from '../primitives/DeletedScenes.svelte';
	import { Gallery, Video, type GalleryItem } from '@delightstack/components/media';
	import { av1VideoSupported, upgradeGalleryItems } from '../media-variants';
	import LightboxGallery from '../primitives/LightboxGallery.svelte';
	import { markOffscreen } from '../primitives/offscreen';

	/*
	 * Standing waves, drifting.
	 *
	 * The two louder ideas that came before this — forty equaliser bars bouncing
	 * on a loop, then a full oscillogram you scrubbed with the scroll — both read
	 * as a *component* sitting on the section rather than as its background. This
	 * is the quiet version of the same thought: a few sine waves at different
	 * frequencies, sliding past each other at different speeds, which is what
	 * sound actually is and what an oscilloscope shows you when nothing much is
	 * happening.
	 *
	 * Nothing here reacts to the reader, and that is the point — it should be
	 * something you notice second, after the copy.
	 */
	const WAVES = [
		{ amp: 34, freq: 4, phase: 0, y: 130, width: 2, opacity: 0.85, dur: 34, back: false },
		{
			amp: 21,
			freq: 6,
			phase: 1.1,
			y: 196,
			width: 1.5,
			opacity: 0.6,
			dur: 47,
			back: true,
		},
		{
			amp: 46,
			freq: 2,
			phase: 2.4,
			y: 268,
			width: 2.5,
			opacity: 0.5,
			dur: 61,
			back: false,
		},
		{
			amp: 15,
			freq: 8,
			phase: 0.6,
			y: 172,
			width: 1.2,
			opacity: 0.45,
			dur: 26,
			back: true,
		},
	];

	/*
	 * Two sines summed rather than one: a single sine is a textbook diagram, and
	 * adding its second harmonic at a third of the amplitude gives the lopsided,
	 * slightly-peaked shape a real signal has.
	 *
	 * The path spans 2400 units and every `freq` is even, so exactly half of it is
	 * a whole number of cycles — which is what lets the drift translate by half
	 * the path width and loop with no seam.
	 */
	const WIDTH = 2400;
	const path_for = (amp: number, freq: number, phase: number, y: number) => {
		let d = '';
		for (let x = 0; x <= WIDTH; x += 15) {
			const t = (x / WIDTH) * Math.PI * 2 * freq;
			const v = Math.sin(t + phase) * amp + Math.sin(t * 2 + phase * 1.7) * amp * 0.32;
			d += `${x === 0 ? 'M' : 'L'}${x} ${(y + v).toFixed(1)}`;
		}
		return d;
	};
	const flavaImages: GalleryItem[] = [
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2010-03-25_do_da_flava_g-music_video_intro.avif',
			width: 480,
			height: 320,
		},
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2010-03-25_do_da_flava_g-caleb_dancing_in_front_of_animated_stage.avif',
			width: 480,
			height: 320,
		},
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2010-03-25_do_da_flava_g-caleb_dances_with_his_bling.avif',
			width: 480,
			height: 320,
		},
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2010-03-25_do_da_flava_g-caleb_dancing_with_3d_moving_platform_animation.avif',
			width: 480,
			height: 320,
		},
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2010-03-25_do_da_flava_g-caleb_clones_dancing_in_street.avif',
			width: 480,
			height: 320,
		},
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2010-03-25_do_da_flava_g-grandpa_spins_and_dances.avif',
			width: 480,
			height: 320,
		},
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2010-03-25_do_da_flava_g-family_dancing_together_in_yard.avif',
			width: 480,
			height: 320,
		},
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2010-03-25_do_da_flava_g-matthew_dancing.avif',
			width: 480,
			height: 320,
		},
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2010-03-25_do_da_flava_g-flash_video_game_screen_recording.avif',
			width: 1080,
			height: 720,
		},
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2010-03-25_do_da_flava_g-family_family_dancing_together_in_house.avif',
			width: 480,
			height: 320,
		},
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2010-03-25_do_da_flava_g-caleb_hits_baseball_visual_effect.avif',
			width: 480,
			height: 320,
		},
	];

	const flashlightImages: GalleryItem[] = [
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2007-08-26_flashlight-brian_plays_guitar.avif',
			width: 352,
			height: 240,
			caption: 'Flashlight (2007) — Brian plays guitar',
			alt: 'Flashlight (2007) — Brian plays guitar',
		},
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2007-08-26_flashlight-brian_summons_guitar_reversed_footage_visual_effect.avif',
			width: 352,
			height: 240,
			caption: 'Flashlight — summoning a guitar via reversed footage',
			alt: 'Flashlight — summoning a guitar via reversed footage',
		},
	];

	const calcImages: GalleryItem[] = [
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2010-08-10_you_derive_me_crazy-whole_class_looks_at_camera.avif',
			width: 480,
			height: 320,
		},
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2010-08-10_you_derive_me_crazy-class_dances_on_green_screen_virtual_set.avif',
			width: 480,
			height: 320,
		},
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2010-08-10_you_derive_me_crazy-class_dances_with_dance_routine.avif',
			width: 480,
			height: 320,
		},
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2010-08-10_you_derive_me_crazy-sarah_sings_to_camera.avif',
			width: 480,
			height: 320,
		},
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2010-08-10_you_derive_me_crazy-teacher_looks_at_camera_with_funny_face.avif',
			width: 480,
			height: 320,
		},
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2010-08-10_you_derive_me_crazy-class_walks_towards_camera_dramatically.avif',
			width: 480,
			height: 320,
		},
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2010-08-10_you_derive_me_crazy-kevin_dancing_in_front_of_green_screen.avif',
			width: 480,
			height: 320,
		},
		{
			type: 'image',
			src: 'https://cdn.brianschwabauer.com/media/2010-08-10_you_derive_me_crazy-lavergne_dancing_in_front_of_green_screen.avif',
			width: 480,
			height: 320,
		},
	];

	// One roll for all three songs, in the order the tracks are numbered. Three
	// separate galleries of the same kind of thing, one per song, read as three
	// piles rather than one body of work.
	const trackImages: GalleryItem[] = [...flashlightImages, ...flavaImages, ...calcImages];

	// The stills grid lives inside a `DeletedScenes` fold, which unmounts its
	// children — so the deep-linkable `LightboxGallery` stays mounted out here,
	// headless, and the folded grid is a plain `Gallery` that opens it. (A
	// LightboxGallery inside a fold loses its `?media=` links.)
	let stills = $state<ReturnType<typeof LightboxGallery>>();

	// Clip tiles render as looping mp4 <video> (hardware decode) where AV1
	// plays; flipped in an effect so server and hydration markup agree.
	let clips_to_video = $state(false);
	$effect(() => {
		clips_to_video = av1VideoSupported();
	});

	function onStillClick(event: MouseEvent | KeyboardEvent, index: number) {
		const tile = (event.target as HTMLElement | null)?.closest?.('.gallery-item');
		stills?.open(index, (tile as HTMLElement) ?? undefined);
		return false as const;
	}
</script>

<SectionShell id="music-videos" year="2009" label="Music Videos" theme="audio">
	<!--
	  Pinned to the viewport so the waves are behind the whole chapter rather than
	  behind one screenful of it, and drawn at twice the width so each one can
	  slide a full half of itself and land exactly where it started.
	-->
	<div class="waves" aria-hidden="true" {@attach markOffscreen}>
		<svg viewBox="0 0 {WIDTH} 400" preserveAspectRatio="none">
			{#each WAVES as w, i (i)}
				<path
					class:back={w.back}
					d={path_for(w.amp, w.freq, w.phase, w.y)}
					stroke-width={w.width}
					style:opacity={w.opacity}
					style:--dur="{w.dur}s" />
			{/each}
		</svg>
	</div>

	<div class="container">
		<Reveal>
			<YearMark year="2009" subtitle="Music Videos" color="#ff66cc" />
		</Reveal>

		<Reveal>
			<h2 class="title">
				When you don't
				<br />
				have a script,
				<br />
				<span class="grad">follow the song.</span>
			</h2>
			<p class="lede">
				The websites didn't replace the films. The two just ran in parallel, and on the
				film side I kept coming back to music videos, because you don't need a plot when
				you have a beat. We were not good musicians. But cutting to tempo taught me how a
				cut lands, and I still edit everything differently because of those years.
			</p>
		</Reveal>

		<!-- The three songs side by side, each playing where it sits. Every card
		     is a subgrid of the row, so titles, captions and players line up
		     across all three however long each caption runs. -->
		<div class="tracks">
			<Reveal>
				<h3 class="sub">
					Flashlight <span class="dot">·</span>
					2007
				</h3>
				<p>Our first original song. A guy goes slowly insane looking for a flashlight.</p>
				<div class="film">
					<Video
						src="https://cdn.brianschwabauer.com/media/2007-08-26_flashlight/master.m3u8"
						poster="https://cdn.brianschwabauer.com/media/2007-08-26_flashlight/poster.jpg"
						title="Flashlight (2007)"
						aspect_ratio="16 / 9"
						preload="none" />
				</div>
			</Reveal>

			<Reveal delay={100}>
				<h3 class="sub">
					Do Da Flava G <span class="dot">·</span>
					2010
				</h3>
				<p>
					We wrote a rap for a friend and got my whole family to dance in the video,
					grandparents included. It placed second at a local film festival.
				</p>
				<div class="film">
					<Video
						src="https://cdn.brianschwabauer.com/media/2010-03-25_do_da_flava_g/master.m3u8"
						poster="https://cdn.brianschwabauer.com/media/2010-03-25_do_da_flava_g/poster.jpg"
						title="Do Da Flava G (2010)"
						aspect_ratio="16 / 9"
						preload="none" />
				</div>
			</Reveal>

			<Reveal delay={200}>
				<h3 class="sub">
					You Derive Me Crazy <span class="dot">·</span>
					2010
				</h3>
				<p>
					Our AP Calculus project: a Britney Spears parody full of calc puns, with the
					whole class greenscreened into virtual sets.
				</p>
				<div class="film">
					<Video
						src="https://cdn.brianschwabauer.com/media/2010-08-10_you_derive_me_crazy/master.m3u8"
						poster="https://cdn.brianschwabauer.com/media/2010-08-10_you_derive_me_crazy/poster.jpg"
						title="You Derive Me Crazy (2010)"
						aspect_ratio="16 / 9"
						preload="none" />
				</div>
			</Reveal>
		</div>

		<!-- The stills are the extra footage now that the films play in place, so
		     they're what the strip hides. -->
		<div class="stills-fold">
			<DeletedScenes scenes={trackImages.length}>
				<div class="gallery-bleed">
					<Gallery
						items={upgradeGalleryItems(trackImages, clips_to_video)}
						display="masonry"
						size="0"
						disable_fullscreen
						onclick={onStillClick} />
				</div>
			</DeletedScenes>
		</div>
	</div>

	<LightboxGallery bind:this={stills} key="music-videos-stills" items={trackImages} />
</SectionShell>

<style>
	:global([data-theme='audio']) {
		background:
			radial-gradient(ellipse at 80% 0%, rgba(255, 102, 204, 0.12), transparent 50%),
			radial-gradient(ellipse at 0% 100%, rgba(0, 200, 255, 0.1), transparent 50%),
			linear-gradient(180deg, #0c0316, #16071f 50%, #08041a);
		color: #ffe9f6;
	}
	.waves {
		position: sticky;
		top: 0;
		height: 100svh;
		/* Back out of flow — the copy sits over the waves, not a screen below. */
		margin-bottom: -100svh;
		pointer-events: none;
		display: grid;
		align-content: center;
		overflow: clip;
		opacity: 0.3;
		/* No start and no finish — a slice out of something already playing. */
		mask-image: linear-gradient(90deg, transparent, #000 14%, #000 86%, transparent);
	}
	.waves svg {
		/* Twice the viewport, so half of it is always off to the right waiting to
		   slide in and the loop never shows an end. */
		width: 200%;
		height: clamp(180px, 30vh, 340px);
		overflow: visible;
	}
	.waves path {
		fill: none;
		stroke: #ff66cc;
		stroke-linecap: round;
		animation: drift var(--dur) linear infinite;
	}
	/* Half the waves run the other way. Two lines crossing at different speeds is
	   the whole illusion — all of them sliding together is a moving image. */
	.waves .back {
		stroke: #4fd8ff;
		animation-name: drift-back;
	}
	/* The drift holds while the chapter is out of view (see markOffscreen). SVG
	   paths can't animate on the compositor, so a running one costs a main-
	   thread restyle every frame wherever it is. */
	.waves:global([data-offscreen]) path {
		animation-play-state: paused;
	}
	@keyframes drift {
		to {
			/* Exactly half the path, which is a whole number of cycles, so the wave
			   arrives back on top of itself. */
			translate: -50% 0;
		}
	}
	@keyframes drift-back {
		from {
			translate: -50% 0;
		}
		to {
			translate: 0 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.waves path {
			animation: none;
		}
	}

	.container {
		max-width: 80rem;
		margin: 0 auto;
		padding: 0 clamp(1rem, 3vw, 2rem);
		position: relative;
		z-index: 1;
	}
	.title {
		font-size: clamp(2.4rem, 7vw, 5rem);
		font-weight: 900;
		line-height: 1;
		letter-spacing: -0.03em;
		margin: 0 0 1rem;
		text-wrap: balance;
		/* The authored breaks split the sentence for wide screens; on a phone
		   each piece wraps again and strands a word alone on a line — drop the
		   breaks there and let `balance` find even lines on its own. */
		br {
			@media (width < 48rem) {
				display: none;
			}
		}
	}
	.grad {
		color: oklch(from #ffb84d 0.82 calc(c * 0.9) h);
	}
	.lede {
		font-size: clamp(1.05rem, 1.5vw, 1.2rem);
		line-height: 1.6;
		max-width: 38rem;
	}

	/* Three equal columns. Each card spans three rows of this grid as a subgrid
	   (title, caption, player), so the titles share a line, the captions share
	   a line, and the players start level however long each caption runs. The
	   cards are `Reveal` roots, hence `:global`. */
	.tracks {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		column-gap: clamp(1rem, 2.5vw, 2rem);
		row-gap: 0;
		margin-top: 3.5rem;
	}
	.tracks > :global(.reveal) {
		display: grid;
		grid-row: span 3;
		grid-template-rows: subgrid;
		align-content: start;
	}
	.tracks p {
		margin: 0 0 1.25rem;
		line-height: 1.6;
	}
	.tracks .film {
		align-self: start;
	}
	@media (max-width: 768px) {
		.tracks {
			grid-template-columns: minmax(0, 1fr);
			row-gap: 2.5rem;
		}
		.tracks > :global(.reveal) {
			display: block;
			grid-row: auto;
		}
	}
	.sub {
		font-size: clamp(1.25rem, 2vw, 1.6rem);
		font-weight: 800;
		margin: 0 0 0.5rem;
	}
	.dot {
		color: #ff66cc;
	}
	/* The player carries the same corners and lift the poster tiles used to, so
	   swapping a still for a real film changed the behaviour and not the look. */
	/* Every player is the same 16:9 frame; Flashlight (4:3) sits pillarboxed on
	   black inside it rather than cropped, so the three line up edge to edge. */
	.film {
		border-radius: 12px;
		overflow: clip;
		background: #000;
		box-shadow:
			0 10px 30px rgba(0, 0, 0, 0.35),
			0 2px 6px rgba(0, 0, 0, 0.25);
	}
	/* The strip is a full-width rule; give it room off the row of players and
	   off whatever section follows. */
	.stills-fold {
		margin-top: 4rem;
	}
</style>
