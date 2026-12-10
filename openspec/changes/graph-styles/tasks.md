## Step A: interface, rules, picker, modern, legend, panels

### 1. Rules (pure, unit tested)
- [x] 1.1 `viewer/style-rules.cjs`: `resolveGraph` (theme, then reader's choice, validated, with fallbacks) and `motionAllowed` (reduced motion, print, `motion: off`, more than 150 components); tests including bad stored values
- [x] 1.2 Settings in `lib/theme.mjs`: styles `modern` and `immersive`, `graph.effects`, `graph.orbs`; validation, "does not apply" warnings, the immersive size limit; tests; `schema/theme.schema.json`
- [x] 1.3 Preset `themes/modern.json` (the presets `spectacular` and `immersive` ship with their styles, see 5.5 and 6.6)

### 2. The viewer hands over an interface
- [x] 2.1 `viewer.js` builds the interface (scene, model, real elements, `highlight()`, `select`, `onState`, legend state) and calls the styles; the flat graph is always built
- [x] 2.2 The legend: colour-keyed items in every style (tick, border, `accent-color`), working with the legend state; checked in a browser that the colours differ

### 3. Picker and persistence
- [x] 3.1 The picker (gear, style, motion, details) in `styles.js`; remembered under one key, read in `try`/`catch`; "map default"; hidden with one style or `picker: false`
- [x] 3.2 Browser checks: choice survives a reload; blocked storage; invalid stored value

### 4. Modern and the panels
- [x] 4.1 `modern`: cards and quieter lanes
- [x] 4.2 Panel motion: staggered arrival and light sweep on another item, fade on a change of tab, tab underline, card hover, slide-in, count-up; off under the motion rules; header controls above animated content
- [x] 4.3 Browser checks: close and "Wrap lines" work in every style; no sweep on a tab change; sweep on another item

## Step B: spectacular
- [x] 5.1 Layered drawing (a background layer and a boxes layer per lane, the connections between; the style moves the viewer's own elements through the interface and asks for a redraw when it stops), layers never scaled above 1
- [x] 5.2 Camera: tilt, parallax, pan, wheel, reset, `fly`; viewer zoom buttons keep working
- [x] 5.3 Effects: `entrance`, `flow` (selected component's connections only), `lights` (at most 14), `glow`, `floor`, `fade`; each switchable
- [x] 5.5 Preset `themes/spectacular.json`; this repository's own `.mapo/config.json` uses it
- [x] 5.4 Browser checks: at rest every box is where `flat` puts it (0 px), a real click on a tilted node selects it, flow only on the selection, frame rate on the biggest map

## Step C: immersive
- [x] 6.1 Orb layout (lanes wrapped into columns, lane slabs), caption line breaking, emphasis sets, projection, in `style-rules.cjs`; tests (lane order kept, no overlap, wrapping, names, emphasis for hover, selection and groups)
- [x] 6.2 The orb renderer (`viewer/immersive.js`): orbs, slabs, curves between them, the grey layer, captions inside, below and beside, three looks, two sizes, orbit, stars, entrance
- [x] 6.3 Hover and selection emphasis without moving anything; keyboard focus (not a mouse click) behaves like hover; Escape clears; clicks forwarded to the real nodes; legend and zoom buttons work
- [x] 6.4 The size limit (120 components): fall back and say why
- [x] 6.6 Preset `themes/immersive.json`
- [x] 6.5 Browser checks: nothing moves on hover, select or clear; the right orbs grey; hover over another orb while one is selected; keyboard focus; every option restarts it correctly

## Docs and quality (each step)
- [x] 7.1 `docs/theming.md`: styles, effects, orb options, presets, the picker, the size and motion rules
- [x] 7.2 README and ROADMAP updated
- [ ] 7.3 A map for the change, written after the implementation is merged (merge commits keep the hashes)
- [ ] 7.4 The browser checks written down as a list in the map's `Q-browser-test` question, so they can become a CI test later

## Later (not in this change)
- [ ] 8.1 A canvas or WebGL renderer for large maps, as its own design
- [ ] 8.2 Embedded web fonts as an explicit option (from `theming`)
- [ ] 8.3 The palette (light, dark, system) in the same picker (from `theming`)
