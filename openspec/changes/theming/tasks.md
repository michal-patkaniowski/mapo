## Phase 1: tokens, brand, presets light and dark, split of data and display

### 1. Theme core
- [x] 1.1 `lib/theme.mjs`: token table (colours incl. status and signal, dimensions, syntax, fonts, brand, graph), load from config and feature, layers and merge, tests
- [x] 1.2 Value validation: colours, font stacks, enumerations, `depth`, `helpUrl`; unknown names; tests with hostile values
- [x] 1.3 `theme.css` scan (`@import`, remote `url()`, `</style`, `<!--`, `<script`, `expression(`); tests
- [x] 1.4 Brand images: read, type and size checks, embed as data URIs; text glyph logo; tests
- [x] 1.5 Contrast check (hex, rgb, hsl) for both palettes, text and status colours; tests
- [x] 1.6 Presets: `themes/light.json` and `themes/dark.json`; lookup of `<data>/themes/<name>.json`; name rule; tests

### 2. Data and display apart
- [x] 2.1 `viewer/scene.cjs`: `buildScene` (the current `layout` and `edgePath`, moved), tests written first against today's positions and paths
- [x] 2.2 The renderer draws only from a scene; look comes from custom properties and `data-graph`
- [x] 2.3 Move the hard-coded colours (badges, fallbacks) to tokens; add the `missing` token; test that none are left outside an allow-list
- [x] 2.4 Test: the embedded model is byte-identical across themes

### 3. Build and viewer
- [x] 3.1 `build.mjs`: render the theme `<style>` and favicon `<link>` after the built-in CSS; tab title from the brand name
- [x] 3.2 Header: brand name, logo image or glyph; top bar: the fixed powered-by line and the optional help link
- [x] 3.3 `validate` reports theme errors and warnings; `--strict` fails on warnings
- [x] 3.4 `graph` options accepted and validated; only `flat` available, others warn and fall back

### 4. Docs and quality
- [x] 4.1 Theming page: every token, precedence, presets, examples (a house palette, a feature override)
- [x] 4.2 `schema/` describes `theme` in config and in a feature
- [x] 4.3 README and ROADMAP updated
- [x] 4.4 Checked in a real browser: default, `light`, `dark`, a branded folder theme, a feature override, both palettes

## Phase 2: graph styles

> Moved to the OpenSpec change `graph-styles`, which records what the prototypes found and amends the requirements of this change. The list below is kept as it was written; all of it was built there (and `modern` and `spectacular` became one `modern` in `one-modern-style`). What is still open is in 7 below.

### 5. Find the target on examples first
- [x] 5.1 Prototypes of `spectacular` on real maps (CSS 3D tilt and parallax, selection glow and fly-to, ambient edge flow); check crispness, hit-testing, focus rings, zoom, performance (done in `graph-styles`)
- [x] 5.2 Review the prototypes with the maintainer; choose the target; record it as a delta to the `spectacular` requirement before building (canvas/WebGL becomes its own design if SVG falls short) (done in `graph-styles`)
- [x] 5.3 Candidate looks for `modern`, same review

### 6. Styles
- [x] 6.1 `modern`: cards, shadow, gradient stripe, hover emphasis
- [x] 6.2 `spectacular`: staggered entrance, edge flow, selection glow, depth from `graph.depth` (built; the camera part was removed again by `one-modern-style`)
- [x] 6.3 Motion rules: reduced motion, print, `motion: off`, automatic off above 150 components; tests for the rule
- [x] 6.4 Presets `modern` and `spectacular` with both palettes
- [x] 6.7 Reader's picker (style and motion): defaults from the theme, choice remembered, bad stored value ignored, `graph.picker: false`, hidden with one style; tests for the resolution rule
- [x] 6.5 Test: node and lane positions are the same in every style
- [x] 6.6 Checked in a real browser: all styles, both palettes, keyboard, zoom, a large map

## Later (not in this change)
- [ ] 7.1 Embedded web fonts as an explicit option
- [ ] 7.2 A trusted-theme mode that allows a custom renderer script (explicitly marked, never on by default)
- [ ] 7.3 The palette (light, dark, system) in the same picker
