## 1. Remove the orbs
- [x] 1.1 Delete `viewer/immersive.js`, the orbs' CSS and the manifest entry (`themes/immersive.json` stays, as `spectacular.json` does, so `"preset": "immersive"` still loads)
- [x] 1.2 Remove the orb options, layout, captions, emphasis and projection from `core/style-rules.cjs`, and the 200-component limit with `checkGraphSize`
- [x] 1.3 `immersive` is a legacy name for `modern`; `orbs` in a theme is ignored with a warning; a stored choice of either still loads
- [x] 1.4 The picker has no style row and no orb options; the pan and zoom of the chart no longer ask which style is on
- [x] 1.5 What only the orbs used of the door the styles are given (the highlight, the selection, the facts of a component, the zoom, a redraw) is removed from `viewer/boot.js` and `types/viewer.d.ts`

## 2. The measures are properties
- [x] 2.1 Every measure of the cards, lanes, stripe and connections is a custom property on `body.fx-cards`, soft's values as the defaults
- [x] 2.2 `theme.css` can set any of them (nothing new to allow: it is plain CSS)

## 3. The looks
- [x] 3.1 `LOOKS` and `DEFAULT_LOOK` in the rules; `graph.look` in the theme, the schema, the types and the stored choice, validated and ignored when not one of them
- [x] 3.2 `crisp`, `bold` and `band` as blocks of the same properties; the class `l-<look>` on `<body>`
- [x] 3.3 A "Look" row in Settings (the section is "Graph look"), with a note when Cards are off

## 4. Tests
- [x] 4.1 Unit: the rules (look from the theme and the choice, no effect changes with it, the legacy names), the theme (look validated, orbs ignored with a warning), every look sets every property in `styles.css`
- [x] 4.2 Browser: the look switches and survives a reload, the cards' radius differs in each, the boxes do not move, a component can be selected in each, a stored choice of the orbs loads as modern
- [x] 4.3 Looked at in light and dark on the Mapo map
- [x] 4.5 Dark pages: `--lift` (0 light, 1 dark) raises the lane and the border of `soft` and the hairlines of `crisp` on dark, light unchanged; a browser test holds every look in both schemes above a contrast floor, and through the page's own light/dark button
- [x] 4.4 The picture of `export-image` carries a look: a `rect`'s x, y, width, height and rx, which a look sets in CSS, are written back as attributes (before, every card in a picture had a radius of 8 and a full-height stripe, in `soft` too); tested for each look

## 5. Docs
- [x] 5.1 `docs/theming.md`, the README line, `ROADMAP.md`, the `graph-styles` delta, `export-image` (the open question and task 3.4 are closed), Mapo's own map
