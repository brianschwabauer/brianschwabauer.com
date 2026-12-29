// Checks the routes of a deployed copy of the site and exits 1 with a list of
// failures. Usage: node scripts/check-routes.mjs [base_url]
//
// Every sitemap page must render as HTML without a redirect, and its Markdown
// twin must answer too. A few fixed endpoints and redirects are checked, and
// two paths must 404 without redirecting: they guard the fuzzy 404 fallback,
// which used to send one-word paths to unrelated pages.

import { randomBytes } from 'node:crypto';

const BASE_URL = (process.argv[2] || 'https://brianschwabauer.com').replace(/\/+$/, '');
const BASE_HOST = new URL(BASE_URL).host;
const MAX_IN_FLIGHT = 6;
const TIMEOUT_MS = 20_000;
const HEADERS = { 'user-agent': 'route-check/1.0' };
const FIXED_ENDPOINTS = [
	'/llms.txt',
	'/blog/rss.xml',
	'/index.json',
	'/robots.txt',
	'/sitemap.xml',
];
const REDIRECTS = [
	['/feed', '/blog/rss.xml'],
	['/rss.xml', '/blog/rss.xml'],
];
const REDIRECT_STATUSES = [301, 302, 307, 308];
const MUST_404 = ['/work', `/zz-${randomBytes(4).toString('hex')}`];

/** One fetch, retried once on a network error or a 5xx. */
async function request(path) {
	let last_error;
	for (let attempt = 0; attempt < 2; attempt++) {
		try {
			const response = await fetch(BASE_URL + path, {
				headers: HEADERS,
				redirect: 'manual',
				signal: AbortSignal.timeout(TIMEOUT_MS),
			});
			if (response.status >= 500 && attempt === 0) {
				await response.body?.cancel();
				continue;
			}
			return response;
		} catch (error) {
			last_error = error;
		}
	}
	throw last_error;
}

function describe(response) {
	const location = response.headers.get('location');
	if (location) return `${response.status} to ${location}`;
	return `${response.status} ${response.headers.get('content-type') || '(no content-type)'}`;
}

/** Each check resolves to null when it passes, or the text after the path when it fails. */
function expectPage(content_type) {
	return (response) => {
		const type = response.headers.get('content-type') || '';
		if (response.status === 200 && type.startsWith(content_type)) return null;
		return `200 ${content_type} → ${describe(response)}`;
	};
}

function expectOk(response) {
	return response.status === 200 ? null : `200 → ${describe(response)}`;
}

function expectRedirect(target) {
	return (response) => {
		const location = response.headers.get('location');
		if (REDIRECT_STATUSES.includes(response.status) && location) {
			const resolved = new URL(location, BASE_URL + '/');
			if (resolved.host === BASE_HOST && resolved.pathname === target) return null;
		}
		return `redirect to ${target} → ${describe(response)}`;
	};
}

function expectNotFound(response) {
	return response.status === 404 ? null : `404 → ${describe(response)}`;
}

function markdownTwin(path) {
	return path === '/' ? '/index.md' : `${path}.md`;
}

/** fetch() wraps network failures in a TypeError whose cause names them (ECONNREFUSED, ...). */
function networkReason(error) {
	return error instanceof Error ? error.cause?.code || error.name : String(error);
}

async function sitemapPaths() {
	let response;
	try {
		response = await request('/sitemap.xml');
	} catch (error) {
		throw new Error(`/sitemap.xml  200 → ${networkReason(error)}`);
	}
	if (response.status !== 200)
		throw new Error(`/sitemap.xml  200 → ${describe(response)}`);
	const xml = await response.text();
	const locs = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((match) =>
		match[1].replaceAll('&amp;', '&'),
	);
	if (locs.length === 0) throw new Error('/sitemap.xml  at least one <loc> → none');
	return [...new Set(locs.map((loc) => new URL(loc).pathname))];
}

async function main() {
	let pages;
	try {
		pages = await sitemapPaths();
	} catch (error) {
		console.log(error instanceof Error ? error.message : String(error));
		console.log('checked 1, failed 1');
		process.exit(1);
	}

	const checks = [
		...pages.map((path) => [path, expectPage('text/html')]),
		...pages.map((path) => [markdownTwin(path), expectPage('text/markdown')]),
		...FIXED_ENDPOINTS.map((path) => [path, expectOk]),
		...REDIRECTS.map(([path, target]) => [path, expectRedirect(target)]),
		...MUST_404.map((path) => [path, expectNotFound]),
	];

	const failures = new Array(checks.length).fill(null);
	let next = 0;
	async function worker() {
		while (next < checks.length) {
			const index = next++;
			const [path, check] = checks[index];
			try {
				const response = await request(path);
				failures[index] = check(response);
				await response.body?.cancel();
			} catch (error) {
				failures[index] = `a response → ${networkReason(error)}`;
			}
			if (failures[index]) failures[index] = `${path}  ${failures[index]}`;
		}
	}
	await Promise.all(Array.from({ length: MAX_IN_FLIGHT }, worker));

	const failed = failures.filter(Boolean);
	for (const line of failed) console.log(line);
	console.log(`checked ${checks.length}, failed ${failed.length}`);
	process.exit(failed.length ? 1 : 0);
}

main();
