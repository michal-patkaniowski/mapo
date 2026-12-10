# Change: Graph styles - modern, spectacular and immersive

## Why

Phase 1 of `theming` made the look of a map configurable and split the graph into a scene (geometry) and a renderer, but only the
plain `flat` style exists. Phase 2 was reserved for richer styles, with the target found by prototypes on real maps rather than
fixed in advance. The prototypes now exist (branch `proto/graph-styles`) and have been tried on four real maps, in light and
dark, with real mouse clicks. They settled what the styles are, which options are worth keeping, and a handful of rules that
only showed up by building them. This change writes that target down and builds it.

## What Changes

- Three new graph styles besides `flat`:
  - **`modern`**: cards instead of boxes, quiet lanes, hover and focus feedback.
  - **`spectacular`**: today's chart with depth and motion: lanes at different depths, a tilting camera that follows the mouse, an entrance, light flowing along the connections of what is selected, glow, a floor, and lively side panels. Everything on, cards included.
  - **`immersive`**: a different renderer over the same data: orbs instead of boxes. Nothing moves when you interact; the orb under the pointer grows, the orbs it connects to keep their colour, everything else turns grey, and its connections light up and are named.
- Every effect stays available as its own setting (`graph.effects`, orb options, panel motion), so a theme can pick any mix; the presets `modern`, `spectacular` and `immersive` are the combinations worth shipping.
- The reader's **picker**: style, motion, and the options, remembered in the browser; the owner's theme gives the defaults, and the picker can be switched off.
- The legend becomes colour-keyed in every style: each item carries the colour of the edge kind it switches.
- Side panels get motion when another item is chosen (and only then); a change of the panel's own tab only fades.
- The viewer hands the styles an explicit interface (components, edges, the scene, what is highlighted, how to select) instead of letting them read the page.
- Rules found by building the prototypes become requirements: header controls stay clickable over animated content, layers are never scaled up in 3D (clicks fall through), animation is limited to what the reader is looking at (all-edge animation took a 41-edge map from 60 to 14 frames per second), a size limit for the immersive renderer, keyboard parity with hover.
- Delivered in three steps: **A** the interface, the rules, the picker, `modern`, the legend and the panel motion; **B** `spectacular`; **C** `immersive`.

## Impact

- Affected specs: `graph-styles` (new capability); amends the `theming` requirements on the graph style, the reader's choice, the spectacular style and "the look never changes the data".
- Affected code: new `viewer/style-rules.cjs` (pure rules, unit tested) and `viewer/styles.js` (the renderers and the picker, browser only), `viewer/viewer.js` (the interface it hands over, the legend), `viewer/viewer.css`, `viewer/viewer.html` (slots), `lib/build.mjs`, `lib/theme.mjs` (the new settings and presets), `themes/` (three presets), `schema/theme.schema.json`, tests, `docs/theming.md`, README.
- No change to the data model of a map, to `derived.json`, or to the CLI's commands.
