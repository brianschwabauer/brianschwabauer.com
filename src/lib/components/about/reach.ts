// How far readers get through the story: a cookieless count of the page loads
// that reached each chapter, posted to /api/reach. Nothing identifies the
// reader; each event is just `{ page, chapter }`.
//
// `_view` goes once per page load. A chapter goes once it has been the active
// section for DWELL_MS without the reader moving on, at most once per load.
// "Active" is the same probe the nav dropdown uses (the last section whose top
// is above 35% of the viewport), read from the shared section spy, so this
// adds no scroll listener and no layout reads of its own.

import { sectionSpy } from '#lib/sectionSpy.ts';

const DWELL_MS = 1500;

function send(page: string, chapter: string) {
	const json = JSON.stringify({ page, chapter });
	try {
		if (
			navigator.sendBeacon?.('/api/reach', new Blob([json], { type: 'application/json' }))
		)
			return;
	} catch {
		// Fall through to fetch.
	}
	fetch('/api/reach', {
		method: 'POST',
		body: json,
		headers: { 'content-type': 'application/json' },
		keepalive: true,
	}).catch(() => {});
}

/** Start counting this page load. Returns the stop. Client-only: call from onMount. */
export function startReach(): () => void {
	if (navigator.webdriver) return () => {};
	const page = location.pathname;
	const reported = new Set<string>();
	let active = '';
	let timer: ReturnType<typeof setTimeout> | undefined;

	send(page, '_view');

	const unsubscribe = sectionSpy((m, frame) => {
		if (m.ids.length === 0) return;
		const probe = frame.scroll_y + frame.vh * 0.35;
		let current = m.ids[0];
		for (let i = 0; i < m.ids.length; i++) {
			if (m.tops[i] <= probe) current = m.ids[i];
		}
		if (current === active) return;
		active = current;
		clearTimeout(timer);
		if (reported.has(current)) return;
		timer = setTimeout(() => {
			if (active !== current || reported.has(current)) return;
			reported.add(current);
			send(page, current);
		}, DWELL_MS);
	});

	return () => {
		clearTimeout(timer);
		unsubscribe();
	};
}
