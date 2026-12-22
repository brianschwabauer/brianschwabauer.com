<script lang="ts">
	import { untrack, type Component, type ComponentProps } from 'svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import type { AnyGameSlug } from '#lib/games/catalog.ts';
	import type BoxyOverlayType from './BoxyOverlay.svelte';
	import type GameModalType from './GameModal.svelte';
	import { registerGameModal } from './game-modal.ts';

	/**
	 * Opens the games over the home page (the Flash ones in a dialog, Boxy
	 * McSquares across the whole screen), deep-linked the way the
	 * lightboxes are: `?game=<slug>` in the URL, a history entry pushed on
	 * open (so Back closes it), replaced on close and on switching games.
	 *
	 * This host is all that ships with the home page. The dialog, the players
	 * and the games load on the first open, or at load when the URL already
	 * carries `?game=`. Nothing renders on the server: a deep link opens once
	 * the page is up.
	 */

	// Repeated from the catalog on purpose: importing it would pull every
	// game's copy into the home page's initial JS just to check a param.
	const BOXY = 'boxy-mcsquares';
	const SLUGS: readonly AnyGameSlug[] = [
		'bear-bus-bash',
		'scott-hirons-experience',
		'flava-g',
		'search-for-the-treasure',
		'pac-attack',
		'shooter-pilot',
		'street-fighter',
		BOXY,
	];

	/** The open game, or null. */
	let current = $state<AnyGameSlug | null>(null);
	let from = $state<HTMLElement>();
	let GameModal = $state.raw<Component<ComponentProps<typeof GameModalType>>>();
	let BoxyOverlay = $state.raw<Component<ComponentProps<typeof BoxyOverlayType>>>();

	async function load(slug: AnyGameSlug) {
		try {
			if (slug === BOXY) BoxyOverlay ??= (await import('./BoxyOverlay.svelte')).default;
			else GameModal ??= (await import('./GameModal.svelte')).default;
		} catch (error) {
			// The chunk didn't arrive (offline, a stale deploy): go where the
			// link pointed instead.
			console.error('Game failed to load', error);
			location.assign(`/games/${slug}`);
		}
	}

	$effect(() =>
		registerGameModal((next, el) => {
			from = el;
			current = next;
		}),
	);

	$effect(() => {
		if (current) load(current);
	});

	function pick(next: AnyGameSlug) {
		// Nothing on the page to grow out of: the link is inside the dialog.
		from = undefined;
		current = next;
	}
	function close() {
		current = null;
	}

	/**
	 * The game the URL says is open, or null. A shallow `goto` (ours, and the
	 * Back/Forward through its entries) moves `page.shallow.url` and leaves
	 * `page.url` on the last real navigation, so the shallow URL wins.
	 */
	const url_slug = $derived.by(() => {
		const value = (page.shallow?.url ?? page.url).searchParams.get('game');
		return SLUGS.find((s) => s === value) ?? null;
	});

	// Build the target URL from the live address (`location`), never from
	// `page.url`: it doesn't follow a shallow `goto`, and the shallow URL
	// lags our own write, so reading either back drops params or the hash.
	function urlFor(value: AnyGameSlug | null) {
		const u = new URL(location.href);
		if (value) u.searchParams.set('game', value);
		else u.searchParams.delete('game');
		return u.pathname + u.search + u.hash;
	}

	function writeUrl(push: boolean, url: string) {
		goto(url, { shallow: true, replace: !push, state: page.state }).catch(() => {
			history[push ? 'pushState' : 'replaceState'](history.state, '', url);
		});
	}

	// The open game (`current`) is the source of truth, as in
	// LightboxGallery: when it changes we write the URL to match, push on open,
	// replace on close or on a switch. The URL is only read to react to it
	// changing on its own: Back/Forward, and a deep link at load (both
	// start from null here, so a `?game=` present at load counts as a change).
	// `last_open` / `last_url` hold what was last synced, so each change goes
	// one way exactly once and never bounces back.
	let last_open: AnyGameSlug | null = null;
	let last_url: AnyGameSlug | null = null;

	$effect(() => {
		const showing = current;
		const target = url_slug;
		untrack(() => {
			if (showing !== last_open) {
				const was_open = last_open !== null;
				last_open = showing;
				writeUrl(!was_open && showing !== null, urlFor(showing));
				last_url = url_slug;
			} else if (target !== last_url) {
				last_url = target;
				if (target !== showing) {
					if (target) from = undefined;
					current = target;
				}
				last_open = target;
			}
		});
	});
</script>

{#if GameModal}
	<GameModal
		slug={current === BOXY ? null : current}
		{from}
		onpick={pick}
		onclose={close} />
{/if}
{#if BoxyOverlay && current === BOXY}
	<BoxyOverlay {from} onclose={close} />
{/if}
