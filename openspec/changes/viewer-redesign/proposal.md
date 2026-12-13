# Change: The viewer redesign - whole names, one set of marks, a quiet orb, a card that answers

## Why

The change `one-modern-style` and the change `overlay-layout` removed the camera, the panels and the docking. What was left was the
chart itself and what is drawn on it: boxes cut at the edge of a lane, three different sets of marks (one on the chart, one in the lists,
one in the details), a view that jumped, orbs that looked like a screen saver, and a card that could not be touched. This change finishes
the job; each part was one pull request.

## What Changes

**The chart (PR #50)**
- A box is as wide as its name needs; a lane is as wide as its widest box. Names are never cut.
- The chart has no scrollbars: drag to pan, the wheel zooms about the pointer. Zoom and position are kept for each map.
- The boxes that are not in focus stay readable (opacity .6). The glow, and the outline of a selected or hovered box, are white on dark and black on light, not the control-flow blue.
- The Details tab stays the same from one component to the next.

**One set of marks (PR #52)**
- Thin outline icons, drawn once from `viewer/badges.cjs` (`ICONS`, `MARKS`) and used on the chart, in the lists, in the details and in "How to read this": a question is a circle with `?`, a risk a triangle with `!`, a count only above one; the test tick and the hollow circle are icons too; "postponed on purpose" has a mark of its own (a dashed circle with a pause) on the chart as well.

**The orbs, redrawn (PR #55)**
- A quiet tinted disc with a ring in the status colour (`solid` is the other look), the kind's glyph in it, the name below in the page's own font, and the chart's marks for what is open on it.
- The orb under the pointer grows well beyond the others and opens a card: the line under the name, how much the feature wrote, tests, how it differs from the design, and where its code is. The others stay readable.
- The view holds still while an orb is looked at. No stars, floor or gradients (`floor` is gone; `glossy` and `glass` are read as `quiet`, `flat` as `solid`).
- Offered for maps of up to **200** components (it was 120): without the stars and gradients the 142-component map draws at 29 to 37 frames a second in headless Chrome with software rendering, hovered and resting.

**The card, touched (part of the work that follows `overlay-layout`)**
- The card keeps a space from its box (about the width of the space between lanes at this zoom, 56 px at least) so the connections that leave the box stay in sight; the space is halved, then cut to the least, only when the card would not fit (PR #54, fix).
- The pointer on a box lights it with its connections, as a click would, and the others recede; hovering opens no card; `Enter` opens the card of what the pointer is on.
- The card is taken by its header and moved by hand; a double click on the header gives it back to the rules.
- A chip in the card's header goes where it says: the one question or risk it counts is opened; when it counts several, the Overview tab scrolls to their section, which is lit for a moment.
- **The card's size is the reader's.** Its right and left edges, its bottom edge and its two bottom corners are pulled to make it wider, narrower, taller or shorter (never below 300 by 160 px, never outside the chart). The size, and where the card was put, are remembered in the browser (`mapo-card-size`, `mapo-card`) across reloads, for every map; a double click on the header gives the card back to the rules (its place and its size).
- **The list is movable too.** The list a rail button opens is taken by its header and put anywhere over the chart, so it no longer has to cover the boxes beneath it; its place is remembered (`mapo-list`) and a double click on its header puts it back.

**The flow, in the card**
- The bar under the chart is gone. The controls of a flow (back, "Step 2 of 5", forward) are in the details card's header, above the steps; the list of steps below them marks the step the walk is at and clicking a step goes to it; the arrow keys still step. Closing the flow is closing the card.

## Impact

- Affected specs: `graph-styles` (the camera, the orbs and their limit, the defaults) - see the delta in this change. `workspace` and `sidebar-fit` were replaced by `overlay-layout`.
- Affected code: `viewer/views/flowbar.js` (the controls, no longer a bar of the page), `viewer/viewer.html` (`#flowbar` is gone), `viewer/views/graph.js`, `viewer/views/placement.js` (size, edges, the list), `viewer/place.cjs` (`resizeBox`, `keepInside`, `fitSize`), `viewer/views/detail.js`, `viewer/badges.cjs`, `viewer/immersive.js`, `viewer/viewer.css`, `core/style-rules.cjs` (the orb options), `e2e/*.spec.mjs`.
- **Behaviour changes**: a stored orb look of `glossy`, `glass` or `flat` still works (read as `quiet`, `quiet`, `solid`); the `floor` effect is no longer drawn; a map of 121 to 200 components is now drawn as orbs when the theme asks for them.

## Not in this change

A user setting for the orb limit; touch gestures for moving and sizing the cards; resizing the list (only moving it); a place and a size for each map (they are kept for the browser).
