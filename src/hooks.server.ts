import { createAuth } from '#lib/server/auth.ts';
import { lookupRedirect } from '#lib/server/redirects.ts';
import { fuzzyMatch } from '#lib/server/fuzzyRedirect.ts';
import { pageMarkdown } from '#lib/server/pageMarkdown.ts';
import { SITE_URL } from '#lib/seo.ts';
import { sequence, type Handle } from '@sveltejs/kit/hooks';
import { env } from 'cloudflare:workers';

// IMAGE_PROCESSOR is a service binding to the brianschwabauer-images worker
// (see wrangler.jsonc + wrangler.images.jsonc). The actual ImageProcessorContainer
// DO lives in that separate worker; this worker only reads its bindings from
// `cloudflare:workers` (emulated by adapter-cloudflare in dev).

/**
 * Baseline security headers.
 *
 * Applied to HTML responses only, and defensively. Static-asset and /cdn/
 * responses can come back with immutable headers — mutating those throws, and
 * this same worker has 500'd that way before (see the note in authHandle) — so
 * anything that isn't a document is passed straight through untouched.
 *
 * Deliberately NOT set here: Content-Security-Policy. app.html carries three
 * inline classic scripts (the theme bootstrap, the hash pin, the early-click
 * capture) that run before hydration by design, and the page uses inline
 * styles throughout, so a useful CSP needs per-request nonces threaded through
 * all of it. Worth doing, but it's a change that can silently break the page
 * in production, so it wants its own pass rather than riding along here.
 */
const securityHeadersHandle: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);
	if (!response.headers.get('content-type')?.includes('text/html')) return response;

	try {
		response.headers.set('X-Content-Type-Options', 'nosniff');
		response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
		response.headers.set('X-Frame-Options', 'SAMEORIGIN');
		response.headers.set(
			'Permissions-Policy',
			'camera=(), microphone=(), geolocation=(), payment=()',
		);
		// No `preload` — that's a one-way submission to the browser preload list
		// and can't be quickly undone. includeSubDomains is safe: cdn. is HTTPS.
		response.headers.set(
			'Strict-Transport-Security',
			'max-age=31536000; includeSubDomains',
		);
	} catch {
		// Immutable headers — nothing to do but serve the response as-is.
	}
	return response;
};

const authHandle: Handle = async ({ event, resolve }) => {
	// Skip auth for public asset routes. /cdn/* in particular must not run
	// Auth.js: a session refresh would add Set-Cookie and make image
	// responses uncacheable (and previously 500'd on immutable headers).
	if (
		event.url.pathname.startsWith('/_app') ||
		event.url.pathname.startsWith('/cdn/') ||
		event.url.pathname.startsWith('/favicon') ||
		event.url.pathname.startsWith('/brandmark') ||
		event.url.pathname.startsWith('/logo')
	) {
		return resolve(event);
	}

	try {
		const { handle } = createAuth();
		return handle({ event, resolve });
	} catch (error) {
		console.error('Auth initialization failed:', error);
		event.locals.session = null;
		return resolve(event);
	}
};

/**
 * Only asks Auth.js for the session when the request carries a session token.
 * Its session check sets an `authjs.callback-url` cookie on every visitor who
 * doesn't have one yet, which put a Set-Cookie on every anonymous page view
 * and made responses uncacheable. Under SvelteKit's internal `fetch` (the
 * .md endpoints render their page that way) the request has no Host header,
 * so the cookie came out as `https://null`. The token is `authjs.session-token`,
 * `__Secure-` prefixed over HTTPS, and split into `.0`, `.1`… when large.
 */
const SESSION_COOKIE = /^(__Secure-)?authjs\.session-token(\.\d+)?$/;

const sessionHandle: Handle = async ({ event, resolve }) => {
	if (!event.cookies.getAll().some(({ name }) => SESSION_COOKIE.test(name))) {
		event.locals.session = null;
		return resolve(event);
	}
	try {
		event.locals.session = (await event.locals.auth?.()) ?? null;
	} catch {
		event.locals.session = null;
	}
	return resolve(event);
};

/** Paths that should never participate in smart-redirect logic. */
function isPublicContentPath(pathname: string): boolean {
	if (
		pathname.startsWith('/admin') ||
		pathname.startsWith('/api/') ||
		pathname.startsWith('/cdn/') ||
		pathname.startsWith('/_app/') ||
		pathname.startsWith('/auth/') ||
		pathname.startsWith('/signin') ||
		pathname.startsWith('/favicon') ||
		pathname.startsWith('/brandmark') ||
		pathname.startsWith('/logo')
	) {
		return false;
	}
	// Static asset extensions — let SvelteKit / Cloudflare return its own 404.
	if (
		/\.(?:json|xml|txt|js|css|map|png|jpe?g|webp|avif|gif|svg|ico|webmanifest)$/i.test(
			pathname,
		)
	) {
		return false;
	}
	return true;
}

/** True when the Accept header ranks Markdown at least as high as HTML. */
function wantsMarkdown(accept: string | null) {
	if (!accept) return false;
	let markdown = 0;
	let html = 0;
	for (const part of accept.toLowerCase().split(',')) {
		const [type, ...params] = part.split(';').map((p) => p.trim());
		const q = params.find((p) => p.startsWith('q='));
		const weight = q ? Number(q.slice(2)) || 0 : 1;
		if (type === 'text/markdown') markdown = Math.max(markdown, weight);
		else if (type === 'text/html') html = Math.max(html, weight);
	}
	return markdown > 0 && markdown >= html;
}

/** Where a page's Markdown twin lives: its path + `.md`, `/index.md` for `/`. */
const markdownPath = (pathname: string) =>
	pathname === '/' ? '/index.md' : `${pathname}.md`;

function markdownNotFound(pathname: string) {
	return new Response(
		`# Not found\n\nThere is no page at \`${pathname}\`. Every page on this site has a Markdown version at its path + \`.md\` (\`/index.md\` for the home page). [The sitemap](${SITE_URL}/sitemap.xml) lists them all.\n`,
		{
			status: 404,
			headers: {
				'Content-Type': 'text/markdown; charset=utf-8',
				'Cache-Control': 'public, max-age=60',
			},
		},
	);
}

/**
 * Markdown for AI readers. Every public page has a twin at its path + `.md`,
 * and a page URL requested with `Accept: text/markdown` gets the same thing.
 * The page is rendered as a signed-out visitor sees it (the Markdown is
 * cached publicly) and converted by pageMarkdown.
 *
 * Runs before the smart-redirect hook gets a chance at a `.md` URL: a fuzzy
 * match would hand an agent a different page than the one it asked for. A
 * permanent redirect (a legacy blog URL) is followed to the new page's twin;
 * anything else that isn't the page is a 404.
 */
const markdownHandle: Handle = async ({ event, resolve }) => {
	const { method } = event.request;
	const { pathname, search } = event.url;
	const twin = pathname.endsWith('.md');
	const negotiated =
		!twin &&
		(method === 'GET' || method === 'HEAD') &&
		isPublicContentPath(pathname) &&
		wantsMarkdown(event.request.headers.get('accept'));

	if (!twin && !negotiated) {
		const response = await resolve(event);
		if (
			isPublicContentPath(pathname) &&
			response.headers.get('content-type')?.includes('text/html')
		) {
			try {
				response.headers.append('Vary', 'Accept');
			} catch {
				// Immutable headers — serve as-is.
			}
		}
		return response;
	}
	if (method !== 'GET' && method !== 'HEAD') {
		return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
	}

	const page = twin ? (pathname === '/index.md' ? '/' : pathname.slice(0, -3)) : pathname;
	if (!page || !isPublicContentPath(page)) return markdownNotFound(pathname);

	const response = await event.fetch(page + search, {
		credentials: 'omit',
		headers: { accept: 'text/html' },
	});
	if (response.status === 301 || response.status === 308) {
		const location = response.headers.get('location');
		const to = location ? new URL(location, event.url) : null;
		if (to && to.origin === event.url.origin) {
			return new Response(null, {
				status: response.status,
				headers: {
					location: (twin ? markdownPath(to.pathname) : to.pathname) + to.search,
					'Cache-Control': 'public, max-age=86400',
				},
			});
		}
	}
	if (
		response.status !== 200 ||
		!response.headers.get('content-type')?.includes('text/html')
	) {
		return markdownNotFound(pathname);
	}

	const canonical = SITE_URL + page;
	return new Response(pageMarkdown(await response.text(), canonical + search), {
		headers: {
			'Content-Type': 'text/markdown; charset=utf-8',
			'Cache-Control': 'public, max-age=300',
			// Search engines should index the page, not its twin.
			Link: `<${canonical}>; rel="canonical"`,
			...(negotiated && { Vary: 'Accept' }),
		},
	});
};

/**
 * Smart-redirect handler. After SvelteKit resolves the request, if the
 * response was a 404 for a public content path, try in order:
 *   1. Exact-match redirect from the KV /redirects.json map → 301 (or whatever
 *      status the entry specifies). For legacy WordPress URLs etc.
 *   2. Fuzzy match against the Orama search index → 302 (temporary; the
 *      slug might one day legitimately exist).
 *   3. Fall through, letting +error.svelte render the 404 page with
 *      suggestions.
 */
const redirectHandle: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);
	if (response.status !== 404) return response;

	const pathname = event.url.pathname;
	if (!isPublicContentPath(pathname)) return response;

	// Built-in pattern: legacy WordPress blog posts at /blog/YYYY/MM/slug(/)
	// drop the date prefix. There's also a static/_redirects rule for this,
	// but that one is matched by Cloudflare's static asset layer and doesn't
	// catch the trailing-slash variant on every config, so handle it here as
	// a safety net.
	const legacyDate = /^\/blog\/(\d{4})\/(\d{1,2})\/([^/]+)\/?$/.exec(pathname);
	if (legacyDate) {
		return new Response(null, {
			status: 301,
			headers: {
				location: `/blog/${legacyDate[3]}`,
				'cache-control': 'public, max-age=86400',
			},
		});
	}

	const kv = env.KV;
	if (!kv) return response;

	try {
		const exact = await lookupRedirect(kv, pathname);
		if (exact) {
			const status = exact.status ?? 301;
			return new Response(null, {
				status,
				headers: {
					location: exact.to,
					// Long-cache permanent redirects; never cache temporaries.
					'cache-control':
						status === 301 || status === 308 ? 'public, max-age=86400' : 'no-store',
				},
			});
		}
	} catch (err) {
		console.error('Exact-redirect lookup failed:', err);
	}

	try {
		const { url } = await fuzzyMatch(kv, pathname);
		if (url) {
			return new Response(null, {
				status: 302,
				headers: { location: url, 'cache-control': 'no-store' },
			});
		}
	} catch (err) {
		console.error('Fuzzy redirect failed:', err);
	}

	return response;
};

/**
 * The story pages' stylesheets that nothing on the first screen uses: the
 * chapters below the hero, and components that only show up in those or in the
 * browser. Named after their component, as Vite names the files. One that is
 * missing here still works; it only holds up the first paint.
 */
const LATE_STYLES = [
	'Animation',
	'Button',
	'College',
	'Creed',
	'DetailDialog',
	'Festivals',
	'Freelancer',
	'Gallery',
	'GreenScreen',
	'HeroMascot',
	'Input',
	'ListItem',
	'Now',
	'Spunksters',
];
const LATE_STYLE_LINK = new RegExp(
	`<link href="([^"]*/assets/(?:${LATE_STYLES.join('|')})\\.[^"/]+\\.css)" rel="stylesheet">`,
	'g',
);

/** The two the first screen does use: the site's own and the story page's. */
const FIRST_STYLE_LINK =
	/<link href="([^"]*\/assets\/(?:0|StoryPage)\.[^"/]+\.css)" rel="stylesheet">/g;

/** Stylesheets read for inlining, by path. The names carry a hash, so they never
 *  go stale. Holds text, not promises: a Worker can't wait on another request's. */
const stylesheets = new Map<string, string>();

/** The text of one of our stylesheets, ready to go in a `<style>`. */
async function readStylesheet(url: URL): Promise<string | undefined> {
	const known = stylesheets.get(url.pathname);
	if (known) return known;
	try {
		const res = await env.ASSETS.fetch(url);
		if (!res.ok) return;
		// Paths in the file are relative to the file, not to the page.
		const css = (await res.text()).replace(
			/url\((['"]?)(\.[^'")]+)\1\)/g,
			(_, quote: string, path: string) =>
				`url(${quote}${new URL(path, url).pathname}${quote})`,
		);
		stylesheets.set(url.pathname, css);
		return css;
	} catch {
		// Not deployed with its files at hand: the page links to it instead.
		return;
	}
}

const LATE_STYLE_LOADED =
	"this.media='all';document.querySelector('link[media=print]')||document.getElementById('late-chapters')?.remove()";
const LATE_CHAPTERS =
	'<style id="late-chapters">@media (scripting: enabled){[data-chapter]{visibility:hidden}}</style>';

/**
 * Lets the story pages paint as soon as the HTML is here. As links, their
 * stylesheets came down alongside every script and font on the page, and the
 * first paint waited for all of them.
 *
 * - What the first screen uses goes in the page itself. The link stays,
 *   disabled, which is how SvelteKit tells Vite's loader that a sheet is
 *   already here. If the file can't be read, the link is left as it was.
 * - The rest load without blocking: a stylesheet for another medium doesn't
 *   hold up the page, and is switched on when it arrives. Until the last of
 *   them has, the chapters stay hidden, for whoever scrolls down that fast.
 */
const storyStylesHandle: Handle = ({ event, resolve }) => {
	const { pathname } = event.url;
	if (pathname !== '/' && pathname !== '/extended-cut') return resolve(event);
	return resolve(event, {
		transformPageChunk: async ({ html }) => {
			for (const [link, href] of html.matchAll(FIRST_STYLE_LINK)) {
				const css = await readStylesheet(new URL(href, event.url));
				if (!css) continue;
				html = html.replace(
					link,
					() =>
						`<style>${css}</style><link href="${href}" rel="stylesheet" disabled media="(max-width: 0)">`,
				);
			}
			const late = html.replace(
				LATE_STYLE_LINK,
				(link, href) =>
					`<link href="${href}" rel="stylesheet" media="print" fetchpriority="high" onload="${LATE_STYLE_LOADED}" onerror="${LATE_STYLE_LOADED}"><noscript>${link}</noscript>`,
			);
			return late === html
				? html
				: late.replace('</head>', () => `${LATE_CHAPTERS}</head>`);
		},
	});
};

export const handle = sequence(
	markdownHandle,
	storyStylesHandle,
	securityHeadersHandle,
	authHandle,
	sessionHandle,
	redirectHandle,
);
