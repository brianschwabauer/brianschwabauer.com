/**
 * The seam between the home page's game links and its game modal.
 *
 * Kept tiny on purpose: the chapters import it, and the host that registers
 * here hydrates with the home page, so this file is all of the games code in
 * the home page's initial JS. The modal, the player and the games themselves
 * load only on the first open.
 */
import type { AnyGameSlug } from '#lib/games/catalog.ts';

type Opener = (slug: AnyGameSlug, from?: HTMLElement) => void;

let opener: Opener | null = null;

/** Called by the modal host while it is mounted. Returns the unregister. */
export function registerGameModal(fn: Opener) {
	opener = fn;
	return () => {
		if (opener === fn) opener = null;
	};
}

/**
 * A plain left click: no modifier keys, nothing else handled it. Anything
 * else (middle click, Cmd/Ctrl-click, Shift-click) keeps the link's own
 * behavior, so a new tab or window still gets the game's page.
 */
export function isPlainClick(event: MouseEvent) {
	return (
		!event.defaultPrevented &&
		event.button === 0 &&
		!event.metaKey &&
		!event.ctrlKey &&
		!event.shiftKey &&
		!event.altKey
	);
}

/**
 * Click handler for a link to /games/<slug>: opens the game in the modal
 * instead of navigating, when a modal host is on the page. Without one (or
 * for a modified click) the link navigates as usual.
 */
export function openGame(
	event: MouseEvent & { currentTarget: HTMLElement },
	slug: AnyGameSlug,
) {
	if (!opener || !isPlainClick(event)) return;
	event.preventDefault();
	opener(slug, event.currentTarget);
}
