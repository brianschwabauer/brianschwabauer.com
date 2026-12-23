/**
 * "Tell me when this element is near the viewport", for the whole page.
 *
 * The browser works through every IntersectionObserver target on every frame,
 * scrolling or not, however far away the target is. The story has hundreds:
 * every reveal, image, clip and scroll effect. Two things keep that small:
 *
 * - One observer per root margin, shared by every element that asks for it.
 * - An element is only observed while the `[data-section]` it lives in is
 *   within SECTION_MARGIN of the viewport. Until then a single target, the
 *   section, stands in for all of them.
 *
 * `callback` runs with whether the element is inside the margin: once shortly
 * after subscribing, then on every change. A far section reports `false` for
 * everything in it. It never runs during the subscribe call itself.
 *
 * SECTION_MARGIN has to stay wider than any `root_margin` passed in, or
 * elements would be admitted late. An element outside a section is simply
 * observed all the time.
 */
type Callback = (near: boolean) => void;

const SECTION_MARGIN = '200% 0px';

const pools = new Map<
	string,
	{ io: IntersectionObserver; callbacks: Map<Element, Set<Callback>> }
>();

function observe(el: Element, root_margin: string, callback: Callback) {
	let pool = pools.get(root_margin);
	if (!pool) {
		const callbacks = new Map<Element, Set<Callback>>();
		const io = new IntersectionObserver(
			(entries) => {
				for (const entry of entries)
					for (const run of callbacks.get(entry.target) ?? []) run(entry.isIntersecting);
			},
			{ rootMargin: root_margin },
		);
		pool = { io, callbacks };
		pools.set(root_margin, pool);
	}
	const { io, callbacks } = pool;
	const waiting = callbacks.get(el);
	if (waiting) {
		waiting.add(callback);
		// Observing it afresh is what gets a late subscriber its first entry.
		io.unobserve(el);
	} else callbacks.set(el, new Set([callback]));
	io.observe(el);

	return () => {
		const set = callbacks.get(el);
		if (!set?.delete(callback) || set.size) return;
		callbacks.delete(el);
		io.unobserve(el);
		if (callbacks.size) return;
		io.disconnect();
		if (pools.get(root_margin) === pool) pools.delete(root_margin);
	};
}

type Watch = {
	/** start observing the element itself */
	start: () => () => void;
	/** set while the element itself is observed */
	stop: (() => void) | null;
	/** pass on a change; repeats are dropped */
	report: Callback;
};
type Section = { near: boolean; watches: Set<Watch>; stop: () => void };

const sections = new Map<Element, Section>();

function sectionChanged(section: Section, near: boolean) {
	section.near = near;
	for (const watch of section.watches) {
		if (near) {
			watch.stop ??= watch.start();
			continue;
		}
		watch.stop?.();
		watch.stop = null;
		watch.report(false);
	}
}

export function observeShared(el: Element, root_margin: string, callback: Callback) {
	const box = el.closest('[data-section]');
	if (!box) return observe(el, root_margin, callback);

	let last: boolean | undefined;
	const watch: Watch = {
		start: () => observe(el, root_margin, watch.report),
		stop: null,
		report: (near) => {
			if (near === last) return;
			last = near;
			callback(near);
		},
	};

	let section = sections.get(box);
	if (section?.near) {
		watch.stop = watch.start();
	} else {
		// Observed afresh, so the section's next report reaches this watch too.
		section?.stop();
		section ??= { near: false, watches: new Set(), stop: () => {} };
		const current = section;
		current.stop = observe(box, SECTION_MARGIN, (near) => sectionChanged(current, near));
		sections.set(box, current);
	}
	const { watches } = section;
	watches.add(watch);

	return () => {
		watch.stop?.();
		watch.stop = null;
		if (!watches.delete(watch) || watches.size) return;
		sections.get(box)?.stop();
		sections.delete(box);
	};
}
