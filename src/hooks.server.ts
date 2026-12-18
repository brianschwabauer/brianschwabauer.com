import { createAuth } from '#lib/server/auth.ts';
import { lookupRedirect } from '#lib/server/redirects.ts';
import { fuzzyMatch } from '#lib/server/fuzzyRedirect.ts';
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

export const handle = sequence(
	securityHeadersHandle,
	authHandle,
	sessionHandle,
	redirectHandle,
);
