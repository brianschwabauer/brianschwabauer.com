<script lang="ts" module>
	let taken = false;
	/** True once per document: is there server-rendered story markup to adopt? */
	function takeServerChapters() {
		const found = !taken && document.querySelector('[data-chapter]') !== null;
		taken = true;
		return found;
	}
</script>

<script lang="ts">
	// ---- eager: everything the first viewport needs -------------------------
	// The hero (and the fixed chrome that frames the whole page) hydrates with
	// the page. Rewind stays eager too: it is the first thing under the fold
	// and a flick of the wheel reaches it before any lazy chunk could land.
	import { onMount } from 'svelte';
	import { browser } from '$app/env';
	import Hero from '#lib/components/about/sections/Hero.svelte';
	import Rewind from '#lib/components/about/sections/Rewind.svelte';
	import YearScrubber from '#lib/components/about/primitives/YearScrubber.svelte';
	import ChapterCard from '#lib/components/about/primitives/ChapterCard.svelte';
	import EmptyYearMark from '#lib/components/about/primitives/EmptyYearMark.svelte';
	import YearCycler from '#lib/components/about/primitives/YearCycler.svelte';
	import RootNavDropdown from '#lib/components/layout/RootNavDropdown.svelte';
	import GameModalHost from '#lib/components/games/GameModalHost.svelte';
	import { governClips } from '#lib/components/about/clip-governor.ts';
	import ChapterIsland from './ChapterIsland.svelte';
	import { createChapterQueue } from './chapter-queue.ts';
	import type { SeededField } from '#lib/components/about/starfield-build.ts';
	import { setExtendedCut } from '#lib/components/about/extendedCut.ts';

	// ---- lazy: every section below the first fold ---------------------------
	// Each chapter is a `ChapterIsland`: the server AWAITS its loader and renders
	// the full HTML — the crawler sees everything — while the client ships each
	// one as its own chunk and hydrates it on its own, a little at a time (see
	// `chapter-queue.ts`). Until then the server-rendered DOM stays in place: no
	// teardown, no flicker, no layout shift. SvelteKit also emits the CSS of
	// SSR-executed dynamic imports as eager <link>s, so the HTML never paints
	// unstyled.
	function lazyChapter<T>(load: () => Promise<T>): () => Promise<T> {
		// Memoized, so the awaited expression is referentially stable and never
		// re-runs. A rejected import must NOT stay memoized, though: caching the
		// rejection made a single flaky-network failure permanent for the whole
		// session — the section stayed blank and even the jump menu couldn't
		// recover it. One delayed retry absorbs transient flakes; if that also
		// fails, clear the memo (so a boundary `reset` re-attempts) and let the
		// failure surface.
		let chunk: Promise<T> | undefined;
		return () =>
			(chunk ??= load()
				.catch(
					() =>
						new Promise<T>((resolve, reject) =>
							setTimeout(() => load().then(resolve, reject), 1000),
						),
				)
				.catch((err) => {
					chunk = undefined;
					throw err;
				}));
	}
	const humbleBeginnings = lazyChapter(
		() => import('#lib/components/about/sections/HumbleBeginnings.svelte'),
	);
	const greenScreen = lazyChapter(
		() => import('#lib/components/about/sections/GreenScreen.svelte'),
	);
	const featureLength = lazyChapter(
		() => import('#lib/components/about/sections/FeatureLength.svelte'),
	);
	const firstWebsites = lazyChapter(
		() => import('#lib/components/about/sections/FirstWebsites.svelte'),
	);
	const musicVideos = lazyChapter(
		() => import('#lib/components/about/sections/MusicVideos.svelte'),
	);
	const animation = lazyChapter(
		() => import('#lib/components/about/sections/Animation.svelte'),
	);
	const festivals = lazyChapter(
		() => import('#lib/components/about/sections/Festivals.svelte'),
	);
	const college = lazyChapter(
		() => import('#lib/components/about/sections/College.svelte'),
	);
	const spunksters = lazyChapter(
		() => import('#lib/components/about/sections/Spunksters.svelte'),
	);
	const whatMakesUsHuman = lazyChapter(
		() => import('#lib/components/about/sections/WhatMakesUsHuman.svelte'),
	);
	const freelancer = lazyChapter(
		() => import('#lib/components/about/sections/Freelancer.svelte'),
	);
	const entrepreneurship = lazyChapter(
		() => import('#lib/components/about/sections/Entrepreneurship.svelte'),
	);
	const showAndTour = lazyChapter(
		() => import('#lib/components/about/sections/ShowAndTour.svelte'),
	);
	const now = lazyChapter(() => import('#lib/components/about/sections/Now.svelte'));
	const creed = lazyChapter(() => import('#lib/components/about/sections/Creed.svelte'));
	const theEnd = lazyChapter(
		() => import('#lib/components/about/sections/TheEnd.svelte'),
	);
	const credits = lazyChapter(
		() => import('#lib/components/about/sections/Credits.svelte'),
	);

	// Both cuts of the story render through this page. `extended` is the
	// Extended Cut (/extended-cut): every scene, the deleted ones unfolded, and
	// the quiet in-between years kept. The home page runs the shorter cut.
	let {
		isMobile,
		starField,
		extended = false,
	}: { isMobile: boolean; starField: SeededField; extended?: boolean } = $props();
	// svelte-ignore state_referenced_locally
	setExtendedCut(extended);

	// Take over the server-rendered chapters on the page's first load. On a
	// client-side navigation there is no server markup, and they render in place.
	const adopt = !browser || takeServerChapters();
	const queue = createChapterQueue(
		browser && (!!location.hash || new URLSearchParams(location.search).has('media')),
	);

	/** Resolves when the stylesheets still on their way have loaded, or failed to. */
	function lateStyles() {
		const waiting = document.querySelectorAll<HTMLLinkElement>(
			'link[rel="stylesheet"][media="print"]',
		);
		return Promise.all(
			[...waiting].map(
				(link) =>
					new Promise<void>((resolve) => {
						link.addEventListener('load', () => resolve(), { once: true });
						link.addEventListener('error', () => resolve(), { once: true });
					}),
			),
		);
	}

	// Lift the deep-link curtain (raised by the inline hash-pin script in
	// app.html) once every chapter has hydrated and has its styles (the server
	// sends most of those as late stylesheets, see hooks.server.ts); the double rAF
	// gives that a painted frame before the fade starts. On loads with no curtain
	// (no hash, or client-side navigation) this is a no-op.
	onMount(() => {
		queue.start();
		Promise.all([queue.settled, lateStyles()]).then(() => {
			requestAnimationFrame(() =>
				requestAnimationFrame(() =>
					(window as { __hashCurtainLift?: () => void }).__hashCurtainLift?.(),
				),
			);
		});
		return () => queue.stop();
	});

	// svelte-ignore state_referenced_locally
	const stops = [
		{ id: 'hero', year: 'Start', label: 'Delivering Delight' },
		{ id: 'humble-beginnings', year: '2006', label: 'Humble Beginnings' },
		{ id: 'green-screen', year: '2007', label: 'Green Screen' },
		{ id: 'feature-length', year: '2008', label: 'Feature Length' },
		{ id: 'first-websites', year: '2009', label: 'First Websites' },
		...(extended ? [{ id: 'music-videos', year: '2009', label: 'Music Videos' }] : []),
		{ id: 'animation', year: '2010', label: 'Animation & VFX' },
		{ id: 'festivals-ksms', year: '2011', label: 'Festivals & KSMS' },
		{ id: 'college', year: '2012', label: 'College' },
		{ id: 'spunksters', year: '2013', label: 'The Spunksters' },
		{ id: 'senior-thesis', year: '2015', label: 'Senior Thesis' },
		{ id: 'freelancer', year: '2016', label: 'Freelancer' },
		{ id: 'entrepreneurship', year: '2017', label: 'Entrepreneurship' },
		{ id: 'showandtour', year: '2019', label: 'Show&Tour' },
		{ id: 'now', year: new Date().getFullYear().toString(), label: 'Now' },
		{ id: 'creed', year: 'Always', label: 'The Creed' },
		{ id: 'credits', year: 'Fin', label: 'Credits' },
	];
</script>

<RootNavDropdown />
<!-- The chapters' game links open here (`?game=<slug>`); the dialog itself
     loads on the first open. -->
<GameModalHost />

<!-- governClips: clips away from the screen are held (paused, or a frozen
     frame) on every device. On phones, only the couple of animated clips
     nearest the viewport center actually play as well: animated AVIF is
     software-decoded, and letting every visible clip run dropped the whole
     viewport's framerate on mid-range phones. -->
<div class="root" use:governClips>
	<YearScrubber {stops} />

	<Hero {isMobile} field={starField} />
	<Rewind />
	<ChapterCard act={1} />
	<ChapterIsland load={humbleBeginnings} {queue} {adopt} />
	<ChapterIsland load={greenScreen} {queue} {adopt} />
	<ChapterIsland load={featureLength} {queue} {adopt} />
	<ChapterIsland load={firstWebsites} {queue} {adopt} />
	{#if extended}
		<ChapterIsland load={musicVideos} {queue} {adopt} />
	{/if}
	<ChapterIsland load={animation} {queue} {adopt} />
	<ChapterIsland load={festivals} {queue} {adopt} />
	<ChapterCard act={2} />
	<ChapterIsland load={college} {queue} {adopt} />
	<ChapterIsland load={spunksters} {queue} {adopt} />
	{#if extended}
		<EmptyYearMark
			year="2014"
			color="#ffd934"
			note="Nothing big shipped this year — just film sets, coursework, and a growing pile of notes, all quietly pointed at one thing: the senior thesis." />
	{/if}
	<ChapterIsland load={whatMakesUsHuman} {queue} {adopt} />
	<ChapterCard act={3} />
	<ChapterIsland load={freelancer} {queue} {adopt} />
	<ChapterIsland load={entrepreneurship} {queue} {adopt} />
	{#if extended}
		<EmptyYearMark
			year="2018"
			color="#00d6ff"
			note="Heads-down year: client work paying the bills while the idea that became Show&Tour kept getting sketched and re-sketched." />
	{/if}
	<ChapterIsland load={showAndTour} {queue} {adopt} />
	{#if extended}
		<YearCycler
			years={[2020, 2021, 2022, 2023, 2024, 2025]}
			color="#00f2c3"
			caption="Building Show&Tour"
			pinHeight="60vh" />
	{/if}
	<ChapterIsland load={now} {queue} {adopt} />
	<ChapterIsland load={creed} {queue} {adopt} />
	<ChapterIsland load={theEnd} {queue} {adopt} />
	<ChapterIsland load={credits} {queue} {adopt} />
</div>

<style>
	.root {
		background: #06060a;
		color: #fff;
		position: relative;
		isolation: isolate;
		/* Full-bleed elements are 100vw wide, which overshoots by the scrollbar
		   width on platforms with classic scrollbars — clip instead of letting
		   the page scroll sideways. */
		overflow-x: clip;
	}
	:global(html) {
		scroll-padding-top: 80px;
	}
</style>
