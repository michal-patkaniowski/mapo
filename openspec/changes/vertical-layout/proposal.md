# Change: A vertical layout - the lanes as rows

## Why

The chart is always drawn with the lanes side by side. A map of 9 lanes is about 2,600 px wide and 600 px high (4 : 1), so when the
picture of `export-image` is put in a document, a pull request or a slide it is scaled to the width of the page and its text becomes
unreadable (13.5 px names at about 0.4). The same chart with the lanes one under the other is about 1,570 x 1,350 px (1.2 : 1): it keeps
its text, and it reads top to bottom like the document around it. The same holds on the screen: a portrait monitor, a narrow window or a
docked pane has more height than width.

## What Changes

- **A second direction of the chart.** `horizontal` (the default, as today): a lane is a column, the lanes stand left to right, the boxes of a lane top to bottom. `vertical`: a lane is a row, the rows stand top to bottom, the boxes of a row left to right. Connections leave the bottom of a box and enter the top of the one below, instead of leaving the right and entering the left.
- **The map chooses the default**: `layout.direction` (`"horizontal"` or `"vertical"`) in `config.json` for all maps of a folder, or in a `feature.json` for one map, which wins (the same place and rules as `layout.orderByFlow`). `mapo validate` warns about another value (an error under `--strict`); `mapo build` falls back to `horizontal` and says so. The model carries the resolved value.
- **The reader can override it on the screen**: a "Chart direction" row in Settings (the map's own, Horizontal, Vertical), remembered in the browser. The chart is drawn again in place; the selection, the filters and the open flow stay.
- **The picture follows the screen.** Export clones the chart that is drawn, so a PNG or SVG is vertical when the screen is. `mapo image` has no reader's choice, so it follows the map's `layout.direction`.
- A lane is stretched to the full width of the chart in `vertical`, as it is stretched to the full height in `horizontal`; the boxes of a row are each as wide as their own name needs. A lane does not wrap: the 7 tiles a lane may hold (`LANE_MAX`) fit in one row.

## Impact

- Affected specs: `vertical-layout` (new capability); `lane-order` is read with it (the order of a lane is the same, left to right in a row).
- Affected code: `viewer/scene.cjs` (a direction for `buildScene` and `edgePath`), `viewer/views/graph.js` (lanes drawn and the chart redrawn per direction), `viewer/views/settings.js` / `viewer/boot.js` (the row), `viewer/views/detail.js` (the help says "to the left of" in a row), `viewer/modern.js` (lights after a redraw), `core/lane-order.cjs`, `schema/feature.schema.json`, `types/`, tests, README, ROADMAP, `docs`, Mapo's own map.
- **No default changes**: a map with no `layout.direction` is drawn as before, to the pixel.
- No change to `derived.json`, the CLI's commands, the themes or the looks (a look sets measures, not places).

## Not in this change

A per-picture direction (an `exports` entry that is vertical while the screen is horizontal; today set the map's `layout.direction`); wrapping a lane into more than one row; a different box size in `vertical`; an automatic choice by the shape of the window.
