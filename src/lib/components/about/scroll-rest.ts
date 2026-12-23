/**
 * Runs `callback` once the page is still, or moving no faster than somebody
 * reading — straight away if it already is.
 *
 * For work that blocks the main thread and can't be made small, like setting up
 * a 3D scene: done in the middle of a fast scroll it is a visible hitch, and
 * wasted on a chapter that is only being passed. In the pause between two flicks
 * nobody notices it. Returns a cancel.
 */
const CHECK_MS = 100;
/** Checks in a row that have to agree: on a busy page the scroll position can sit
 *  still for one of them while the screen keeps moving. */
const CALM_CHECKS = 2;
/** Screens a second. */
const READING_PACE = 0.6;

export function whenScrollRests(callback: () => void): () => void {
	let last_y = window.scrollY;
	let last_at = performance.now();
	let calm = 0;
	let timer = window.setTimeout(function check() {
		const now = performance.now();
		const y = window.scrollY;
		const pace = (Math.abs(y - last_y) / window.innerHeight / (now - last_at)) * 1000;
		calm = pace <= READING_PACE ? calm + 1 : 0;
		if (calm >= CALM_CHECKS) return callback();
		last_y = y;
		last_at = now;
		timer = window.setTimeout(check, CHECK_MS);
	}, CHECK_MS);
	return () => clearTimeout(timer);
}

/** Lets the browser handle input and draw a frame between two heavy steps. */
export function breather(): Promise<void> {
	return new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
}
