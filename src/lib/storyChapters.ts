// The story's chapters (`/` and `/extended-cut`), in page order: every
// `[data-section]` the section spy sees. Plain data, so the server can import
// it too: StoryPage builds the year scrubber from it, /api/reach takes only
// these ids, and /admin/readers lists them in this order.
//
// Each section component still passes its own `label` to SectionShell (that
// is what the nav dropdown reads); keep the two in step.

export type StoryChapter = {
	id: string;
	/** The name the nav dropdown and the scrubber show. */
	label: string;
	/**
	 * The scrubber's year for this stop. `'current'` is this year, worked out
	 * when the page renders. `null` keeps the chapter off the scrubber.
	 */
	year: string | null;
	/** Only in the Extended Cut. */
	extended_only?: boolean;
};

export const STORY_CHAPTERS: StoryChapter[] = [
	{ id: 'hero', label: 'Delivering Delight', year: 'Start' },
	{ id: 'rewind', label: 'Rewind', year: null },
	{ id: 'humble-beginnings', label: 'Humble Beginnings', year: '2006' },
	{ id: 'green-screen', label: 'Green Screen', year: '2007' },
	{ id: 'feature-length', label: 'Feature Length', year: '2008' },
	{ id: 'first-websites', label: 'First Websites', year: '2009' },
	{ id: 'music-videos', label: 'Music Videos', year: '2009', extended_only: true },
	{ id: 'animation', label: 'Animation & VFX', year: '2010' },
	{ id: 'festivals-ksms', label: 'Festivals & KSMS', year: '2011' },
	{ id: 'college', label: 'College', year: '2012' },
	{ id: 'spunksters', label: 'The Spunksters', year: '2013' },
	{ id: 'senior-thesis', label: 'Senior Thesis', year: '2015' },
	{ id: 'freelancer', label: 'Freelancer', year: '2016' },
	{ id: 'entrepreneurship', label: 'Entrepreneurship', year: '2017' },
	{ id: 'showandtour', label: 'Show&Tour', year: '2019' },
	{ id: 'now', label: 'Now', year: 'current' },
	{ id: 'creed', label: 'The Creed', year: 'Always' },
	{ id: 'credits', label: 'Credits', year: 'Fin' },
];

/** The chapters one cut of the story shows, in order. */
export function storyChapters(extended: boolean) {
	return STORY_CHAPTERS.filter((chapter) => extended || !chapter.extended_only);
}
