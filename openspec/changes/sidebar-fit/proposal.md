# Change: A sidebar whose width you control and whose tabs never scroll sideways

> **Status:** replaced by `overlay-layout`. The left panel and its width rule are gone: a rail opens the list as a card over the chart.

## Why

The left panel is a fixed 320 px (280 px on narrower screens). Its tab bar has six tabs (Questions, Risks, Spec, Flows,
Commits, Drift), each with a count, and they do not fit in that width. The bar scrolls sideways, so the Commits and Drift
tabs are partly hidden and easy to miss. The right panel already has a draggable width; the left one does not.

## What Changes

- The left panel gets a draggable splitter, like the right panel: pointer and keyboard, remembered, never leaving the graph too small.
- The tab bar never scrolls sideways. When the panel is too narrow for one row, the tabs wrap onto more rows; when it is wide enough, they sit in one row.
- Double-clicking the left splitter widens the panel to exactly fit the tabs in one row.
- With no saved width, the panel starts at the width that fits the tabs (within a cap), instead of a fixed 320 px.
- Both splitters share one rule for how much room the graph keeps, so dragging one can never squeeze the graph to nothing.

## Impact

- Affected specs: `sidebar-fit` (new capability).
- Affected code: `viewer/viewer.js` (splitter, tab bar), `viewer/viewer.css` (grid, tabs), `viewer/viewer.html` (a second splitter element, a script slot), `lib/build.mjs` (inlines one more script), a new `viewer/layout.cjs` for the width rules, tests, README.
- No change to the data model or the CLI.
