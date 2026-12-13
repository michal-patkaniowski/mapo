## 1. Design
- [x] 1.1 Proposal, design, spec delta (this change, written after the work: the commits are the record of the order)

## 2. The chart
- [x] 2.1 Whole names, lanes as wide as their widest box, no scrollbars, drag and wheel, the view kept for each map (#50)
- [x] 2.2 Out-of-focus boxes at .6; the glow is `--glow`
- [x] 2.3 The Details tab is kept from one component to the next

## 3. Marks
- [x] 3.1 One table (`ICONS`, `MARKS`) used on the chart, in the lists, in the details and in How to read this (#52)

## 4. The orbs
- [x] 4.1 A quiet disc, a ring, a glyph, the name below, the marks; the orb under the pointer grows and opens a card (#55)
- [x] 4.2 No stars, floor or gradients; `glossy` and `glass` read as `quiet`, `flat` as `solid`
- [x] 4.3 Offered up to 200 components (measured at 142: 29 to 37 frames a second)

## 5. The card
- [x] 5.1 A space between the card and its box (#54)
- [x] 5.2 Hover lights a box and its connections; `Enter` opens it; the card is moved by its header and given back by a double click
- [x] 5.3 A chip goes to what it counts

## 5b. Arranging the cards
- [x] 5b.1 The controls of a flow are the details card's header, above the steps, with the current step marked in the list; the bar under the chart is gone
- [x] 5b.2 The details card's edges and corners are pulled; its size and place are remembered across reloads; a double click on the header gives both back
- [x] 5b.3 The list is movable by its header; its place is remembered
- [x] 5b.4 The rules (`resizeBox`, `keepInside`, `fitSize`) are pure and tested

## 6. Quality
- [x] 6.1 Browser tests for each (the orbs, hover and drag, the chips, the flow controls, the size and place of the card after a reload, the movable list)
- [ ] 6.2 Bring `graph-styles/specs` in line (this change's delta says what it should say; fold it in when the changes are archived)
