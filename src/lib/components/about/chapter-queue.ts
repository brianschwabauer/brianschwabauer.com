/**
 * Decides when each server-rendered chapter of the story page hydrates.
 *
 * Every chapter below the fold is its own hydration root (`ChapterIsland`), so
 * they can be brought to life one at a time. Hydrating all of them at once is
 * a single task of a second or two on a phone, and it lands exactly when the
 * reader starts to scroll. The queue spreads that out:
 *
 * - a chapter within a screen of the viewport hydrates right away;
 * - the rest take turns in page order, one per idle callback, with the next
 *   few chunks already downloading;
 * - an `urgent` page (a `#section` or `?media=` link) skips the idle waits, so
 *   what was linked to works as soon as possible. Still one chapter per task.
 */
export type Chapter = {
	/** the wrapper element around the chapter's server-rendered markup */
	el: Element;
	/** fetch the chapter's code (memoized by the caller) */
	load: () => Promise<unknown>;
	hydrate: () => void;
};

type Entry = Chapter & {
	state: 'waiting' | 'loading' | 'done';
	/** what the observer watches, until the chapter has hydrated */
	box?: Element;
};

/** how many chunks are fetched ahead of the chapter being hydrated */
const LOOKAHEAD = 3;
const IDLE_TIMEOUT_MS = 500;

export function createChapterQueue(urgent: boolean) {
	const entries: Entry[] = [];
	const watched = new Map<Element, Entry>();
	let io: IntersectionObserver | undefined;
	let stopped = false;
	let resolveSettled = () => {};
	/** resolves once every chapter has hydrated */
	const settled = new Promise<void>((resolve) => (resolveSettled = resolve));

	const turn = () =>
		new Promise<void>((resolve) => {
			if (urgent) setTimeout(resolve, 0);
			else if (typeof requestIdleCallback === 'function')
				requestIdleCallback(() => resolve(), { timeout: IDLE_TIMEOUT_MS });
			else setTimeout(resolve, 50);
		});

	async function bringUp(entry: Entry) {
		if (entry.state !== 'waiting') return;
		entry.state = 'loading';
		// A failed chunk still hydrates: the chapter's own boundary then shows its
		// "didn't load" message with a retry button.
		await entry.load().catch(() => {});
		if (stopped) return;
		entry.state = 'done';
		if (entry.box) io?.unobserve(entry.box);
		try {
			entry.hydrate();
		} catch (err) {
			// one broken chapter must not stop the ones after it
			console.error('chapter hydration failed:', err);
		}
		if (entries.every((e) => e.state === 'done')) resolveSettled();
	}

	async function pump() {
		for (let i = 0; i < entries.length; i++) {
			if (stopped) return;
			for (const next of entries.slice(i, i + LOOKAHEAD)) next.load().catch(() => {});
			if (entries[i].state !== 'waiting') continue;
			await entries[i].load().catch(() => {});
			await turn();
			await bringUp(entries[i]);
		}
	}

	return {
		settled,
		add(chapter: Chapter) {
			entries.push({ ...chapter, state: 'waiting' });
		},
		start() {
			if (!entries.length) return resolveSettled();
			if (typeof IntersectionObserver !== 'undefined') {
				io = new IntersectionObserver(
					(changes) => {
						for (const change of changes) {
							const entry = watched.get(change.target);
							if (!entry || !change.isIntersecting) continue;
							io?.unobserve(change.target);
							bringUp(entry);
						}
					},
					{ rootMargin: '100% 0px' },
				);
				for (const entry of entries) {
					// The wrapper itself is `display: contents` and has no box.
					const box =
						entry.el.querySelector('[data-section]') ?? entry.el.firstElementChild;
					if (!box) continue;
					entry.box = box;
					watched.set(box, entry);
					io.observe(box);
				}
			}
			pump();
		},
		stop() {
			stopped = true;
			io?.disconnect();
			watched.clear();
		},
	};
}

export type ChapterQueue = ReturnType<typeof createChapterQueue>;
