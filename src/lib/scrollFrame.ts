/**
 * The one scroll/resize listener and the one requestAnimationFrame for every
 * per-scroll-frame effect on the site.
 *
 * Reading `window.scrollY` (or a rect, or `offsetHeight`) makes Blink bring
 * style and layout up to date first. When the header, the section spy, the
 * scroll-progress bus and the Creed loops each had their own listener and
 * their own rAF, those reads landed between other modules' style writes —
 * and Svelte flushes state in a microtask between rAF callbacks, so every
 * later callback's read paid for a fresh style recalc. Thousands of forced
 * recalcs per scroll pass, and main-thread content a frame behind the scroll.
 *
 * Here every frame runs in two phases inside a single rAF callback: the
 * frame's scroll position and viewport size are read once, every subscriber
 * measures (`read`: DOM reads only), then every subscriber writes (`write`:
 * state and style writes only, no layout reads). Svelte's microtask flush
 * happens once, after the whole frame, so all of that is one style/layout
 * update instead of one per module.
 *
 * Each callback is isolated: one subscriber throwing must not freeze every
 * subscriber after it, on every frame — which reads as "scroll effects
 * stopped working" page-wide.
 */

export type ScrollFrame = {
	scroll_y: number;
	/** `window.innerHeight` */
	vh: number;
	/** `window.innerWidth` */
	vw: number;
};

export type ScrollFrameSubscriber = {
	/** DOM measurement only. Runs for every subscriber before any `write`. */
	read?: (frame: ScrollFrame) => void;
	/** State/style writes only. Runs after every subscriber's `read`. */
	write?: (frame: ScrollFrame) => void;
};

const subscribers = new Set<ScrollFrameSubscriber>();
let raf = 0;
let listening = false;

/**
 * A fresh frame object, read now. For one-shot use outside the loop (a
 * subscriber's initial run); inside the loop use the frame you are handed.
 */
export function readScrollFrame(): ScrollFrame {
	return { scroll_y: window.scrollY, vh: window.innerHeight, vw: window.innerWidth };
}

function runPhase(
	list: ScrollFrameSubscriber[],
	phase: 'read' | 'write',
	frame: ScrollFrame,
) {
	for (const sub of list) {
		// a subscriber that left during an earlier callback this frame is skipped
		if (!subscribers.has(sub)) continue;
		const callback = sub[phase];
		if (!callback) continue;
		try {
			callback(frame);
		} catch (err) {
			console.error(`scroll-frame ${phase} failed:`, err);
		}
	}
}

function flush() {
	raf = 0;
	const frame = readScrollFrame();
	// Snapshot, so a subscriber added mid-frame doesn't get a write without
	// the read it pairs with.
	const list = [...subscribers];
	runPhase(list, 'read', frame);
	runPhase(list, 'write', frame);
}

/**
 * Ask for a frame without a scroll event — after an invalidation, or when an
 * IntersectionObserver re-admits an element. Coalesces with any frame
 * already pending. No-op on the server and while nobody is subscribed.
 */
export function requestScrollFrame() {
	if (typeof window === 'undefined' || raf || subscribers.size === 0) return;
	raf = requestAnimationFrame(flush);
}

/**
 * Whether a frame is already queued. A scroll event requests its frame before
 * the browser runs this frame's rAF callbacks, so a separate rAF loop that
 * sees `true` here knows the shared frame will run after it in the same frame
 * — and can leave its work to that frame's subscriber instead of doing it
 * twice.
 */
export function scrollFramePending() {
	return raf !== 0;
}

function setup() {
	if (listening) return;
	listening = true;
	window.addEventListener('scroll', requestScrollFrame, { passive: true });
	window.addEventListener('resize', requestScrollFrame);
}

function teardown() {
	if (!listening) return;
	listening = false;
	window.removeEventListener('scroll', requestScrollFrame);
	window.removeEventListener('resize', requestScrollFrame);
	if (raf) cancelAnimationFrame(raf);
	raf = 0;
}

/**
 * Subscribe to the shared scroll frame. Nothing runs at subscribe time unless
 * `immediate` is set, in which case `read` then `write` run once, now, with a
 * freshly read frame — for subscribers whose state must be right before the
 * first scroll. Returns an unsubscribe; the listeners are removed when the
 * last subscriber leaves. SSR-safe (no-op on the server).
 */
export function onScrollFrame(
	subscriber: ScrollFrameSubscriber,
	options: { immediate?: boolean } = {},
): () => void {
	if (typeof window === 'undefined') return () => {};
	setup();
	subscribers.add(subscriber);
	if (options.immediate) {
		const frame = readScrollFrame();
		subscriber.read?.(frame);
		subscriber.write?.(frame);
	}
	return () => {
		subscribers.delete(subscriber);
		if (subscribers.size === 0) teardown();
	};
}
