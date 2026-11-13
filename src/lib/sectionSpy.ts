// A single, cached scroll-spy over the home page's `[data-section]` elements.
//
// RootNavDropdown and YearScrubber both need "where is every section and how
// far along is the reader" on every scroll frame — and each used to answer it
// alone, with ~17 getBoundingClientRect() calls apiece plus (in the
// scrubber's case) a per-frame document scrollHeight read that forces layout
// of the entire page across all its content-visibility sections. That is ~40
// forced layout reads per frame for numbers that only actually change on
// resize or when a section's stamped height settles.
//
// This module measures ONCE, caches, and invalidates on the things that can
// really move a section: viewport resize (a frame whose viewport size differs
// from the last measurement), and a ResizeObserver on each section + the body
// (content-visibility height stamping fires it). Scroll itself never
// re-measures — subscribers get cached document-space tops and convert with
// the frame's scroll position.
//
// It rides the site-wide scroll frame (`#lib/scrollFrame.ts`): the re-measure,
// if dirty, happens in the frame's read phase and the subscriber callbacks in
// its write phase, so no subscriber — here or on any other bus — can
// interleave a layout read into another's writes.

import {
	onScrollFrame,
	readScrollFrame,
	requestScrollFrame,
	type ScrollFrame,
} from '#lib/scrollFrame.ts';

export type SectionMetrics = {
	ids: string[];
	/** absolute document Y of each section's top / bottom, in DOM order */
	tops: number[];
	bottoms: number[];
	scrollHeight: number;
};

type SpyCallback = (m: SectionMetrics, frame: ScrollFrame) => void;

const subs = new Set<SpyCallback>();
let metrics: SectionMetrics = { ids: [], tops: [], bottoms: [], scrollHeight: 0 };
let sections: HTMLElement[] = [];
let dirty = true;
/** viewport size at the last measurement; a frame that differs re-measures */
let measured_vw = -1;
let measured_vh = -1;
let ro: ResizeObserver | undefined;
let stopFrame: (() => void) | null = null;

function measure(frame: ScrollFrame) {
	dirty = false;
	measured_vw = frame.vw;
	measured_vh = frame.vh;
	const y = frame.scroll_y;
	const ids: string[] = [];
	const tops: number[] = [];
	const bottoms: number[] = [];
	for (const el of sections) {
		const r = el.getBoundingClientRect();
		ids.push(el.id);
		tops.push(r.top + y);
		bottoms.push(r.bottom + y);
	}
	metrics = { ids, tops, bottoms, scrollHeight: document.documentElement.scrollHeight };
}

function read(frame: ScrollFrame) {
	if (frame.vw !== measured_vw || frame.vh !== measured_vh) dirty = true;
	if (dirty) measure(frame);
}

function write(frame: ScrollFrame) {
	for (const cb of subs) {
		try {
			cb(metrics, frame);
		} catch (err) {
			console.error('section-spy subscriber failed:', err);
		}
	}
}

function invalidate() {
	dirty = true;
	requestScrollFrame();
}

function setup() {
	sections = Array.from(document.querySelectorAll<HTMLElement>('[data-section]')).filter(
		(el) => el.id,
	);
	stopFrame = onScrollFrame({ read, write });
	ro = new ResizeObserver(invalidate);
	ro.observe(document.body);
	for (const el of sections) ro.observe(el);
}

function teardown() {
	stopFrame?.();
	stopFrame = null;
	ro?.disconnect();
	ro = undefined;
	sections = [];
	dirty = true;
}

/**
 * Subscribe to per-scroll-frame section metrics. The callback also runs once
 * immediately (with fresh measurements), so state is correct before the
 * first scroll. Returns an unsubscribe. Client-only — call from onMount.
 */
export function sectionSpy(cb: SpyCallback): () => void {
	if (subs.size === 0) setup();
	subs.add(cb);
	const frame = readScrollFrame();
	if (dirty || frame.vw !== measured_vw || frame.vh !== measured_vh) measure(frame);
	cb(metrics, frame);
	return () => {
		subs.delete(cb);
		if (subs.size === 0) teardown();
	};
}
