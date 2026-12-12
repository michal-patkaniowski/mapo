# Change: One modern style (flat and spectacular are merged into it)

## Why

`flat` and `modern` looked almost the same, and `spectacular` was `modern` plus a 3D camera. The camera (layers, depth, parallax, a floor,
fade, fly-to) is what made `spectacular` heavy and unpredictable: hit-testing of scaled layers, tilt under the pointer, frame rate. What
readers liked in it is cheap and 2D: the entrance of the lanes, light flowing along the selection, a few travelling lights, the glow.

## What Changes

- Two styles remain: `modern` (the default) and `immersive` (orbs). `flat` and `spectacular` stay valid names in a theme and in a reader's stored choice: `spectacular` means `modern`; `flat` means `modern` with every effect off (what it looked like).
- `modern` turns on by itself: `cards`, `entrance`, `flow`, `lights`, `glow`, `panels`. The reader can switch each one in Settings. Motion is still off for reduced motion, print, `motion: "off"`, and maps over 150 components; cards, glow and panels stay.
- The camera is removed: the setting `depth` and the effects `parallax`, `fade` and `fly` no longer exist. A theme that names them still validates; `mapo validate` warns that they are ignored. `floor` stays, for `immersive` only.
- `viewer/spectacular.js` becomes `viewer/modern.js`: the entrance (a rise and fade, lane by lane, on the plain chart) and the lights. Nothing is moved into layers, so the chart is the same drawing in every style and pan, wheel zoom and a remembered view work the same.
- The glow, and the outline of a selected or hovered box, are `--glow` (white on dark, black on light), not the accent blue, which is the colour of control flow.

## Impact

- Affected specs: `graph-styles` (the styles, the effects, the defaults).
- Affected code: `core/style-rules.cjs`, `core/theme-tokens.cjs`, `core/theme-checks.cjs`, `lib/render/theme/*`, `schema/theme.schema.json`, `viewer/styles.js`, `viewer/styles.css`, `viewer/modern.js` (replaces `viewer/spectacular.js`), `viewer/manifest.json`, `themes/spectacular.json`.
- **Default behaviour changes**: a map with no theme is now drawn as `modern` with its effects on (it was the plain chart). `"theme": { "graph": { "style": "flat" } }` restores the plain look.
- No change to the CLI, to `derived.json` or to the scene (`viewer/scene.cjs`).

## Not in this change

The `immersive` style is redrawn later (its colours, its text, what a hovered orb shows).
