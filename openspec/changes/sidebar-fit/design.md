## Context

The page is a CSS grid: sidebar, graph, a 7 px splitter, detail panel. The right splitter (`initSplitter` in `viewer/viewer.js`)
sets `--detail-w`, stores it in `localStorage`, clamps it, and reacts to the keyboard. Its upper limit is computed from the
sidebar's current width and a hard-coded minimum graph width of 220 px. The sidebar column is a literal `320px` in CSS
(`280px` in the narrow layout), and `#tabs` is a flex row with `overflow-x: auto`.

## Goals / Non-Goals

- Goals: no sideways scrolling in the tab bar at any width; a draggable left panel; one place that decides how wide each panel may be.
- Non-Goals: collapsing the sidebar to nothing; reordering or hiding tabs; changing the phone layout (one column), which already works.

## Decisions

### Wrap the tabs instead of scrolling them
`#tabs` becomes `flex-wrap: wrap`. In a narrow panel the tabs take two rows; in a wide one, a single row. Nothing is hidden and
nothing needs a gesture to reveal.
Rejected: icons only (needs learning, poor for screen readers), an overflow "more" menu (hides tabs behind a click, and the
count badges are part of why a tab is worth opening), and shrinking the font (already 12 px).

### One width rule for both panels, as pure functions
The limits depend on both panels at once (side + detail + two handles + the smallest usable graph must fit the window), so
they move into `viewer/layout.cjs` as plain functions with unit tests, and both splitters call them. The browser code only
measures and applies.
Rejected: duplicating the right splitter's clamp for the left one. That is how the two would drift apart.

### Double-click on the left splitter fits the tabs
The right splitter's double-click resets to a default width. For the left panel the useful reset is "wide enough for the tabs in
one row", measured from the real tab buttons, so it follows font and count changes. It is capped so it cannot take the whole window.

### First load uses the fitted width
With no saved width the panel starts at the fitted width (capped at 420 px and at 35% of the window) rather than a fixed
number, so a first-time reader sees every tab without touching anything.

## Risks / Trade-offs

- **Measuring depends on fonts.** If the tab font loads late the fit can be a few pixels off. Mitigation: measure after the tabs are rendered, and let the wrap rule absorb the difference.
- **Wrapped tabs change the panel's height layout.** The list below them moves down by one row. Acceptable; the alternative was hiding tabs.
- **A wide sidebar steals graph space on small laptops.** Mitigation: the 35% cap and the shared minimum graph width.

## Open Questions

- Should the sidebar be collapsible to a thin strip for people who only want the graph?
- Should the saved widths be remembered per feature map, or one setting for all maps in the browser?
- Does the narrow overlay layout (windows under 1100 px) need its own default width?
