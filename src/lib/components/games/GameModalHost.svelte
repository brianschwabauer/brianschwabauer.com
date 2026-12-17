<script lang="ts">
	import { untrack, type Component } from 'svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import type { GameSlug } from '#lib/games/catalog.ts';
	import { registerGameModal } from './game-modal.ts';

	/**
	 * Opens the games in a dialog over the home page, deep-linked the way the
	 * lightboxes are: `?game=<slug>` in the URL, a history entry pushed on
	 * open (so Back closes it), replaced on close and on switching games.
	 *
	 * This host is all that ships with the home page. The dialog, the player
	 * and the games load on the first open, or at load when the URL already
	 * carries `?game=`. Nothing renders on the server: a deep link opens once
	 * the page is up.
	 */

	type ModalProps = { open: boolean; slug: GameSlug; from?: HTMLElement };

	// Repeated from the catalog on purpose: importing it would pull every
	// game's copy into the home page's initial JS just to check a param.
	const SLUGS: readonly GameSlug[] = ['pac-attack', 'shooter-pilot', 'street-fighter'];

	let open = $state(false);
	let slug = $state<GameSlug>('pac-attack');
	let from = $state<HTMLElement>();
	let GameModal = $state<Component<ModalProps, object, 'open' | 'slug'>>();
	let loading: Promise<void> | undefined;

	function load() {
		loading ??= import('./GameModal.svelte').then(
			(mod) => {
				GameModal = mod.default;
			},
			(error) => {
				// The dialog's chunk didn't arrive (offline, a stale deploy): go
				// where the link pointed instead.
				console.error('Game dialog failed to load', error);
				loading = undefined;
				location.assign(`/games/${slug}`);
			},
		);
		return loading;
	}

	$effect(() =>
		registerGameModal((next, el) => {
			from = el;
			slug = next;
			open = true;
		}),
	);

	$effect(() => {
		if (open) load();
	});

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
	function urlFor(value: GameSlug | null) {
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

	// The dialog's state (`open` + `slug`) is the source of truth, as in
	// LightboxGallery: when it changes we write the URL to match, push on open,
	// replace on close or on a switch. The URL is only read to react to it
	// changing on its own: Back/Forward, and a deep link at load (both
	// start from null here, so a `?game=` present at load counts as a change).
	// `last_open` / `last_url` hold what was last synced, so each change goes
	// one way exactly once and never bounces back.
	let last_open: GameSlug | null = null;
	let last_url: GameSlug | null = null;

	$effect(() => {
		const current = open ? slug : null;
		const target = url_slug;
		untrack(() => {
			if (current !== last_open) {
				const was_open = last_open !== null;
				last_open = current;
				writeUrl(!was_open && current !== null, urlFor(current));
				last_url = url_slug;
			} else if (target !== last_url) {
				last_url = target;
				if (target !== current) {
					if (target) {
						from = undefined;
						slug = target;
						open = true;
					} else {
						open = false;
					}
				}
				last_open = open ? slug : null;
			}
		});
	});
</script>

{#if GameModal}
	<GameModal bind:open bind:slug {from} />
{/if}
