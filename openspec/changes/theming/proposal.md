# Change: Every Mapo can be styled and branded by its owner

## Why

Mapo pages look the same everywhere: one blue accent, one font, a `◈` glyph and the feature title. A team that publishes its
maps inside a company wants them to look like theirs (colours, font, logo, tab title), and some teams need a dark palette that
is not the built-in one. Today the only way is to edit `viewer.css`, which is lost on every update.

## What Changes

- A **theme** is a small JSON object in the data folder's `config.json`: colour tokens for the light and dark palettes, the two font stacks, and a **brand** (name, logo, favicon).
- An optional **`theme.css`** next to `config.json` is appended after the built-in styles, for anything the tokens do not cover.
- A feature can **override** the folder theme with a `theme` object (and a `theme.css`) of its own; the folder theme is the base.
- `mapo validate` checks the theme: unknown tokens, unsafe values, text/background contrast, image size and type.
- The page stays one self-contained file: logo and favicon are embedded, and a theme cannot make the page fetch anything.
- Every page carries a small, quiet **"powered by Mapo"** notice that links to the project. The logo, favicon and page title are the owner's.

## Impact

- Affected specs: `theming` (new capability).
- Affected code: a new `lib/theme.mjs` (load, merge, validate, render), `lib/build.mjs` (one more placeholder), `lib/validate.mjs` and `lib/env.mjs` (read the theme), `viewer/viewer.html` and `viewer/viewer.js` (brand area, notice), `viewer/viewer.css` (any hard-coded colour becomes a token), `schema/`, tests, README and a theming page.
- No change to the data model of a map (components, edges, ...) and none to `derived.json`.
