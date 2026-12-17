import { getContext, setContext } from 'svelte';

// The story is told twice from the same sections. The home page (`/`) runs the
// short cut: only the moments a stranger needs to reach the Creed. The Extended
// Cut (`/extended-cut`) runs every scene, with nothing folded away. Sections
// read this flag to decide which footage to show.
const KEY = Symbol('extended-cut');

export function setExtendedCut(extended: boolean) {
	setContext(KEY, extended);
}

export function isExtendedCut(): boolean {
	return getContext<boolean | undefined>(KEY) ?? false;
}
