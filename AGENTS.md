# Project conventions

## Hover transitions: instant in, animated out

Follows `delightful-ui` §3. On hover, color-type properties (`color`, `background`, `border-color`, `box-shadow`, `outline`, `fill`, and `opacity` used as a tint) snap in with no transition and ease back out on leave. Movement (`translate`, `scale`, `transform`) keeps its transition in both directions.

- A hover rule that only changes colors: put `transition-duration: 0s;` first in the block. The base rule's `transition` handles the fade out.
- A hover rule that also moves or resizes the element: override `transition` inside the hover rule to list only the movement properties, so the colors snap and the movement still animates.

```css
.card {
	transition:
		translate 200ms ease,
		box-shadow 300ms ease;
}
.card:hover {
	transition: translate 200ms ease; /* box-shadow left out, so it snaps in */
	translate: 0 -4px;
	box-shadow: var(--shadow-lg);
}
```

Most existing `:hover` rules in `src/` use the `transition-duration: 0s` form, including some that move. Leave those alone unless you are already changing the rule.

## Markdown versions of every page

Every public page has a Markdown twin at its path + `.md` (`/index.md` for `/`), also served for `Accept: text/markdown`. `markdownHandle` in `src/hooks.server.ts` renders the page and `src/lib/server/pageMarkdown.ts` converts it, so the twins stay in sync on their own; `/llms.txt` is generated the same way. When you add decorative text to a page (labels drawn as part of a visual, counters, faux UI, touch-only hints), mark it `aria-hidden="true"`, or `data-md="skip"` if a screen reader should still hear it, so it stays out of the Markdown (a live region that is also `inert` is dropped too; other `inert` content stays). Button labels are dropped, except on a card that opens a dialog (`aria-haspopup="dialog"`), whose text comes through. Give content images real alt text; images with an empty alt are left out unless a `<figcaption>` describes them. A list with an `aria-label` (a card's tags) becomes one `Label: a, b` line.
