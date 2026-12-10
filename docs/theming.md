# Theming and branding

A theme changes **how a map looks**, never **what it says**. The data (components, edges, requirements, ...) is the same
whatever the theme; the two have separate extension points: the [vocabulary](../README.md#vocabulary-extensible) says what
kinds and edge types exist, a theme says what they look like.

```
feature.json + derived.json + vocabulary  ->  model       (what the map says, theme-independent)
model -> scene (positions and paths, no colours)           (viewer/scene.cjs)
scene + theme -> the page                                  (colours, fonts, brand, graph style)
```

## Where a theme goes

| Place | Applies to |
|---|---|
| `<data folder>/config.json`, key `theme` | every map built from the folder |
| `<data folder>/theme.css` | the same, for anything the options below do not cover |
| `<data folder>/themes/<name>.json` | a preset you can name with `"preset": "<name>"` (also from other folders: copy the file) |
| `feature.json`, key `theme` | one map; merged over the folder's theme key by key |
| `<feature folder>/theme.css` | one map |

Order, lowest first (later wins): built-in look, folder preset, folder tokens, folder `theme.css`, feature preset, feature tokens,
feature `theme.css`. A preset file with the name of a shipped one replaces it, silently; `mapo validate` prints which one is in use.

## Presets

| Name | What it does |
|---|---|
| `light` | starts in the light palette (the reader's toggle still works) |
| `dark` | starts in the dark palette |
| *(none)* | follows the system, as before |

`modern` and `spectacular` (graph styles) come in a later phase; naming them already is allowed and falls back to the flat style with a warning.

## A theme

```json
{
  "preset": "dark",
  "brand": {
    "name": "Acme feature maps",
    "logo": "assets/logo.svg",
    "favicon": "assets/favicon.png",
    "helpUrl": "https://wiki.acme.example/how-we-use-mapo",
    "helpLabel": "How we use these maps"
  },
  "fonts": { "ui": "Inter, system-ui, sans-serif", "mono": "JetBrains Mono, monospace" },
  "colors": {
    "light": { "accent": "#0b6bcb", "modified": "#d97706", "warn": "#b45309", "dimensions": { "control_flow": "#0b6bcb" } },
    "dark":  { "accent": "#6bb0ff", "bg": "#0b0f14" }
  },
  "syntax": { "light": { "keyword": "#b3261e" } },
  "graph": { "style": "flat" }
}
```

A palette lists only what it changes; the rest comes from the layer below. Colours are `#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb()`,
`rgba()`, `hsl()` or `hsla()`. Names that Mapo does not know are reported by `mapo validate`.

### Colour tokens (`colors.light`, `colors.dark`)

| Token | Used for |
|---|---|
| `bg`, `panel`, `panel2`, `line` | page, panels, raised areas, borders |
| `text`, `muted` | main and secondary text |
| `accent`, `accentSoft` | selection, links, buttons; a soft background for them |
| `new`, `modified`, `deleted`, `missing`, `untouched`, `unbuilt` | the status stripe of a component (`missing` = path not found; follows `deleted` unless set) |
| `question`, `risk`, `ok`, `warn` | question and risk badges, drift labels, tags |
| `dimensions` | edge colours by vocabulary id, for example `control_flow` |

Every status and signal has its own token, so "deleted" and "risk" can be two different reds, "modified" and "warn" two different
oranges. Readers learn the colours, so a map that changes them should say so on its help page.

### Syntax tokens (`syntax.light`, `syntax.dark`)

`keyword`, `string`, `comment`, `number`, `function`, `type`, `variable`, `attribute`.

### Brand

| Setting | Effect |
|---|---|
| `name` | small label above the title; the tab title becomes `<feature> · <name>` |
| `logo` | replaces the `◈`. An image file (svg, png, jpg, webp, gif, ico; at most 128 KB; path relative to the file that names it) or a text of up to 4 characters |
| `favicon` | tab icon; defaults to the logo when that is an image, else a built-in mark |
| `helpUrl`, `helpLabel` | a link to **your own** instructions for using these maps, next to the credit line. `http` or `https` only |

Images are embedded in the page as `data:` URIs, so it stays one file that works offline. An SVG is only ever used as an image;
one that contains script is refused.

**"Powered by Mapo"** is shown at the foot of the left panel on every page. Its wording and link are not settings.

### `graph`

`style` (`flat`), `motion` (`auto`, `off`), `depth` (0 to 100), `picker` (`true`, `false`). Only the flat style is drawn in this
version; the others are accepted so that a theme written for a later version does not break.

## `theme.css`

Appended after the built-in styles for anything the tokens cannot say. It is **not a stable interface**: class names in the
viewer can change between versions. Treat it like a build script of your own.

It is scanned, and refused with its line number if it contains `@import`, `image-set()`, `expression()`, a `url()` that is not a
`data:` URI, a backslash escape, `</style`, `<!--` or `<script`: a map never fetches anything and a theme cannot run code.

## Checks (`mapo validate`)

- unknown settings (typos), invalid values, unknown dimension ids, a preset that does not exist, images that are too big or not images;
- contrast of text, muted text, accent and every status and signal colour against the panel, for each palette the theme changes
  (4.5:1 for text, 3:1 for accent and signals), as warnings; `--strict` turns warnings into errors. Colours that cannot be worked out
  (transparent ones) are reported as "not checked".

`mapo build` prints the same problems as warnings, ignores the invalid settings and builds the page.
