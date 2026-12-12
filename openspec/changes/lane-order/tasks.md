## 1. Design
- [x] 1.1 Proposal, design, spec (this change)

## 2. Rules
- [x] 2.1 `core/lane-order.cjs`: the order (depth over cycles, surplus, written order) and the `layout` setting (`resolveLayout`), pure; unit tests
- [x] 2.2 `orders` on the vocabulary's edge types; the `dependency` dimension labelled "Passive dependency"
- [x] 2.3 `layout` in the schema, the types and the model

## 3. Build and page
- [x] 3.1 The pipeline resolves `layout` from config.json and feature.json, `validate` and `build` report what is not understood
- [x] 3.2 The page orders the components before the scene is built; the script is in the manifest
- [x] 3.3 Browser test: callers above callees, and off from config.json

## 4. Quality
- [x] 4.1 Golden files changed on purpose (the new label, `orders`, `layout`, the new script)
- [x] 4.2 README, ROADMAP, the project's own map
- [x] 4.4 "How to read this" says what the order means while it is on
- [x] 4.3 The authoring skill (`skill/SKILL.md`): the direction of an edge, `calls` inside a lane, one edge per pair, `orders` for a custom edge type

## 5. Later (not in this change)
- [ ] 5.1 A mark on a master box ("calls 3")
- [ ] 5.2 `contains` ordering a container above its members
- [ ] 5.3 A per-lane switch
