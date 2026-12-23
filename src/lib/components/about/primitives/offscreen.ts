/**
 * Marks an element `data-offscreen` while it is well away from the viewport,
 * so the CSS can hold its decorative loops still:
 *
 *     <div class="spill" {@attach markOffscreen}></div>
 *     .spill:global([data-offscreen]) { animation-play-state: paused; }
 *
 * Chrome restyles every running CSS animation on every main-thread frame,
 * however far off screen it is, and with `content-visibility: auto` the
 * neighbouring sections are rendered — so their ambient loops were ticking
 * (one of them forcing a layout per frame) while you read another chapter.
 *
 * Attach it to a box that does not move with the animation it gates (the
 * section-sized layer, the stage the loop plays on), never to the moving part:
 * a band that sweeps itself out of view would be held there and never come
 * back. The 200px lead resumes a loop before it can be seen, so nothing is
 * ever caught frozen at the viewport edge, and paused rather than removed, it
 * picks up mid-cycle where it stopped.
 *
 * Fails open: the attribute is only ever set from the observer's callback, so
 * without IntersectionObserver, or before its first report, everything runs.
 */
import { observeShared } from './sharedObserver';

const ROOT_MARGIN = '200px 0px';

export function markOffscreen(element: Element) {
	if (typeof IntersectionObserver === 'undefined') return;
	const stop = observeShared(element, ROOT_MARGIN, (near) =>
		element.toggleAttribute('data-offscreen', !near),
	);
	return () => {
		stop();
		element.removeAttribute('data-offscreen');
	};
}
