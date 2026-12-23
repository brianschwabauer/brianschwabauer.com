/**
 * Decides which animated clips on the page play, so off-screen and
 * over-budget clips stop costing decode time, decoder sessions and memory.
 *
 * Animated AVIF has no hardware decode path — every playing clip is a dav1d
 * software decode per frame — and this page can put half a dozen clips in one
 * phone viewport (galleries, film reels). Chrome pauses clips that are off
 * screen, but not the ones that are ON screen, and on a mid-range phone two or
 * three of them saturate the decode budget and the whole viewport's framerate
 * drops. The AV1 mp4 twins (`<video data-clip>`, and the Gallery's
 * `.thumbnail-video` tiles) are hardware-decoded, but a playing video keeps
 * decoding and holds a decoder session even while unseen, and Android caps
 * those sessions.
 *
 * The governor runs on every device, in one of two modes:
 *
 * - Phones (coarse pointer or narrow screen) and reduced motion: CAPPED. Clips
 *   within NEAR of the viewport are ranked by distance to its center and only
 *   the nearest IMG_CAP `<img>` clips and VIDEO_CAP videos play. Scrolling
 *   re-ranks, so clips take turns as they pass the middle of the screen.
 *   Under `prefers-reduced-motion` both caps are zero — these are infinite
 *   loops with no pause control, which is exactly what that setting asks us
 *   not to autoplay.
 * - Fine pointers: UNCAPPED. Everything near the screen plays; a clip farther
 *   than FAR of a viewport from it (on either axis) is held, and resumes when
 *   it comes back.
 *
 * Holding a clip, per pipeline:
 *
 * - An `<img>` clip is FROZEN — its current frame drawn onto an overlay canvas
 *   and the <img> flipped to `visibility: hidden`, which stops Chromium
 *   advancing (and decoding) the animation. On capped devices an off-screen
 *   clip is thawed instead (Chrome already pauses it), so overlays don't
 *   accumulate down the page.
 * - A video is paused — a paused video keeps its frame on screen for free. On
 *   capped devices one that stays off screen for RELEASE_MS has its pipeline
 *   torn down entirely (src removed, buffer and decoder freed) and re-armed on
 *   return. The governor also owns clip *startup*: LazyMedia and FilmReel flag
 *   a near clip with `data-clip-near` instead of playing it, and only ranking
 *   winners are promoted to fetch/play, so a clip-dense gallery scrolling in
 *   opens a handful of media pipelines instead of one per clip.
 *
 * Nothing measures the whole page. The shared observer, with a generous
 * margin (NEAR_MARGIN), keeps the set of governed clips near the viewport, and a
 * pass — run on the shared scroll frame, so on scroll, resize, observer callbacks
 * and `scheduleGovernorPass()` — only measures that set. A clip leaving the set
 * (too far away, or clipped out of view by an overflow ancestor such as a film
 * reel's strip) gets the held treatment straight from the observer callback.
 * The MutationObserver only reacts to governed media added or removed outside
 * the hero, and to a chapter going live. There is no polling interval.
 *
 * A server-rendered chapter that has not hydrated yet (`ChapterIsland`) is left
 * alone: a frozen-frame canvas in its markup would break its hydration.
 *
 * The overlay draw is allowed on a tainted canvas (cross-origin CDN images
 * taint it, but only readback is blocked, not display), so no crossorigin
 * attribute — and no cache double-fetch — is needed.
 *
 * The hero is excluded: its warp tiles are starfield thumbs whose visibility
 * the warp loop owns, and the canvas painter already does its own frame
 * stepping and triage.
 */
import { onScrollFrame, requestScrollFrame, type ScrollFrame } from '#lib/scrollFrame.ts';
import { ANIMATED_CLIPS } from './animated-clips';
import { observeShared } from './primitives/sharedObserver';

/**
 * Playing caps, per decode pipeline. `<img>` clips (animated AVIF — gallery
 * grid tiles, and every clip on browsers without AV1 video) are per-frame
 * SOFTWARE decodes, so their budget is small. `<video data-clip>` clips ride
 * the AV1 hardware decoder, but Android caps concurrent MediaCodec sessions
 * (typically ~6–8) — past that, decoders fail or silently fall back to
 * software, so the video cap stays under it.
 */
const IMG_CAP = 3;
const VIDEO_CAP = 5;
/** how far past the viewport a clip still counts as "on screen" — matches the
 *  margin Chrome itself keeps animating within, so freezes happen just out of
 *  sight and a clip scrolling in is already resolved one way or the other */
const NEAR = 0.25;
/** fine pointers: clips farther than this many viewports from the viewport
 *  are held (paused or frozen) */
const FAR = 0.5;
/** the observer margin that defines the near set: comfortably
 *  wider than both FAR and NEAR, so every clip a pass could play is in it */
const NEAR_MARGIN = '100% 50%';
/** frozen-frame overlay resolution — these are background clips, and every
 *  overlay is retained memory while frozen */
const FROZEN_DPR_CAP = 1.5;
/**
 * How long a clip video stays off screen before its media resources are torn
 * down. Pausing stops the *decode*, but a paused video keeps its buffered data
 * and (on Android) often its MediaCodec session — so a fling down the page
 * accumulates a dozen live media pipelines even with every one of them paused,
 * and the GPU pressure that builds is what breaks raster elsewhere on screen
 * (year-mark fills, images). Long enough that ordinary back-and-forth
 * scrolling never churns a release/refetch cycle.
 */
const RELEASE_MS = 2000;

type Clip = {
	img: HTMLImageElement;
	frozen: HTMLCanvasElement | null;
};

type VideoState = {
	/** outside the governed area (left the near set, or measured off screen) */
	gone: boolean;
	release_timer: ReturnType<typeof setTimeout> | 0;
};

/**
 * Set while a governor is attached. LazyMedia and FilmReel consult this: under
 * a governor they do not start clips themselves — they flag them near
 * (`data-clip-near`) and the governor's next ranking pass promotes the winners,
 * so a 13-clip gallery scrolling in doesn't open 13 media pipelines at once.
 */
let schedule_pass: (() => void) | null = null;

export function governorActive(): boolean {
	return schedule_pass !== null;
}

/** Ask the attached governor (if any) for a ranking pass on the next frame. */
export function scheduleGovernorPass(): void {
	schedule_pass?.();
}

/** pause/play IS the freeze for the video pipeline — a paused <video> holds
 *  its frame on screen at zero decode cost */
function pauseVideo(el: HTMLVideoElement) {
	if (!el.paused) el.pause();
}
function playVideo(el: HTMLVideoElement) {
	// Re-arm a released clip: the src comes back and the fetch restarts. These
	// are decorative loops, so the playback position is not restored.
	if (el.dataset.clipSrc && !el.getAttribute('src')) {
		el.src = el.dataset.clipSrc;
		delete el.dataset.clipSrc;
	}
	if (el.preload === 'none') {
		// Never force a fetch on a clip that hasn't come near the viewport:
		// `data-clip-near` is LazyMedia's signal that it has. Without it, the
		// clip keeps costing nothing.
		if (el.dataset.clipNear === undefined) return;
		el.preload = 'auto';
	}
	el.muted = true;
	if (el.paused) el.play().catch(() => {});
}
/**
 * Tear down an off-screen clip's media pipeline entirely. `removeAttribute`
 * rather than `src = ''` — an empty src is a load *error* (which would trip
 * LazyMedia's fallback-to-<img> path), an absent one is merely "no resource".
 */
function releaseVideo(el: HTMLVideoElement) {
	const src = el.getAttribute('src');
	if (!src) return;
	pauseVideo(el);
	el.dataset.clipSrc = src;
	el.removeAttribute('src');
	el.load();
}

function clipName(src: string): string {
	return decodeURIComponent(src.split('/').pop() ?? '').split('?')[0];
}

function isGovernable(img: HTMLImageElement): boolean {
	return ANIMATED_CLIPS.has(clipName(img.src));
}

function freeze(clip: Clip) {
	const img = clip.img;
	if (clip.frozen) return;
	// Not decodable yet — the next pass gets it once pixels exist.
	if (!img.complete || img.naturalWidth === 0) return;
	const parent = img.parentElement;
	if (!parent) return;
	const rect = img.getBoundingClientRect();
	if (rect.width < 1 || rect.height < 1) return;

	const dpr = Math.min(window.devicePixelRatio || 1, FROZEN_DPR_CAP);
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(rect.width * dpr));
	canvas.height = Math.max(1, Math.round(rect.height * dpr));
	const ctx = canvas.getContext('2d');
	if (!ctx) return;

	// Replicate the img's own object-fit so the frozen frame lands on exactly
	// the pixels the live clip showed. (object-position other than the default
	// center is not used on this page.)
	const style = getComputedStyle(img);
	const iw = img.naturalWidth;
	const ih = img.naturalHeight;
	const fit = style.objectFit;
	if (fit === 'cover') {
		// crop the source to the box's shape, centered
		const scale = Math.max(rect.width / iw, rect.height / ih);
		const sw = rect.width / scale;
		const sh = rect.height / scale;
		ctx.drawImage(
			img,
			(iw - sw) / 2,
			(ih - sh) / 2,
			sw,
			sh,
			0,
			0,
			canvas.width,
			canvas.height,
		);
	} else if (fit === 'contain') {
		// letterboxed: draw the whole image centered, leave the rest clear
		const scale = Math.min(rect.width / iw, rect.height / ih);
		const dw = iw * scale * dpr;
		const dh = ih * scale * dpr;
		ctx.drawImage(img, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
	} else {
		// fill (the default) — stretch to the box
		ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
	}

	// Overlay the frame where the img sits. The canvas positions against the
	// nearest positioned ancestor, so make the direct parent that ancestor —
	// a bare `position: relative` on an unpositioned wrapper is inert.
	if (getComputedStyle(parent).position === 'static') {
		parent.style.position = 'relative';
	}
	const parentRect = parent.getBoundingClientRect();
	canvas.style.position = 'absolute';
	canvas.style.left = `${rect.left - parentRect.left}px`;
	canvas.style.top = `${rect.top - parentRect.top}px`;
	canvas.style.width = `${rect.width}px`;
	canvas.style.height = `${rect.height}px`;
	canvas.style.pointerEvents = 'none';
	canvas.style.borderRadius = style.borderRadius;
	canvas.setAttribute('aria-hidden', 'true');
	img.after(canvas);
	// Hidden means unpainted, and Chromium only advances (and decodes) animated
	// images that paint — this is the actual pause.
	img.style.visibility = 'hidden';
	clip.frozen = canvas;
}

function thaw(clip: Clip) {
	if (!clip.frozen) return;
	clip.frozen.remove();
	clip.frozen = null;
	clip.img.style.visibility = '';
}

/**
 * Svelte action for the page root. Governs clips on every device: capped and
 * ranked on phones and under reduced motion, uncapped (distance only) on fine
 * pointers.
 */
export function governClips(root: HTMLElement) {
	if (
		typeof window === 'undefined' ||
		typeof MutationObserver === 'undefined' ||
		typeof IntersectionObserver === 'undefined'
	) {
		return;
	}
	const coarse = matchMedia('(pointer: coarse), (max-width: 767px)').matches;
	const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
	const capped = coarse || reduce;
	const img_cap = !capped ? Infinity : reduce ? 0 : IMG_CAP;
	const video_cap = !capped ? Infinity : reduce ? 0 : VIDEO_CAP;

	const clips = new Map<HTMLImageElement, Clip>();
	const videos = new Map<HTMLVideoElement, VideoState>();
	const near = new Set<Element>();
	/** ends the watch on each governed clip */
	const unwatch = new Map<Element, () => void>();

	/** pause now; on capped devices tear the pipeline down once it stays gone */
	function videoGone(el: HTMLVideoElement, state: VideoState) {
		pauseVideo(el);
		state.gone = true;
		if (!capped || state.release_timer) return;
		state.release_timer = setTimeout(() => {
			state.release_timer = 0;
			if (state.gone && el.isConnected) releaseVideo(el);
		}, RELEASE_MS);
	}
	function videoBack(state: VideoState) {
		state.gone = false;
		if (state.release_timer) clearTimeout(state.release_timer);
		state.release_timer = 0;
	}
	/** the treatment for a clip outside the governed area */
	function far(el: Element) {
		const clip = el instanceof HTMLImageElement ? clips.get(el) : undefined;
		// Capped devices: Chrome pauses off-screen clips by itself, so drop the
		// overlay rather than keep one per clip down the page. Fine pointers:
		// hold the frame.
		if (clip) return capped ? thaw(clip) : freeze(clip);
		const state = el instanceof HTMLVideoElement ? videos.get(el) : undefined;
		if (state) videoGone(el as HTMLVideoElement, state);
	}

	function watch(el: Element) {
		const stop = observeShared(el, NEAR_MARGIN, (is_near) => {
			if (is_near) {
				near.add(el);
			} else {
				near.delete(el);
				far(el);
			}
			requestScrollFrame();
		});
		unwatch.set(el, stop);
	}

	const isClipVideo = (el: HTMLVideoElement) =>
		el.hasAttribute('data-clip') || el.classList.contains('thumbnail-video');

	/** in the hero, or in server markup that still has to be hydrated */
	const offLimits = (el: Element) =>
		el.closest('#hero, [data-chapter]:not([data-live])') !== null;

	/** start governing any clips in `node`; true if there were any */
	function collect(node: Node): boolean {
		if (!(node instanceof Element)) return false;
		let found = false;
		const imgs = node instanceof HTMLImageElement ? [node] : node.querySelectorAll('img');
		for (const img of imgs) {
			if (clips.has(img) || !isGovernable(img) || offLimits(img)) continue;
			clips.set(img, { img, frozen: null });
			watch(img);
			found = true;
		}
		const vids =
			node instanceof HTMLVideoElement
				? isClipVideo(node)
					? [node]
					: []
				: node.querySelectorAll<HTMLVideoElement>(
						'video[data-clip], video.thumbnail-video',
					);
		for (const vid of vids) {
			if (videos.has(vid) || offLimits(vid)) continue;
			videos.set(vid, { gone: false, release_timer: 0 });
			watch(vid);
			found = true;
		}
		return found;
	}

	/** stop governing any clips in a removed `node`; true if there were any */
	function forget(node: Node): boolean {
		if (!(node instanceof Element)) return false;
		let found = false;
		const els: Element[] =
			node instanceof HTMLImageElement || node instanceof HTMLVideoElement
				? [node]
				: [...node.querySelectorAll('img, video')];
		for (const el of els) {
			const clip = el instanceof HTMLImageElement ? clips.get(el) : undefined;
			const state = el instanceof HTMLVideoElement ? videos.get(el) : undefined;
			if (!clip && !state) continue;
			found = true;
			unwatch.get(el)?.();
			unwatch.delete(el);
			near.delete(el);
			if (clip) {
				thaw(clip);
				clips.delete(clip.img);
			}
			if (state) {
				videoBack(state);
				videos.delete(el as HTMLVideoElement);
			}
		}
		return found;
	}

	collect(root);
	const mo = new MutationObserver((records) => {
		let changed = false;
		for (const r of records) {
			if (r.target instanceof Element && r.target.closest('#hero')) continue;
			// a chapter just went live
			if (r.type === 'attributes' && collect(r.target)) changed = true;
			for (const n of r.removedNodes) if (forget(n)) changed = true;
			for (const n of r.addedNodes) if (collect(n)) changed = true;
		}
		if (changed) requestScrollFrame();
	});
	mo.observe(root, { childList: true, subtree: true, attributeFilter: ['data-live'] });

	// What the read phase found, for the write phase of the same frame. A pass is
	// split this way because it runs on every scroll frame: measuring after
	// another module has written forces the page's style and layout a second time.
	let far_els: Element[] = [];
	let near_imgs: { clip: Clip; dist: number }[] = [];
	let near_vids: { el: HTMLVideoElement; state: VideoState; dist: number }[] = [];

	function measurePass({ vh, vw }: ScrollFrame) {
		far_els = [];
		near_imgs = [];
		near_vids = [];
		const center = vh / 2;
		// Capped devices: on screen means within NEAR vertically and inside the
		// viewport horizontally. Fine pointers: the half-viewport rule on both
		// axes.
		const my = vh * (capped ? NEAR : FAR);
		const mx = capped ? 0 : vw * FAR;
		const offscreen = (rect: DOMRect) =>
			rect.width < 1 ||
			rect.bottom < -my ||
			rect.top > vh + my ||
			rect.right < -mx ||
			rect.left > vw + mx;

		for (const el of near) {
			if (!el.isConnected) {
				forget(el);
				continue;
			}
			const rect = el.getBoundingClientRect(); // hidden imgs keep their box
			if (offscreen(rect)) {
				far_els.push(el);
				continue;
			}
			const dist = Math.abs((rect.top + rect.bottom) / 2 - center);
			const clip = el instanceof HTMLImageElement ? clips.get(el) : undefined;
			if (clip) {
				near_imgs.push({ clip, dist });
				continue;
			}
			const state = el instanceof HTMLVideoElement ? videos.get(el) : undefined;
			if (state) near_vids.push({ el: el as HTMLVideoElement, state, dist });
		}
	}

	function applyPass() {
		for (const el of far_els) far(el);
		// Ranking only matters under a cap; uncapped, everything on screen plays.
		if (capped) {
			near_imgs.sort((a, b) => a.dist - b.dist);
			near_vids.sort((a, b) => a.dist - b.dist);
		}
		for (let i = 0; i < near_imgs.length; i++) {
			if (i < img_cap) thaw(near_imgs[i].clip);
			else freeze(near_imgs[i].clip);
		}
		for (let i = 0; i < near_vids.length; i++) {
			const { el, state } = near_vids[i];
			videoBack(state);
			if (i < video_cap) {
				playVideo(el);
				continue;
			}
			// Over the cap but on screen: paused, yet it must still show a
			// frame. A clip that was released while off screen has no src and
			// so no frame — give the src back (still paused) so the first frame
			// returns; and a flagged-near clip that never won a slot still gets
			// to fetch so its box isn't empty, it just doesn't get to loop.
			if (el.dataset.clipSrc && !el.getAttribute('src')) {
				el.src = el.dataset.clipSrc;
				delete el.dataset.clipSrc;
			}
			if (el.preload === 'none' && el.dataset.clipNear !== undefined) {
				el.preload = 'auto';
			}
			pauseVideo(el);
		}
	}

	const unsubscribe = onScrollFrame({ read: measurePass, write: applyPass });
	schedule_pass = requestScrollFrame;
	requestScrollFrame();

	return {
		destroy() {
			schedule_pass = null;
			for (const stop of unwatch.values()) stop();
			unwatch.clear();
			mo.disconnect();
			unsubscribe();
			for (const clip of clips.values()) thaw(clip);
			clips.clear();
			for (const [el, state] of videos) {
				videoBack(state);
				if (el.dataset.clipSrc && !el.getAttribute('src')) {
					el.src = el.dataset.clipSrc;
					delete el.dataset.clipSrc;
				}
			}
			videos.clear();
			near.clear();
		},
	};
}
