# Change: Boxes in a lane are ordered by who uses whom

## Why

Inside a lane the boxes stand in the order the map was written in, which says nothing about how the code is built. A reader cannot
see that one function is the master that calls three others, or that a class is a leaf used by everything. The information is already
in the map (the `calls` edges), but it is only visible by following the lines.

## What Changes

- In every lane the boxes are ordered by call structure: what calls and depends on the most is on top, what it uses is below. A box with no such edge stays in the written order, after the connected ones.
- Which edge types say "A is above B" is data, not code: an edge type of the vocabulary may carry `orders: "down"` (`from` above `to`: `calls`, `dispatches_to`, `imports`, `depends_on`, `inherits`) or `orders: "up"` (`returns_to`). Custom edge types opt in the same way.
- A setting turns it off: `layout.orderByFlow` (a boolean, **true** by default) in `config.json` for all maps of a folder, or in a `feature.json` for one map, which wins. Not in the page's Settings.
- `mapo validate` warns about a `layout` it does not understand (an error under `--strict`); `mapo build` falls back to the default and says so.
- The model carries the resolved `layout`, so the page and the tests see the same value.
- The vocabulary's `dependency` dimension is labelled "Passive dependency" and `data_flow` "Passive data flow". Control flow implies both: a caller needs its callee, and passes it arguments and gets a result. So what these dimensions add is what is needed without being run (a type, a config, a base class) and the data that moves outside a call (state read or written, a message passed). The ids stay, so no map or vocabulary file changes.

## Impact

- Affected specs: `lane-order` (new capability).
- Affected code: `core/lane-order.cjs` (new, pure, shared by Node and the page), `core/model.cjs` (the model has `layout`), `lib/render/pipeline.mjs` (resolve, validate), `viewer/views/graph.js` (orders the components before the scene is built), `viewer/manifest.json`, `schema/feature.schema.json`, `schema/vocabulary.default.json`, `types/`, tests (`test/core`, `test/render`, `e2e`), README, ROADMAP, the project's own map.
- **Default behaviour changes**: maps drawn before show their lanes in a new order. `"layout": { "orderByFlow": false }` restores the old one.
- No change to the CLI's commands, to `derived.json`, or to `viewer/scene.cjs` (the scene still places boxes in the order it is given).
