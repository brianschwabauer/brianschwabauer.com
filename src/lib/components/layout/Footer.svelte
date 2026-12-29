<script lang="ts">
	let { invertLogo = false } = $props();

	const currentYear = new Date().getFullYear();

	const socialLinks = [
		{
			label: 'GitHub',
			href: 'https://github.com/brianschwabauer',
			icon: 'M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z',
		},
		{
			label: 'LinkedIn',
			href: 'https://linkedin.com/in/brianschwabauer',
			icon: 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z',
		},
		{
			label: 'Twitter',
			href: 'https://twitter.com/brianschwabauer',
			icon: 'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z',
		},
	];
</script>

<footer class="footer">
	<div class="footer-inner">
		<div class="footer-content">
			<div class="footer-brand">
				<a href="/" class="footer-logo">
					<img
						src="/logo.svg"
						alt="Brian Schwabauer"
						class="footer-logo-img"
						class:invert={invertLogo} />
				</a>
				<p class="footer-tagline">
					Delivering delight as a software engineer, creator, entrepreneur.
				</p>
			</div>

			<nav class="footer-nav">
				<a href="/films">Films</a>
				<a href="/games">Games</a>
				<a href="/blog">Blog</a>
				<a href="/extended-cut">Extended Cut</a>
				<a href="/contact">Contact</a>
				<a href="/blog/rss.xml">RSS</a>
			</nav>

			<div class="footer-social">
				{#each socialLinks as link}
					<a
						href={link.href}
						class="social-link"
						target="_blank"
						rel="noopener noreferrer"
						aria-label={link.label}>
						<svg viewBox="0 0 24 24" fill="currentColor">
							<path d={link.icon} />
						</svg>
					</a>
				{/each}
			</div>
		</div>

		<div class="footer-bottom">
			<p>&copy; {currentYear} Brian Schwabauer. All rights reserved.</p>
		</div>
	</div>
</footer>

<style>
	.footer {
		background: var(--color-bg-muted);
		border-top: 1px solid var(--color-border);
		padding: var(--space-9) 0 var(--space-7);
		margin-top: var(--space-10);
	}

	.footer-inner {
		max-width: 1280px;
		margin: 0 auto;
		padding: 0 var(--space-3);
	}

	@media (min-width: 768px) {
		.footer-inner {
			padding: 0 var(--space-7);
		}
	}

	.footer-content {
		display: grid;
		gap: var(--space-7);
		margin-bottom: var(--space-8);
	}

	@media (min-width: 768px) {
		.footer-content {
			grid-template-columns: 2fr 1fr 1fr;
			align-items: start;
		}
	}

	.footer-logo {
		display: inline-block;
	}

	.footer-logo-img {
		height: 36px;
		width: auto;
	}

	.footer-logo-img.invert {
		filter: brightness(0) invert(1);
	}

	.footer-tagline {
		color: var(--color-text-muted);
		margin-top: var(--space-2);
		margin-bottom: 0;
	}

	.footer-nav {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		/* Two columns, read down then across, so six links stay short. */
		@media (min-width: 640px) {
			display: grid;
			grid-template-rows: repeat(3, auto);
			grid-auto-flow: column;
			justify-content: start;
			gap: var(--space-2) var(--space-6);
		}
	}

	.footer-nav a {
		color: var(--color-text-muted);
		text-decoration: none;
		transition: color var(--duration-fast);
	}

	.footer-nav a:hover {
		transition-duration: 0s;
		color: var(--color-action);
	}

	.footer-social {
		display: flex;
		gap: var(--space-3);
	}

	.social-link {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 40px;
		height: 40px;
		background: var(--color-surface);
		border-radius: var(--radius-full);
		color: var(--color-text-muted);
		transition:
			color var(--duration-fast),
			background-color var(--duration-fast),
			transform var(--duration-fast);
	}

	.social-link:hover {
		transition-duration: 0s;
		color: var(--color-action);
		background: var(--color-action-bg);
		transform: translateY(-2px);
	}

	.social-link svg {
		width: 20px;
		height: 20px;
	}

	.footer-bottom {
		padding-top: var(--space-7);
		border-top: 1px solid var(--color-border);
		text-align: center;
	}

	.footer-bottom p {
		color: var(--color-text-muted);
		font-size: var(--text-sm);
		margin: 0;
	}
</style>
