## 1. Design
- [x] 1.1 Proposal, design, spec (this change)

## 2. Rules
- [x] 2.1 `core/structure.cjs`: the advice (authored, derived), the lanes and the summary, pure; unit tests (`test/core/structure.test.mjs`)
- [x] 2.2 `restructure` in the schema and the types; `structure` on each model component and on the model
- [x] 2.3 `mapo validate`: unknown action, `merge` needs `with`, `move` needs a lane, unknown tiles, missing `why`

## 3. Page
- [x] 3.1 Three marks (merge, split, move) in `viewer/badges.cjs`, the same on the chart, in the lists, in the card and in How to read this
- [x] 3.2 Lane counts, crowded in amber with the icon; the mark on the tile
- [x] 3.3 The card: a chip in the header, the "Shape of the map" section; the Structure list in the rail
- [x] 3.4 Browser test: the new list in the rail

## 4. Quality
- [x] 4.1 Golden file changed on purpose (`structure` in the model)
- [x] 4.2 README, the authoring skill
- [x] 4.3 Mapo's own map redrawn as a model map (module tiles, lanes are the layers, at most 7 in a lane)
- [ ] 4.4 Clear what the Structure list says about Mapo's own map (the advice that is right is to be done or answered with `keep`)

## 5. Later (not in this change)
- [ ] Thresholds in `config.json`
- [ ] The Structure list compared before and after a refactor (from the derived layer of two commits)
