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
| `modern` | the default style (palette follows the system) |
| `spectacular` | the same as `modern` (kept so existing configs work) |
| `immersive` | the orbs style with its glow, arrival and lively panels |
| *(none)* | follows the system, as before |

`modern` sets the graph style to `modern` (see `graph` below). `immersive` is the orbs style. Naming a style that a version of Mapo cannot draw is allowed and falls back to the modern style with a warning.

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
  "graph": { "style": "modern" }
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

**"Powered by Mapo"** is shown in the top bar on every page. Its wording and link are not settings.

### `graph`: how the graph is drawn

```json
"graph": {
  "style": "modern",
  "motion": "auto",
  "picker": true,
  "effects": { "lights": false },
  "orbs": { "caption": "below", "look": "quiet", "size": "uniform", "orbit": true }
}
```

**Styles** (`style`):

| Style | What it is | Available |
|---|---|---|
| `modern` | the chart as cards, with a soft shadow, quieter lanes, coloured pill legend, and the effects below; the default | yes |
| `immersive` | components as orbs in a small 3D space; nothing moves when you interact (see below) | yes |

A style this version cannot draw yet is accepted (so a theme written for a later version does not break) and the modern style is used, with a warning from `validate`.

**Older names.** `spectacular` is now `modern` (its 3D camera is gone; every other effect is `modern`'s). `flat` is `modern` with every effect off, which is how it looked; both still work in a theme and in a reader's stored choice, and `mapo validate` says what they mean now. The settings of the camera (`depth`, and the effects `parallax`, `fade` and `fly`) and the orbs' `floor` effect are accepted and ignored, with a warning.

**Effects** (`effects`): every effect is a switch of its own. `modern` turns on `cards`, `entrance`, `flow`, `lights`, `glow` and `panels` by itself; a theme or the reader can set each one on or off.

| Effect | What it does |
|---|---|
| `cards` | components drawn as cards |
| `panels` | the rail and the cards respond: the blocks of the details card arrive one after another with a light sweep (a change of the card's own tab only fades), code lines reveal in turn, the tab underline draws itself, cards in a list lift on hover, the rail slides in at load and a card slides in when it opens |
| `glow` | the selection and what it concerns glow (in `immersive`: a halo around the emphasised orbs) |
| `entrance` | the lanes arrive one after another, the boxes a little after their lane, then the connections fade in (also in `immersive`: the orbs) |
| `flow` | light flows along the connections of the selected component (only those: animating every connection costs the frame rate) |
| `lights` | small lights travel along a spread of the connections, at most 14 |

The glow is white on a dark page and black on a light one (`--glow`, a custom property a `theme.css` may set), never blue: blue is the colour of control flow.

**The chart** has no scrollbars: drag it to move it, turn the wheel (or pinch on a trackpad) to zoom about the pointer; the toolbar's buttons work as before. Where the reader left it is remembered per map.

**Immersive** (`style: "immersive"`): the components are orbs in a small 3D space instead of boxes, drawn from the same data and in the same lane order. Each component is a quiet disc: a tinted fill with a ring in its status colour, the kind's glyph in it, the name below it, and the chart's own marks (the circle with `?` and the triangle with `!`, with a count above one) for what is open on it. Each lane is a faint slab with its title (a long lane wraps into several columns), and the mouse tilts the view a little.

Nothing moves when you interact. Hover an orb, or give it keyboard focus: it grows well beyond the others and opens a **card** beside it with what the chart's box says (the line under the name, how much the feature wrote, whether it has a linked test, how it differs from the design, how many questions and risks are open, where its code is); the orbs it is connected to keep their colour, every other orb turns grey (but stays readable), and its connections light up and are named by their type (`calls`, `reads`, ...). Choose it (click, or Enter on the keyboard) and the same emphasis stays until you clear the selection with Escape; hovering another orb meanwhile shows that orb's neighbourhood, and leaving it returns to the selection. Choosing a question, risk, flow or commit emphasises the components it concerns. The orbs only move when the page opens, when they arrive from the back. The legend and the toolbar's zoom buttons work as usual.

Options (`orbs`, all also in the picker's Details; changing one redraws the orbs):

| Option | Values | Notes |
|---|---|---|
| `caption` | `below` (default), `inside`, `beside` | `below` breaks a name into up to two short lines at camelCase, dots and dashes; `inside` puts up to three in the disc; `beside` is too small at the zoom a whole map needs |
| `look` | `quiet` (default), `solid` | a tinted disc with a ring, or a plain coloured disc. `glossy` and `glass` (older names) mean `quiet`, `flat` means `solid` |
| `size` | `uniform` (default), `connections` | by connections gives more connected components larger orbs; uneven, so not the default |
| `orbit` | `true` (default), `false` | a slow idle sway of the view; always off when nothing may move |

The `immersive` style is not offered for a map with more than **120 components**: orbs are repositioned in the browser every frame, and a canvas renderer for big maps is a later step. `mapo validate` and `mapo build` warn, the page is drawn in the chart's own style, and the picker says why.

**Motion** (`motion`): `auto` or `off`. Nothing animates or moves the camera when the reader's system asks for reduced motion, when printing, when `motion` is `off`, or, on `auto`, when the map has more than 150 components. Effects that are only motion are then off; the rest still draw.

**Picker** (`picker`): when `true` (the default) the **Settings** panel (the gear in the top bar) has a Graph style section where the reader chooses the style and motion and, under Details, each effect. The choice is remembered in the browser (key `mapo-graph-style`), wins over the theme for each setting it covers, and "Use the map's own settings" removes it. A stored value that is not valid is ignored; if the browser refuses storage the picker still works for the visit. With `picker: false` Settings has no Graph style section (it still holds the reading options and the key list) and a stored choice is not applied.

**Legend**: in every style each legend item carries the colour of the edge kind it switches (the checkbox included), so none shows the browser's default blue.

Settings that cannot apply (`orbs` outside `immersive`, the removed `depth`, `parallax`, `fade`, `fly` and `floor`) are reported by `mapo validate` and ignored.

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
