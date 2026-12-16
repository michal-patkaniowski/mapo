# Change: The chart is vertical unless a map says otherwise

## Why

The vertical layout (`vertical-layout`) turned out to be the better default: about 1.2 : 1 instead of 4 : 1, names stay readable on a
screen and in a picture, and the chart reads top to bottom like the page around it. It was added as an option with `horizontal` as the default
so that no existing map changed; now that it has been used on real maps, the default follows the better layout.

## What Changes

- **`layout.direction` defaults to `vertical`** (was `horizontal`): a map with no `layout.direction` in `config.json` or `feature.json` opens with its lanes as rows. A map or a folder that wants columns says `"direction": "horizontal"`.
- The reader's choice in Settings still wins over the map's; "The map's own" in that row now reads `vertical` for a map that says nothing. A value that is not understood falls back to the default, now `vertical`.
- `mapo image` follows the map's `layout.direction`, so its pictures are vertical too unless the map says otherwise.

## Impact

- Affected specs: `vertical-layout` (the default; the scenario "Horizontal is as before" is replaced).
- Affected code: `core/lane-order.cjs` (`DEFAULT_LAYOUT`), `viewer/views/graph.js` (the fallback), `schema/feature.schema.json`, the golden model, tests, README, ROADMAP, the skill, Mapo's own map.
- **A change of look for every map that does not set a direction.** The saved view of the reader is kept per direction already (`mapo-view:<id>` for columns, `:vertical` for rows), so a reader's old zoom and place is simply not used for the new default. A reader who chose a direction in Settings keeps it.
- `buildScene` and `edgePath` keep `horizontal` as their own default argument: they are the geometry, not the choice; every caller passes the direction it draws.

## Not in this change

An automatic choice by the shape of the window; any change to the geometry of either direction.
