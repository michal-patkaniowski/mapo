## Context

A lane is a swimlane of components (`groups` in feature.json). `buildScene` (viewer/scene.cjs) puts each component into its lane in the
order it is given and stacks the boxes; the order is the order of `components` in feature.json. Edges are authored, not extracted, and
sorted into dimensions by the vocabulary: `control_flow` (calls, dispatches_to, returns_to), `dependency` (imports, depends_on,
inherits), and others.

The wish: a master function that calls three subordinates should stand out as higher in the call structure.

## Goals / Non-Goals

- Goals: show call structure inside a lane without a new visual vocabulary; one rule that Node and the page share; a switch in JSON.
- Non-Goals: a switch in the page's Settings; sorting the lanes themselves (their order is the author's story); extracting calls from code; changing the box.

## Decisions

### Control flow, dependency and data flow
Control flow implies a dependency: if A calls B, A needs B, and a change to B can break A. It also implies a data flow: A passes
arguments and gets a result. The reverse does not hold: A can import a type, read a config or extend a base class without anything
running at B, and can read or write state that B owns without calling it. So the dimensions stay apart (they answer "what runs, in
what order", "what breaks if I change this" and "where does the data go"), but for ordering the dependency ones and control flow point
the same way: the one that needs is above the one needed. The `dependency` dimension is relabelled **Passive dependency** and
`data_flow` **Passive data flow**, because what each shows beyond control flow is exactly the needing, or the moving of data, that is
not running. Only the labels change; the ids stay, so maps and vocabulary files keep working. Data flow edges (`reads`, `writes`,
`passes_to`) do not order boxes: their direction says where the data goes, not who is above.
Rejected: merging the dimensions (loses "what runs" as a filter and its colour), and renaming the ids (breaks every vocabulary
file that extends them).

### Order, not size
The box stays one size. Rejected: a larger box for a function that calls more.
- The three dots at the bottom of a box already mean how much the feature wrote there; a bigger box would read as a bigger change.
- The box's size (`W`, `H`) is a constant that the lane width, the edge anchors, the 3D styles and the tests rely on.
- Order costs nothing to read and adds no legend entry. As a side effect same-lane edges mostly run downwards, so fewer loop back.

### The rule: depth, then surplus, then written order
The boxes are sorted by (1) connected before unconnected, (2) depth, (3) edges out minus edges in, larger first, (4) the written order.
- **Depth** is the length of the longest chain of ordering edges above a box. It is computed on the whole map (including edges that cross lanes), so a box in a lane is placed by who uses it anywhere, then compared with the others of its lane.
  Rejected: out-degree minus in-degree alone. It ties unrelated boxes, and a middle manager with two callees and one caller looks the same as a leaf that is used twice and uses nothing.
- **Cycles** are collapsed into one step (strongly connected groups) before depth is computed, so mutual calls neither loop the computation nor push a box to infinity. Inside a cycle the surplus decides.
- **Surplus** breaks ties of equal depth, which is the "many more outgoing than incoming" heuristic.
- **Unconnected boxes** (no edge that orders, or only edges to things that are not components) keep their written order after the connected ones. They carry no structure, and putting them first would place a lone helper above the master.
- The same pair counted twice (a call and an import) counts once. An edge to itself, or to a requirement, question or other non-component, says nothing.

### Which edges order: the vocabulary says
An edge type may have `orders: "down" | "up"`. `down`: the edge's `from` is above its `to` (A calls B puts A above B). `up`: the reverse (A returns to B means B called A, so B is above). A type without `orders` has no say (reads, writes, tests, affects). It is data in `vocabulary.default.json`, so a repository extends it in its own `vocabulary.json` (an entry merges by id) and a custom `invokes` type can opt in without a code change.
Rejected: deciding by dimension in code. `returns_to` is in `control_flow` but points the other way, and a custom type in the dimension may not mean "uses".

### The setting: `layout.orderByFlow`, a boolean, true by default
It lives in `config.json` (the folder) and in `feature.json` (one map), merged key by key, the map winning, like a theme. It is not in the theme: a theme changes how a scene is drawn, never what is in it or where it is (`viewer/scene.cjs`), and this changes where boxes are. It is not in the page's Settings by decision: the author of a map decides how it is laid out, so every reader sees the same map. `layout` is a new key of its own (not `theme.layout`) so more layout choices can join it later.
A value that is not a boolean, an unknown key, or a `layout` that is not an object is a warning in `validate` (an error under `--strict`) and in `build`, and the default is used. A build never fails over it.

### Where it runs
`core/lane-order.cjs` is pure (no files, no page) and is both required by Node (`resolveLayout` for validate and build) and inlined into the page as `window.MapoLaneOrder` (`orderComponents`). The pipeline puts the resolved layout into the model (`model.layout`), and the graph view orders `M.components` before calling `buildScene`. The scene is not told about edges and stays a pure function of the order it receives; the model's own order is not touched (other tabs list components in the written order).

## Risks / Trade-offs

- **The default changes what existing maps look like.** Mitigation: one line turns it off, per folder or per map; the README says so.
- **Edges are authored, so the order is only as good as they are.** A map with few `calls` edges is mostly in written order. Acceptable; it also encourages the edges.
- **An authored order may carry meaning** (a story told top to bottom). Mitigation: the switch; and lanes themselves are never reordered.
- **Depth over a large cyclic map may flatten** (everything in one cycle has one depth). Then the surplus and the written order decide, which is no worse than before.
- **Tarjan's recursion depth.** A chain of thousands of components would need a deep stack; the test uses 3000. A map that large is far beyond what the viewer draws (`checkGraphSize`).

## Open Questions

- Should `contains` (structure) order too, a container above its members?
- Should a small mark (such as "calls 3") appear on the box that is a master, for readers who do not know the order means anything? The legend in the "How to read this" panel could say it first.
- Should a lane be able to opt out on its own (`groups[].orderByFlow`)?
