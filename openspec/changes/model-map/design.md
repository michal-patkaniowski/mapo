## Context

The viewer draws what `feature.json` says. How many tiles there are, and what a tile is, was left to whoever wrote the map. Written by an
assistant from the code, that gives one tile per function. The reader then counts instead of seeing.

## Decisions

### The rules are pure and live in core
`core/structure.cjs` has no DOM and no files, so it is unit tested (`test/core/structure.test.mjs`) and runs in node and, as `window.MapoStructure`, in the page. `buildModel` calls it and puts the answer on each component (`structure`) and on the model (`structure`); the viewer only draws it.

### Two sources, never mixed up
Each piece of advice says where it came from:

| `source` | From | Examples |
|---|---|---|
| `authored` | `restructure` on a component | an assistant or a person judged that a tile does four jobs |
| `derived` | the edges, the size | a helper only one tile of its lane uses; a 600-line module; a tile linked to 9 others |

The reader is told which, in the card: "said by the author of the map" or "found by mapo from the edges". A derived piece of advice is a
fact about the data stated with a reason, not an opinion; an authored one is an opinion with a reason a reviewer can disagree with.

### `keep` is a decision, not a silence
`keep` says the shape was looked at and is right, with the reason. It replaces the derived advice for that tile (a seam on purpose is not a
defect), and it is the only way to silence it, so the silence is written down.

### The numbers
`LANE_MAX = 7` (a reader stops seeing a lane and starts counting it), `FILE_MAX = 400` lines, `LINKS_MAX = 8` linked tiles. They are
constants in one file, and exported, so a test and the page's text use the same ones. They are not settings yet: a number that every map can
change is a number no map can be compared by.

### What derived advice is made for
Only kinds that have callers and can be folded into them: `function`, `class`, `module`. A test, a document, a table, a config or a plan is not
"folded into its caller". "Merge into its caller" needs: exactly one `calls` edge in, nothing out, no other link, and the caller in the same lane. A tile used from another lane is a layer, not a helper.

### The count is not the goal
The skill says it plainly: merging ten functions into one tile does not make the code simpler. The tile's `role` must still say what it does,
and a tile that does several jobs gets `split`, not a cleverer name. The measure of a refactor is that the map got simpler for a reader:
fewer tiles in the crowded lane, fewer edges across lanes, no mark left that the author agrees with.

## Risks

- A threshold taken for a rule: 7 is a guide to attention, not a law. The lane says "crowded", never "wrong", and `keep` exists.
- An assistant that games the count by merging. Mitigation: the skill's rule, and the reason on every piece of advice is read by a person.
- The derived rules mark real structure as a helper (a small shared part used once today). Mitigation: it says "merge into" with the one tile that uses it, and `keep` with a reason removes it.
