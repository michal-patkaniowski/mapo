# Change: Every Mapo can be styled and branded by its owner, without touching its data

## Why

Mapo pages look the same everywhere: one blue accent, one font, a `◈` glyph and the feature title. A team that publishes its
maps inside a company wants them to look like theirs (colours, font, logo, tab title), wants a few good-looking standard
themes to pick from, and may want a more striking graph. Today the only way is to edit `viewer.css`, which is lost on every
update. There are two things an owner may want to change, and they should be independent: **what the map says** (components,
kinds, edge types: the data model and its vocabulary) and **how it looks** (colours, fonts, brand, the way the graph is drawn).

## What Changes

- A **theme** is a small JSON object: colour tokens for light and dark (including the status colours), fonts, a **brand** (name, logo, favicon, an optional link to your team's own Mapo usage instructions) and **graph options** (style, motion, depth).
- Mapo ships **standard themes** as presets: `light` and `dark` (the basic pair), then `modern` and `spectacular`, which also change how the graph is drawn (cards, animation, depth). A theme picks one with `"preset"` and overrides what it wants.
- An optional **`theme.css`** next to `config.json` is appended after the built-in styles, for anything the options do not cover.
- A theme lives in the data folder's `config.json`; a feature can **override** it with its own `theme` and `theme.css`.
- The graph is split into a **scene** (positions and paths computed from the data, no colours, no DOM) and a **renderer** that draws it. A theme can change the renderer's look, never the scene or the data. The embedded data is byte-identical whatever the theme.
- `mapo validate` checks the theme: unknown names, unsafe values, text and status contrast, image size and type.
- The page stays one self-contained file; a theme cannot make it fetch anything or run code.
- Every page carries a small, fixed **"Powered by Mapo"** line. The logo, favicon, page title and the help link are the owner's.
- Readers get a small **picker** for the graph style and motion; the owner's theme sets the defaults, the reader's choice is remembered in the browser, and an owner can switch the picker off.
- Delivered in two phases: **1** tokens, brand, presets `light` and `dark`, `theme.css`, validation, the scene/renderer split; **2** the `modern` and `spectacular` graph styles (motion, depth, the picker). The target look of `spectacular` (animation, 3D, immersion) is found in phase 2 from prototypes on real maps, not fixed in advance.

## Impact

- Affected specs: `theming` (new capability).
- Affected code: a new `lib/theme.mjs` (load, merge, validate, render) and `themes/*.json` (the presets), `lib/build.mjs` (one more placeholder), `lib/validate.mjs` and `lib/env.mjs`, a new `viewer/scene.cjs` (pure layout) and the drawing part of `viewer/viewer.js`, `viewer/viewer.html`, `viewer/viewer.css` (hard-coded colours become tokens), `schema/`, tests, README and a theming page.
- No change to the data model of a map (components, edges, requirements, ...), to `derived.json`, or to the CLI's commands.
