# Change: One look to tune - the orbs are removed, the cards get looks

## Why

`immersive` (the orbs) was a second renderer: its own file, its own layout and projection, its own pointer and card, its own options,
and a limit of 200 components because it repositions every frame. It was redrawn once (#55) and is still the part of the viewer that
readers like least and that every other change has to be careful around (the picture for `export-image` had to say "never the orbs").
The main style, `modern`, is the one that is used, and it is already the same SVG with classes on `<body>`; what it lacks is a way to
change its measures without editing the stylesheet, because the radii, borders, shadows and widths were written into the rules.

## What Changes

- **The orbs are removed.** `viewer/immersive.js`, the `orbs` options, the 3D layout and projection, the orbs' CSS, `themes/immersive.json` and the 200-component limit are gone. `immersive` stays a valid name in a theme and in a reader's stored choice and means `modern` (as `spectacular` does); `mapo validate` warns, and says to choose a look. `orbs` in a theme is accepted, ignored and warned about.
- **The measures of the cards are custom properties** (`--lane-r`, `--lane-fill`, `--card-r`, `--card-line`, `--card-shadow`, `--stripe-*`, `--edge-w` ...) on `body.fx-cards`, with today's values as the defaults. A `theme.css` can set any of them.
- **A look is a set of those values.** The setting `graph.look` (and a "Look" row in Settings, in place of "Style") chooses one of four: `soft` (today's, the default), `crisp`, `bold`, `band`. A look changes no geometry, no layout, no effect and runs no script: the same chart, drawn with other measures. It is a class on `<body>` (`l-<look>`).
- The Settings section is named "Graph look". The style row is gone (there is one style); the effects are still under Details.

## Impact

- Affected specs: `graph-styles` (the styles, the orbs removed, the looks added) - see the delta in this change.
- Affected code: `core/style-rules.cjs` (the orb rules, layout and projection removed; `LOOKS`), `core/theme-tokens.cjs`, `core/theme-checks.cjs`, `lib/render/theme/normalize.mjs`, `lib/render/pipeline.mjs`, `schema/theme.schema.json`, `types/data.d.ts`, `viewer/styles.js`, `viewer/styles.css`, `viewer/views/graph.js`, `viewer/manifest.json`; removed: `viewer/immersive.js`, `themes/immersive.json`.
- **Behaviour changes**: a map that named `immersive` (or whose reader stored it) is drawn as `modern`; the options of the orbs are ignored. The default look is today's, so a map with no look looks as it did. The 3 lines of the golden `shell.html` that listed `immersive.js` are gone.
- Unblocks `export-image`: there is one drawing to export, so the "immersive" open question and task are closed.

## Not in this change

More looks, or a look of the reader's own made in the page (a `theme.css` already can); a look for the details card, the rail or the lists (this one is the chart); a dense look that changes the size of a box (the boxes are placed by `viewer/scene.cjs` and a look changes no geometry).
