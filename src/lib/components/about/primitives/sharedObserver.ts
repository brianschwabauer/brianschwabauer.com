/**
 * One IntersectionObserver per root margin, shared by every element that asks
 * for it.
 *
 * The browser works through every observer on every frame, and an observer per
 * element adds up: this page had well over a hundred, one for each reveal and
 * each image, and computing them cost more per scroll frame than painting did.
 *
 * `callback` runs with the element's entry whenever its intersection changes,
 * and once shortly after subscribing. Returns an unsubscribe.
 */
type Callback = (entry: IntersectionObserverEntry) => void;

const pools = new Map<
	string,
	{ io: IntersectionObserver; callbacks: Map<Element, Set<Callback>> }
>();

export function observeShared(el: Element, root_margin: string, callback: Callback) {
	let pool = pools.get(root_margin);
	if (!pool) {
		const callbacks = new Map<Element, Set<Callback>>();
		const io = new IntersectionObserver(
			(entries) => {
				for (const entry of entries)
					for (const run of callbacks.get(entry.target) ?? []) run(entry);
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
