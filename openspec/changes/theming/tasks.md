## 1. Theme core
- [ ] 1.1 `lib/theme.mjs`: token table, load from config and feature, merge (folder, then feature), tests
- [ ] 1.2 Value validation: colours, font stacks, unknown tokens; tests with hostile values
- [ ] 1.3 `theme.css` scan (`@import`, remote `url()`, `</style`, `<!--`, `<script`, `expression(`); tests
- [ ] 1.4 Brand images: read, type and size checks, embed as data URIs; text glyph logo; tests
- [ ] 1.5 Contrast check (hex, rgb, hsl) for both palettes; tests

## 2. Build and viewer
- [ ] 2.1 `build.mjs`: render the theme `<style>` and favicon `<link>` after the built-in CSS; tab title from brand name
- [ ] 2.2 Find hard-coded colours in the viewer and move them to tokens; test that none are left outside an allow-list
- [ ] 2.3 Header: brand name, logo image or glyph; the powered-by line at the foot of the left panel
- [ ] 2.4 `validate` reports theme errors and warnings; `--strict` fails on warnings

## 3. Docs and quality
- [ ] 3.1 Theming page: every token, precedence, examples (a dark brand palette, a feature override)
- [ ] 3.2 `schema/` describes `theme` in config and in a feature
- [ ] 3.3 README and ROADMAP updated
- [ ] 3.4 Checked in a real browser: default, a branded folder theme, a feature override, dark and light

## 4. Later (not in this change)
- [ ] 4.1 Embedded web fonts as an explicit option
- [ ] 4.2 A starter command that writes a commented example theme
