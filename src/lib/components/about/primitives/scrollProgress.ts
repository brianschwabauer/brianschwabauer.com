/**
 * One scroll listener for every scroll-progress effect on the page.
 *
 * The about page has a dozen-plus elements that each want "where am I in the
 * viewport?" on scroll. Giving each its own window listener meant every one of
 * them did a `getBoundingClientRect()` on every scroll event forever, even
 * when the element was twenty sections away. This module rides the site-wide
 * scroll frame (`#lib/scrollFrame.ts`) instead, so all callbacks run at most
 * once per frame — and each subscribed element is IntersectionObserver-gated,
 * so an element that is nowhere near the viewport costs nothing at all.
 *
 * The rootMargin is generous (25% of the viewport in each direction) so a
 * progress effect is already running by the time its element could possibly
 * be seen — nothing pops in. When an element re-enters the margin its
 * callback runs on the next frame, so its state is correct before it can be
 * seen. Without IntersectionObserver the gate fails open and every subscriber
 * runs every frame, which is exactly the old behaviour.
 *
 * Callbacks receive the element's fresh `getBoundingClientRect()` and the
 * shared frame (scroll position and viewport size, read once per frame — use
 * `frame.vh` rather than reading `window.innerHeight` again). Every rect is
 * read in the scroll frame's read phase and every callback runs in its write
 * phase, so a callback that writes styles can't force another subscriber's
 * read — on this bus or any other — into a fresh layout.
 */
import { onScrollFrame, requestScrollFrame, type ScrollFrame } from '#lib/scrollFrame.ts';

/**
 * Why the callback is running: `scroll` is the shared per-frame loop, `enter`
 * is the IntersectionObserver admitting the element to that loop (its first
 * call included). Most subscribers only care about the rect; `enter` exists for the ones that need to know "you may have been
 * skipped/rastered-out since I last ran" — see YearMark's repaint nudge.
 */
export type ProgressReason = 'enter' | 'scroll';

type ProgressCallback = (
	rect: DOMRect,
	reason: ProgressReason,
	frame: ScrollFrame,
) => void;

interface Subscriber {
	callback: ProgressCallback;
	visible: boolean;
	/** re-admitted by the observer since the last frame: the next call is `enter` */
	entered: boolean;
}

const subscribers = new Map<Element, Subscriber>();
/** this frame's rects, from the read phase, for the write phase */
let measured: [Subscriber, DOMRect][] = [];
let io: IntersectionObserver | null = null;
let stopFrame: (() => void) | null = null;

function read() {
	measured = [];
	for (const [el, sub] of subscribers) {
		if (sub.visible) measured.push([sub, el.getBoundingClientRect()]);
	}
}

function write(frame: ScrollFrame) {
	const list = measured;
	measured = [];
	// Each callback is isolated: one subscriber throwing must not silently
	// freeze every subscriber after it in the map — on every frame — which
	// reads as "scroll effects stopped working" page-wide.
	for (const [sub, rect] of list) {
		const reason = sub.entered ? 'enter' : 'scroll';
		sub.entered = false;
		try {
			sub.callback(rect, reason, frame);
		} catch (err) {
			console.error('scroll-progress subscriber failed:', err);
		}
	}
}

function setup() {
	if (stopFrame) return;
	stopFrame = onScrollFrame({ read, write });
	if (typeof IntersectionObserver !== 'undefined') {
		io = new IntersectionObserver(
			(entries) => {
				let entered = false;
				for (const entry of entries) {
					const sub = subscribers.get(entry.target);
					if (!sub) continue;
					sub.visible = entry.isIntersecting;
					sub.entered = sub.visible;
					if (sub.visible) entered = true;
				}
				// Run once on entry so state is right before the next scroll. The
				// rect is read in the next frame's read phase, not here: a read
				// in this callback would land between other modules' writes.
				if (entered) requestScrollFrame();
			},
			{ rootMargin: '25% 0px' },
		);
	}
}

function teardown() {
	if (!stopFrame) return;
	stopFrame();
	stopFrame = null;
	measured = [];
	io?.disconnect();
	io = null;
}

/**
 * Subscribe `el` to the shared scroll loop. `callback` runs with the element's
 * fresh rect and the frame at most once per frame while the element is within
 * 25% of the viewport, and once each time it enters that range — on the first
 * frame after subscribing if it is already there.
 *
 * Nothing is measured at subscribe time, on purpose. Most subscribers mount in
 * a `content-visibility: auto` section that is far off screen, and a rect read
 * inside one makes the browser lay out the whole section it was skipping. Done
 * once per element while the page hydrates, that was a second of blocked main
 * thread on a phone, for elements nobody could see. Until an element comes
 * near, its state is simply whatever it was initialized to.
 *
 * One subscription per element — subscribing the same element again replaces
 * the previous callback. Returns an unsubscribe. SSR-safe (no-op on the server).
 */
export function onScrollProgress(el: Element, callback: ProgressCallback): () => void {
	if (typeof window === 'undefined') return () => {};
	setup();
	// Fail open: without IO the subscriber is simply always "visible".
	const sub: Subscriber = { callback, visible: io === null, entered: false };
	subscribers.set(el, sub);
	if (io) io.observe(el);
	else requestScrollFrame();
	return () => {
		subscribers.delete(el);
		io?.unobserve(el);
		if (subscribers.size === 0) teardown();
	};
}
