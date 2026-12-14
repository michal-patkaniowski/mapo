## Where it lives

The geometry is already one pure module, `viewer/scene.cjs`: `buildScene` (lanes and boxes) and `edgePath` (a connection between two boxes). Everything else
reads positions from the scene, so the direction is a parameter of those two, and of the drawing of the lane backgrounds in `graph.js`.
Pan, zoom, fit, the cards beside a box, the selection and the looks do not know a direction.

## The direction of a reader, and of the map

`layout.direction` is the map's default (same plumbing as `orderByFlow`: normalized in `core/lane-order.cjs`, merged config -> feature, in the model).
The reader's choice (`mapo-direction` in the browser's storage: `"horizontal"`, `"vertical"` or nothing) wins over it. The effective direction is
`reader || map || "horizontal"`. Unlike `orderByFlow`, which the page does not offer, this is also something to do on the screen,
so it has a row in Settings.

## Geometry of `vertical`

Constants as for `horizontal` where they mean the same (`W`, `H`, `HEAD`, `LANE_PAD`, `MARGIN`; `ROW_GAP` is now also the gap between two boxes of a row).

- The first row's rectangle starts at `y = 4`, the next at the end of the one before plus `ROW_LANE_GAP` (48, the room a connection needs between two rows); a row is `46 + H + 14` high (title, one box, padding).
- Boxes stand at `x = lane.x + LANE_PAD + the widths and gaps before`, `y = lane.y + 46`. Each box is as wide as its own name needs (`widthOf`), at least `W`.
- Every row is as wide as the widest row (its boxes plus padding): the stretch that horizontal does with height. The scene sets this, so the drawing, the cards and the hit area agree; horizontal keeps its own (the renderer draws every lane the height of the chart).
- The chart is `MARGIN + the widest row + MARGIN` wide and ends 8 below the last row.

## Connections in `vertical`

By lane index, as before:
- from a lane above to a lane below: leaves the bottom middle of the first, enters the top middle of the second (a vertical S);
- from below to above: leaves the top middle, enters the bottom middle;
- within a lane: leaves the bottom middle and returns to the bottom middle of the other box, a loop under the row (the horizontal loop to the right, turned).

`edgePath(a, b, direction)`; `"horizontal"` is the default, so every caller and test that does not pass it is unchanged.

## Drawing again

Changing the direction draws the chart again: `renderGraph` clears the element maps it kept (they were filled once), draws, then `applyState` paints
the selection, the filters and the flow, and the view is fitted. The graph announces a `mapo-redraw` event on the svg for a style that holds elements (`modern`'s lights). The first draw does not announce.

## The help

"How to read this" says the callers are "above" what they call in a column and "to the left of" it in a row. It is built when it is opened, so it is always right.

## Risks

- The loop of a same-row connection and the S of a connection that passes through the rows between are the part to look at; both are tried on Mapo's own map.
- A row of 7 wide boxes is about 1,570 px (more with long names; a box is at most `MAX_W`). That is the width of the picture; `LANE_MAX` is what keeps it bounded.
