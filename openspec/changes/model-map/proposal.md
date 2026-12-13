# Change: A model map - structure a person can take in

## Why

A map that a reader cannot take in at a glance has failed, however true it is. Mapo's own map had 142 tiles, one for almost every
function: a call graph, not a map of responsibilities. Nothing in the tool said so, and nothing helped an author (a person or an
assistant) to draw it better, or to say "the code is shaped wrongly here" instead of quietly drawing a tidier slicing.

## What Changes

- **A rule of size, shown on the chart.** A lane holds at most 7 tiles (`LANE_MAX`). Every lane shows how many tiles it has; past 7 its count turns amber, says "crowded" and carries the icon of merging. Nothing is hidden: the signal is to merge tiles or to split the lane.
- **Advice on a tile's shape, with a reason.** A component can carry `restructure` in `feature.json`: `{ action: merge | split | move | keep, with?, to?, why }`. `merge` names the tiles it should be one with, `move` names the lane (group) it belongs in, `keep` says the shape was looked at and is right on purpose. The tile shows a mark (chevrons together, chevrons apart, an arrow), the card says what, with which tiles and why.
- **Advice mapo finds itself, from the edges and the size.** Never from judgment, always with its reason, and always marked as derived: a tile only one tile of its own lane uses and that uses nothing ("merge into that tile"), a module over 400 lines or a tile linked to more than 8 others ("split"). `keep` from the author silences it.
- **A Structure list** next to Questions, Risks and the others: the lanes with their tile counts, and every piece of advice with its reason. "How to read this" counts each mark.
- **Validation keeps the advice honest**: an unknown action, `merge` without `with`, `move` without a real lane, a tile named that does not exist, and a missing `why` (a warning) are reported by `mapo validate`.
- **The authoring skill** (`skill/SKILL.md`) tells an assistant to draw maps this way: one tile for each module (not each function), at most 7 in a lane, one tile for each kind of test, not-yet-built things in the roadmap, every edge across a structure the reader cares about, and never to game the count.
- **Mapo's own map is redrawn as a model map**: about 40 module tiles in lanes that are the layers.

## Impact

- Affected specs: new `model-map`. The `feature.json` schema, the model and the `validate` rules gain `restructure` / `structure`.
- Affected code: `core/structure.cjs` (new, pure, tested), `core/model.cjs`, `core/validate.cjs`, `schema/feature.schema.json`, `types/data.d.ts`, `viewer/badges.cjs` (three marks), `viewer/views/graph.js` (lane counts, the mark on the tile), `viewer/views/detail.js` (chips and "Shape of the map"), `viewer/views/tabs.js` (the Structure list), `skill/SKILL.md`, `README.md`.
- **Golden output changes on purpose**: the model gains `structure` (the lanes and the advice counts) and each component may gain `structure`.
- Maps that have no advice and no crowded lane look as before, apart from the lane counts and one more list.

## Not in this change

- Automatic restructuring: Mapo says, the author decides.
- Thresholds in `config.json` (the three numbers are constants for now, in one file).
- A drift view of the structure over time (the Structure list before and after a refactor is read by a person, and said in the PR).
