<script lang="ts">
	import { ThemeToggle } from '@delightstack/components/actions';
	import { ripple } from '@delightstack/utilities';
	import { page } from '$app/state';
	import { hideHeaderLogo, searchOpen } from '#lib/stores/navState.ts';
	import { onScrollFrame } from '#lib/scrollFrame.ts';
	import type SearchModal from '#lib/components/search/SearchModal.svelte';

	let { showThemeToggle = false, invertLogo = false } = $props();

	let scrolled = $state(false);

	// SearchModal pulls in @orama/orama, which is too heavy for the initial
	// bundle of every page. Load it lazily: warm the import on intent (hovering
	// the search button or pressing the shortcut modifier), and mount it the
	// first time search opens. The modal reacts to its `open` prop on mount, so
	// a late mount with open=true still shows it once the chunk arrives.
	let SearchModalComp = $state<typeof SearchModal | null>(null);
	let search_modal_promise: Promise<unknown> | null = null;

	function warmSearchModal() {
		if (typeof window === 'undefined' || search_modal_promise) return;
		search_modal_promise = import('#lib/components/search/SearchModal.svelte').then(
			(m) => (SearchModalComp = m.default),
		);
	}

	$effect(() => {
		if ($searchOpen && !SearchModalComp) warmSearchModal();
	});

	if (typeof window !== 'undefined') {
		$effect(() =>
			// On the shared scroll frame rather than its own scroll listener: a
			// scrollY read inside the scroll event forced a style/layout update
			// mid-frame, and on the home page that was the costliest read of all.
			// `immediate` seeds it from the current scroll position, so a reload
			// that lands mid-page (via browser scroll restoration) renders the
			// scrolled chrome immediately instead of waiting for the first scroll.
			onScrollFrame(
				{
					write: (frame) => {
						scrolled = frame.scroll_y > 50;
					},
				},
				{ immediate: true },
			),
		);
	}

	$effect(() => {
		function handleShortcut(e: KeyboardEvent) {
			// Warm the lazy SearchModal chunk as soon as a shortcut modifier goes
			// down — by the time ⌘K / Ctrl+K completes, the import is in flight.
			if (e.metaKey || e.ctrlKey) warmSearchModal();
			if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
				e.preventDefault();
				$searchOpen = true;
			} else if (e.key === '/' && !$searchOpen) {
				const t = e.target as HTMLElement | null;
				const tag = t?.tagName;
				if (tag === 'INPUT' || tag === 'TEXTAREA' || t?.isContentEditable) return;
				e.preventDefault();
				$searchOpen = true;
			}
		}
		window.addEventListener('keydown', handleShortcut);
		return () => window.removeEventListener('keydown', handleShortcut);
	});

	const onRootPage = $derived(page.url.pathname === '/');
	// The Extended Cut is the home page's story at full length, with the same
	// hero and the same bottom nav.
	const onStoryPage = $derived(onRootPage || page.url.pathname === '/extended-cut');
	const onBlogPage = $derived(
		page.url.pathname === '/blog' || page.url.pathname.startsWith('/blog/'),
	);
	const onContactPage = $derived(page.url.pathname === '/contact');
	const logoHidden = $derived($hideHeaderLogo);

	function handleLogoClick(e: MouseEvent) {
		if (onRootPage) {
			e.preventDefault();
			window.scrollTo({ top: 0 });
		}
	}
</script>

<header class="header" class:scrolled class:root-page={onStoryPage}>
	<div class="header-inner">
		<a
			href="/"
			class="logo"
			class:hidden={logoHidden}
			class:on-dark={invertLogo}
			onclick={handleLogoClick}
			aria-label={onRootPage
				? 'Brian Schwabauer — back to top'
				: 'Brian Schwabauer — go to homepage'}
			aria-current={onRootPage ? 'page' : undefined}
			tabindex={logoHidden ? -1 : 0}>
			<img src="/logo.svg" alt="" class="logo-img" class:invert={invertLogo} />
		</a>

		<div class="header-actions">
			{#if showThemeToggle}
				<ThemeToggle />
			{/if}
			<a
				href="/blog"
				class="nav-link"
				class:on-dark={invertLogo}
				class:active={onBlogPage}
				aria-current={onBlogPage ? 'page' : undefined}
				{@attach ripple({ zIndex: 1 })}>
				Blog
			</a>
			<a
				href="/contact"
				class="nav-link"
				class:on-dark={invertLogo}
				class:active={onContactPage}
				aria-current={onContactPage ? 'page' : undefined}
				{@attach ripple({ zIndex: 1 })}>
				Contact
			</a>
			<button
				type="button"
				class="search-btn"
				class:on-dark={invertLogo}
				onclick={() => ($searchOpen = true)}
				onpointerover={warmSearchModal}
				onfocus={warmSearchModal}
				aria-label="Search the site"
				title="Search (⌘K)"
				{@attach ripple({ zIndex: 1 })}>
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					aria-hidden="true">
					<circle cx="11" cy="11" r="7" />
					<path d="m20 20-3.5-3.5" />
				</svg>
			</button>
		</div>
	</div>
</header>

{#if SearchModalComp}
	<SearchModalComp bind:open={$searchOpen} />
{/if}

<style>
	.header {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		z-index: var(--layer-sticky);
		padding: var(--space-3) 0;
		transition:
			background-color var(--duration-normal),
			backdrop-filter var(--duration-normal);
	}

	.header.scrolled {
		background-color: color-mix(in srgb, var(--color-bg) 70%, transparent);
		backdrop-filter: blur(12px);
		border-bottom: 1px solid var(--color-border);
	}

	/* On mobile the home page's top bar isn't fixed — it scrolls away with the
	   hero. The bottom nav (RootNavDropdown) takes over past the hero. */
	@media (max-width: 768px) {
		.header.root-page {
			position: absolute;
		}
	}

	.header-inner {
		display: flex;
		align-items: center;
		justify-content: space-between;
		max-width: var(--breakpoint-xl);
		margin: 0 auto;
		padding: 0 var(--space-3);
	}

	@media (min-width: 768px) {
		.header-inner {
			padding: 0 var(--space-7);
		}
	}

	.logo {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		font-weight: 700;
		font-size: var(--text-xl);
		color: var(--color-text);
		text-decoration: none;
		border-radius: 8px;
		padding: 4px 6px;
		margin: -4px -6px;
		transition:
			opacity 200ms ease,
			transform 200ms ease,
			background-color var(--duration-fast),
			box-shadow var(--duration-fast),
			visibility 0s linear 0s;
	}
	.logo:hover .logo-img {
		transition-duration: 0s;
		transform: scale(1.04);
	}
	.logo:active .logo-img {
		transform: scale(0.97);
	}
	.logo:focus {
		outline: none;
	}
	.logo:focus-visible {
		outline: 2px solid var(--color-action);
		outline-offset: 2px;
	}
	.logo.on-dark:focus-visible {
		outline-color: rgba(0, 242, 195, 0.8);
	}
	.logo.hidden {
		opacity: 0;
		pointer-events: none;
		transform: translateY(-4px);
		visibility: hidden;
		transition:
			opacity 200ms ease,
			transform 200ms ease,
			visibility 0s linear 200ms;
	}

	.logo-img {
		height: 32px;
		width: auto;
		transition: transform var(--duration-fast);
	}

	.logo-img.invert {
		filter: brightness(0) invert(1);
	}

	@media (prefers-reduced-motion: reduce) {
		.logo-img,
		.nav-link,
		.search-btn {
			transition: none;
		}
		.logo:hover .logo-img,
		.logo:active .logo-img,
		.nav-link:active,
		.search-btn:active {
			transition-duration: 0s;
			transform: none;
			--press: 0;
		}
	}

	.header-actions {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin-left: auto;
		@media (max-width: 768px) {
			gap: var(--space-1);
		}
	}

	/* Registered so the press depth interpolates on its own transition
	   entry — the hover rule's 0s durations can't touch it. Same recipe as
	   the blog tag chips (see PostFilters.svelte). */
	@property --press {
		syntax: '<number>';
		inherits: false;
		initial-value: 0;
	}

	.nav-link {
		/* position + overflow so the ripple overlay is anchored inside the
		   pill and clipped to its shape. */
		position: relative;
		overflow: hidden;
		font-size: var(--text-sm);
		font-weight: 500;
		color: var(--color-text-muted);
		padding: 0.5rem 1rem;
		border-radius: 999px;
		border: 1px solid var(--color-border);
		background: transparent;
		-webkit-tap-highlight-color: transparent;
		/* `perspective()` inside the transform so each pill is its own
		   vanishing point instead of tipping toward the row's center. */
		transform: perspective(100px)
			translate3d(
				0,
				calc(var(--press) * 1px),
				calc(var(--press) * clamp(-10px, 0.2em - 12px, -2px))
			);
		transition:
			color var(--duration-fast),
			background-color var(--duration-fast),
			border-color var(--duration-fast),
			--press 200ms ease;
		@media (max-width: 768px) {
			padding: 0.45rem 0.75rem;
		}
	}
	.nav-link:active {
		--press: 1;
	}
	.nav-link:hover {
		/* Instant hover-in for everything except --press, which keeps its
		   duration so the :active depress animates even while hovered. */
		transition-duration: 0s, 0s, 0s, 200ms;
		color: var(--color-text);
		background: var(--color-action-bg);
		border-color: var(--color-action);
	}
	.nav-link.on-dark {
		color: rgba(255, 255, 255, 0.78);
		border-color: rgba(255, 255, 255, 0.22);
	}
	.nav-link.on-dark:hover {
		transition-duration: 0s, 0s, 0s, 200ms;
		color: #fff;
		background: rgba(0, 242, 195, 0.15);
		border-color: rgba(0, 242, 195, 0.45);
	}
	.nav-link.active,
	.nav-link.active:hover {
		transition-duration: 0s, 0s, 0s, 200ms;
		color: var(--color-action);
		background: var(--color-action-bg);
		border-color: var(--color-action);
	}
	.nav-link.active.on-dark,
	.nav-link.active.on-dark:hover {
		transition-duration: 0s, 0s, 0s, 200ms;
		color: #fff;
		background: rgba(0, 242, 195, 0.15);
		border-color: rgba(0, 242, 195, 0.45);
	}

	.search-btn {
		/* position + overflow so the ripple overlay is anchored inside the
		   circle and clipped to it. */
		position: relative;
		overflow: hidden;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 36px;
		height: 36px;
		border-radius: 999px;
		border: 1px solid var(--color-border);
		color: var(--color-text-muted);
		background: transparent;
		-webkit-tap-highlight-color: transparent;
		transform: perspective(100px)
			translate3d(
				0,
				calc(var(--press) * 1px),
				calc(var(--press) * clamp(-10px, 0.2em - 12px, -2px))
			);
		transition:
			color var(--duration-fast),
			background-color var(--duration-fast),
			border-color var(--duration-fast),
			--press 200ms ease;
		&:hover {
			transition-duration: 0s, 0s, 0s, 200ms;
			color: var(--color-text);
			background: var(--color-action-bg);
			border-color: var(--color-action);
		}
		&:active {
			--press: 1;
		}
	}
	.search-btn svg {
		width: 16px;
		height: 16px;
	}
	.search-btn.on-dark {
		color: rgba(255, 255, 255, 0.78);
		border-color: rgba(255, 255, 255, 0.22);
	}
	.search-btn.on-dark:hover {
		transition-duration: 0s, 0s, 0s, 200ms;
		color: #fff;
		background: rgba(0, 242, 195, 0.15);
		border-color: rgba(0, 242, 195, 0.45);
	}
</style>
