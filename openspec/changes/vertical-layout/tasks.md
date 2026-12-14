## 1. Design
- [x] 1.1 Proposal, design, spec (this change)

## 2. The setting
- [x] 2.1 `layout.direction` in `core/lane-order.cjs` (default, known key, validated), the schema, the types; unit tests
- [x] 2.2 The golden model has the new key

## 3. The geometry
- [x] 3.1 `buildScene(..., direction)`: rows, stretched to the widest, per-box widths; `edgePath(a, b, direction)`; unit tests (horizontal unchanged)

## 4. The page
- [x] 4.1 `graph.js`: lanes, titles and counts per direction; the chart can be drawn again; `mapo-redraw`; the effective direction (reader, map)
- [x] 4.2 Settings: "Chart direction" row, remembered; `modern`'s lights after a redraw
- [x] 4.3 The help says "to the left of" in a row

## 5. Tests
- [x] 5.1 Browser: vertical from config, from the reader, survives reload; selection survives the switch; boxes in a row left to right; every row as wide as the widest
- [x] 5.2 Browser: the picture of a vertical chart (export) is vertical
- [x] 5.3 Looked at on the Mapo map: both directions in light, vertical in dark, and vertical in crisp, bold and band (light)

## 6. Docs
- [x] 6.1 README, ROADMAP, the skill (`layout.direction`), Mapo's own map
