## Context

The viewer's look is already a set of CSS custom properties on `:root` (`--bg`, `--panel`, `--accent`, the status colours, the
syntax colours, `--font`, `--mono`), defined three times: light, dark by system preference, and dark by the reader's toggle
(`data-theme`). Branding is hard-wired: the `◈` glyph in `viewer.html`, the feature title in `<h1>` and `<title>`, no favicon.
`build.mjs` fills a few placeholders (`/*__CSS__*/`, `<!--__TITLE__-->`) and inlines every script, so the output is one file.

## Goals / Non-Goals

- Goals: restyle a whole data folder with a few lines of JSON; escape hatch for the rest; per-feature override; safe by
  construction (a theme file cannot add script, cannot make the page fetch, cannot break the page); readable by default
  (warn about low contrast); still one file that works offline.
- Non-Goals: a theme editor or gallery; layout changes (panel arrangement, tab order); themes for the graph's geometry
  (node size, lane spacing); localising text; hiding the powered-by notice through configuration.

## Decisions

### Tokens in JSON first, a CSS file for the rest
Tokens are the supported, documented, validated surface: names are stable, values are checked, contrast can be computed.
`theme.css` exists for what tokens cannot say (a different border radius, a tweaked header). It is appended after the built-in
styles and is **not** a stable interface: selectors in `viewer.css` may change between versions.
Rejected: CSS only (no validation, no contrast check, every theme depends on internal class names), and JSON only (the first
request it does not cover becomes a feature request).

### One theme per data folder, optional override per feature
The folder's `config.json` holds `theme`, which applies to every map built from that folder, so a team's maps look alike.
A feature may carry its own `theme` (in `feature.json`) and `theme.css` (next to it); these are merged over the folder theme
key by key and the CSS files are appended in order: built-in, folder tokens, folder CSS, feature tokens, feature CSS.
Rejected: a theme per build flag (maps would look different depending on who built them) and a single global theme with no
override (the one map that needs a different accent, say a client-facing one, would need a separate data folder).

### Public token set, camelCase in JSON, custom properties in CSS
```json
"theme": {
  "brand":  { "name": "Acme maps", "logo": "assets/logo.svg", "favicon": "assets/favicon.png" },
  "fonts":  { "ui": "Inter, system-ui, sans-serif", "mono": "JetBrains Mono, monospace" },
  "colors": {
    "light": { "accent": "#0b6bcb", "bg": "#ffffff" },
    "dark":  { "accent": "#6bb0ff", "bg": "#0b0f14" }
  },
  "syntax": { "light": { "keyword": "#b3261e" }, "dark": { "keyword": "#ff8a80" } }
}
```
Colour tokens: `bg`, `panel`, `panel2`, `line`, `text`, `muted`, `accent`, `accentSoft`, `new`, `modified`, `deleted`, `untouched`,
`unbuilt`, `question`, `risk`, `ok`, `warn`. Syntax tokens: `keyword`, `string`, `comment`, `number`, `function`, `type`,
`variable`, `attribute`. Each maps to the custom property of the same name in kebab case (`accentSoft` to `--accent-soft`,
`question` to `--q`). A palette lists only what it changes; missing tokens keep the built-in value for that mode. Unknown
tokens are reported, not ignored silently, so a typo does not look like "my theme does nothing".
Rejected: exposing the custom properties' real names (`--q`, `--tk-k`) as the public API, because internal short names are
the kind of thing that gets renamed.

### Values are validated, then written by Mapo, never pasted
A colour must be `#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb()`/`rgba()` or `hsl()`/`hsla()` with numeric arguments. A font stack may
contain letters, digits, spaces, commas, hyphens, periods and quotes. Anything else is an error and the value is not used.
The generator builds the `<style>` block from the validated tokens, so a token value cannot close the block or add a rule.
`theme.css` is raw by nature, so it is scanned instead: `@import`, `url()` that is not a `data:` URI, `expression(`,
`</style`, `<!--` and `<script` are errors. It cannot be made perfectly safe (CSS can restyle a page into misleading
shapes), so it is documented as the owner's own file, like a build script.
Rejected: sanitising by silently dropping bad parts (the result differs from what the author wrote and nobody notices).

### The page stays one file and never fetches
Logo and favicon are read at build time, checked (type among svg, png, jpg, webp, gif, ico; at most 128 KB each) and embedded
as `data:` URIs. An SVG is only ever used as an image (`<img>` and `<link rel="icon">`), where scripts do not run. The logo may
also be a short text glyph (up to 4 characters), which is how the built-in `◈` works. Web fonts are not embedded: a font stack
names fonts the viewer's machine has, with the usual fallbacks. This keeps the "open the file offline" promise and the
no-network guarantee that README makes.
Rejected: remote logo and font URLs (a page that phones home when opened is a privacy change nobody asked for) and embedding
font files (large, licensing questions; can come later as an explicit option).

### Brand: name, logo, favicon, page title
`brand.name` is shown small above the feature title in the header and, with the feature title, in the browser tab title
(`<feature> · <name>`); with no name the tab title is the feature title as now. `brand.logo` replaces the `◈`. `brand.favicon`
defaults to the logo when that is an image, and to a built-in mark otherwise.

### "Powered by Mapo" is part of the page
A quiet line at the foot of the left panel: "Powered by Mapo", linking to the project. It uses the muted text colour and a
small size, and is not a token. There is no setting to turn it off, as agreed for this change. The project is MIT licensed, so
anyone can remove it from their own copy of the code, and `theme.css` can hide it; the design does not pretend otherwise, it just
does not make the removal a one-line config option.

### Contrast is checked, not enforced
`mapo validate` computes the WCAG contrast ratio for the pairs that carry text (text on bg and panel, muted on panel, accent on
panel, the status colours on panel) for both palettes, using the merged result, and warns below 4.5 (3.0 for accent and status
colours). Colours given as `hsl()` are converted; anything it cannot parse is reported as "not checked". `--strict` makes the
warnings fail the build. It never rewrites a colour.

### Light and dark keep working
A theme can give either palette or both. The reader's toggle and the system preference choose the palette exactly as before;
the generated CSS repeats the built-in selector structure (`:root`, the dark media query guarded by `:not([data-theme=light])`,
and `:root[data-theme=dark]`) after the built-in rules, so it wins at equal specificity without `!important`.

## Risks / Trade-offs

- **Hard-coded colours in the viewer** (inside SVG attributes, inline styles, `statusVar`) would ignore a theme. Mitigation: the
  implementation starts by finding them and moving each to a token or to a documented non-themeable list; a test fails if a
  colour literal appears in viewer scripts outside a short allow-list.
- **`theme.css` breaks with updates.** Mitigation: documented as unstable; tokens are the stable surface; the page version
  is in the footer text so a broken theme can be matched to a release.
- **A low-contrast theme.** Mitigation: warnings in `validate`; nothing blocks it, because a deliberate choice is allowed.
- **Image size.** Two images of 128 KB add 340 KB to a file that is about 400 KB. Acceptable; the cap is a constant.

## Migration

None. A data folder without a theme renders exactly as today, apart from the powered-by line.

## Open Questions

- Should a team be able to set the powered-by wording or link (for example to their own wiki about Mapo)?
- Should `mapo` ship a small `theme` starter command that writes a commented example into the data folder?
- Are the status colours (`new`, `modified`, `deleted`, ...) allowed to change, given that people learn them? They are tokens here; the docs will say changing them costs readers some learning.
