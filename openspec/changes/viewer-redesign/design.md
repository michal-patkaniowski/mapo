## Context

After the panels and the camera were gone the page was a chart under a few cards. What was wrong now was in the details: text cut off,
marks that were not the same thing twice, motion that moved things the reader was aiming at, and orbs that were decoration.

## Decisions

### Readable before pretty
A name is never cut: the box grows. The lane is as wide as its widest box, so lanes stand at different widths. A map that is a little wider is
better than one whose boxes the reader has to open to read. The others (not in focus) are at .6 and not lower, because "greyed" was read as
"not part of this".

### The reader moves the view, the page never does
Drag pans, the wheel zooms about the pointer, the view is kept for each map and is not reset by a selection (a selected box is centred only
in what the cards leave free). In `immersive` the view holds still while an orb is looked at: the orb under the pointer grows, the others do not move.

### One drawing of a mark
`viewer/badges.cjs` has `ICONS` (the paths) and `MARKS` (the icon and tone for each meaning). SVG for the chart, the same SVG as HTML in the lists and the
card. A mark with no colour must still be told from the others by its shape (a circle with `?` and a triangle with `!`), as colour alone does not carry it.
Counts are shown only above one. The marks of the model map (merge, split, move) are in the same table.

### The orb is a quiet mark
A disc tinted by its kind with a ring in the status colour: the same meaning as the border of a box. Its glyph says the kind. The name is set in the page's font,
below it, because it is read. All the work of looking at one thing goes to the card of the orb under the pointer (the same facts as the card of a box, shorter).
Gone: stars, floor, gradients, glossy and glass. With them the draw is cheap enough to offer orbs for 200 components (measured: 29 to 37 frames a second for 142 components, in
headless Chrome, software rendering).

### The card answers, and can be put aside
The card is placed by `viewer/place.cjs` (pure) and applied by `viewer/views/placement.js`; the pure rule picks a side (right, left, below, above) and keeps a space
from the box, so the lines that leave the box stay in sight. A reader who needs the place for something else takes the card by its header; the double click gives it back to the rules.
A chip says what it counts and goes to it: that is the difference between a label and a control, and it is drawn as the second (a raised pill with an arrow); a mark that only says something stays an outline.

## Risks

- The wide lanes make a map wider than a laptop window at 100%; the first view fits the map, and the zoom is kept.
- The hover lights a box and the others recede; on a touch screen there is no hover, and a tap selects as before.
- A card moved by hand may cover what the rules would keep free; one double click undoes it.
