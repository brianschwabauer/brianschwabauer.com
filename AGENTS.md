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
