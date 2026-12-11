## Context

The viewer's look is a set of CSS custom properties on `:root` (`--bg`, `--panel`, `--accent`, the status colours, the syntax
colours, `--font`, `--mono`), defined three times: light, dark by system preference, and dark by the reader's toggle
(`data-theme`). Branding is hard-wired: the `◈` glyph in `viewer.html`, the feature title in `<h1>` and `<title>`, no favicon.
`build.mjs` fills a few placeholders (`/*__CSS__*/`, `<!--__TITLE__-->`) and inlines every script, so the output is one file.

The graph is already two functions in `viewer.js`: `layout()` computes lanes and positions, `renderGraph()` builds the SVG.
Five colour literals are still written in the viewer's script (the two badge colours, a few fallbacks). Edge colours come from
the **vocabulary** (`dimensions[].color`), which is data-side and extensible per repository (`vocabulary.json`).

So there are already two extension surfaces. The vocabulary says **what exists** (which dimensions, kinds, edge types, with a
default colour or glyph as a hint). A theme will say **how it looks**. This change makes that boundary explicit and keeps it.

## Goals / Non-Goals

- Goals: restyle a whole data folder with a few lines of JSON; standard themes to choose from; a way for a theme to change how
  the graph is drawn (cards, animation, depth) without touching the data model; an escape hatch for the rest; per-feature
  override; safe by construction (a theme cannot add script, cannot make the page fetch, cannot break the page); readable by
  default (warn about low contrast); still one file that works offline.
- Non-Goals: a theme editor or gallery; changing the arrangement of panels or the order of tabs; user-supplied JavaScript in
  a theme; changing what the map contains (hiding, renaming or reordering components, changing statuses or counts);
  localising text; changing or removing the powered-by line.

## Decisions

### Two layers that do not know about each other: data and display
```
feature.json + derived.json + vocabulary --buildModel--> model (M)        data side; theme-independent
model --buildScene--> scene {lanes, nodes{x,y,w,h}, edges{path}}           pure, no DOM, no colours
scene + theme --render--> SVG + CSS                                        display side; data-independent
```
- The **model** is what is embedded today. A theme never reaches it: a test builds the same map with three different themes
  and requires the embedded model to be byte-identical.
- The **scene** is the geometry of the graph, computed by a pure function in `viewer/scene.cjs` (the current `layout()` and
  `edgePath()`, moved), with unit tests. It knows nothing about colours, fonts or animation. A future alternative layout would
  be another scene builder, not a theme.
- The **renderer** turns a scene into SVG nodes. It gets its look only from CSS custom properties and a `data-graph` attribute
  on the root, so a theme and the style CSS are the same mechanism.
- The data side stays customisable through the vocabulary (what kinds, dimensions and edge types exist); the display side
  through the theme. Changing one never requires touching the other.
Rejected: letting themes carry their own layout or hide elements (that makes two maps of the same feature disagree about
what is in them), and a theme-aware model (the data would then depend on who built the page).

### Tokens in JSON first, a CSS file for the rest
Tokens are the supported, documented, validated surface: names are stable, values are checked, contrast can be computed.
`theme.css` exists for what tokens cannot say. It is appended after the built-in styles and is **not** a stable interface:
selectors in `viewer.css` may change between versions.
Rejected: CSS only (no validation, no contrast check, every theme depends on internal class names), and JSON only (the first
request it does not cover becomes a feature request).

### Presets are theme files, shipped with Mapo
A preset is an ordinary theme object in a JSON file. Mapo ships `themes/light.json`, `themes/dark.json`, then
`themes/modern.json` and `themes/spectacular.json`. A theme chooses one with `"preset": "modern"` and overrides on top. The
built-in presets are the worked examples of the format, so there is no separate "starter command". A data folder may add
presets as `<data folder>/themes/<name>.json` so a company can keep one house style and reuse it from several folders. If a
folder file has the same name as a shipped preset, the folder file wins, without a warning: whoever changes a preset locally gets
a map that differs from the original, and that shows. `validate` states where each preset came from ("modern: data folder").
Names are lowercase letters, digits and hyphens, so a name can never be a path.
- With no preset, the page behaves as today: the built-in light and dark palettes, following the system, with the toggle.
- `light` and `dark` pin the starting palette (the toggle still works). They use the plain graph style.
- `modern` and `spectacular` come with both palettes and a graph style.
Rejected: presets as code (they could then run code), and presets only inside the package (no way to share a house style).

### One theme per data folder, optional override per feature
The folder's `config.json` holds `theme`, which applies to every map built from that folder. A feature may carry its own
`theme` (in `feature.json`) and `theme.css` (next to it). Layers, lowest first, later wins: built-in defaults, folder preset,
folder tokens, folder `theme.css`, feature preset, feature tokens, feature `theme.css`. Tokens merge key by key, so a feature
that sets only `accent` keeps everything else from the folder. A feature that names a different preset replaces whatever the
folder's preset set, and the feature's own tokens still go on top.
Rejected: a theme per build flag (maps would look different depending on who built them) and a single global theme with no
override (the one client-facing map would need a separate data folder).

### Public token set, camelCase in JSON, custom properties in CSS
```json
"theme": {
  "preset": "modern",
  "brand":  { "name": "Acme maps", "logo": "assets/logo.svg", "favicon": "assets/favicon.png",
              "helpUrl": "https://wiki.acme.example/how-we-use-mapo", "helpLabel": "How we use these maps" },
  "fonts":  { "ui": "Inter, system-ui, sans-serif", "mono": "JetBrains Mono, monospace" },
  "colors": {
    "light": { "accent": "#0b6bcb", "bg": "#ffffff", "modified": "#d97706", "warn": "#b45309",
               "dimensions": { "control_flow": "#0b6bcb" } },
    "dark":  { "accent": "#6bb0ff", "bg": "#0b0f14" }
  },
  "syntax": { "light": { "keyword": "#b3261e" }, "dark": { "keyword": "#ff8a80" } },
  "graph":  { "style": "spectacular", "motion": "auto", "depth": 40 }
}
```
- **Colour tokens**: `bg`, `panel`, `panel2`, `line`, `text`, `muted`, `accent`, `accentSoft`, and the status and signal colours
  `new`, `modified`, `deleted`, `missing`, `untouched`, `unbuilt`, `question`, `risk`, `ok`, `warn`. Every status and signal
  has its own token, so "deleted" can be a red and "risk" a different red, and "modified" an orange next to a "warn" amber.
  `missing` (path not found at head) used to share the `deleted` colour and gets its own token with the same default.
- **`dimensions`**: colours of edge dimensions by vocabulary id. The vocabulary supplies a default; the theme overrides it
  without editing data files. An id that is not in the vocabulary is reported.
- **Syntax tokens**: `keyword`, `string`, `comment`, `number`, `function`, `type`, `variable`, `attribute`.
- Each token maps to the custom property of the same name in kebab case (`accentSoft` to `--accent-soft`, `question` to
  `--q`). A palette lists only what it changes; the rest comes from the layer below. Unknown tokens are reported, not ignored.
- Changing the status colours is allowed, because teams need different shades (colour-blind readers, a house palette). The
  docs say that readers learn the colours, so a map that changes them should say so in its help page.
Rejected: exposing the real custom property names (`--q`, `--tk-k`) as the public API; they are short internal names.

### Graph style and motion are parameters, not code
`graph.style`: `flat` (today, and the default), `modern`, `spectacular`. `graph.motion`: `auto` (animate when the style has
animation, the reader's system does not ask for reduced motion, and the map is not large) or `off`. `graph.depth`: 0 to 100, how
strongly a style that supports depth tilts and layers the lanes; styles without depth ignore it, with a warning in `validate`.
`graph.picker`: `true` (default) or `false`, whether readers get the picker described below.
- A style is a block of CSS keyed on `data-graph="<style>"`, plus, where needed, a few extra SVG definitions (a gradient, a
  glow filter) that the renderer adds. Nodes, edges, lanes and badges keep their structure and `tabindex`, so keyboard use,
  focus rings, click targets and screen-reader labels are the same in every style.
- `modern`: rounded cards with a soft shadow and a gradient status stripe, quieter lanes, edges that thicken on hover.
- `spectacular`: the immersive style. The aim is animation, depth and a sense of being inside the map: nodes appear lane by
  lane, edges carry a slow flow, the selected node and its neighbours glow, lanes sit at different depths with a perspective that
  follows `depth`, and selecting something can move the view towards it. The **target version is not fixed by this design**: it
  is worked out in phase 2 on real maps, from two or three working prototypes, and then written down as a spec delta before the
  style is finished. The prototypes stay within what a single offline file can do (CSS and SVG, no libraries). If they fall
  short of "immersive", the next step is a canvas or WebGL renderer written in the project, which would be its own design; a
  large inlined 3D library is not assumed.
- Motion is off when the system asks for reduced motion, in print, when `motion` is `off`, and automatically above 150
  components, where animation would cost more than it adds.
- The scene is the same in every style: same positions, same sizes. A style cannot rearrange the graph.
Rejected: user-supplied renderers or scripts (a theme file would then be able to run code in everyone's browser; it can come
later as an explicit, clearly marked trusted option), and separate renderers per style (the same interactions would be
written three times).

### The reader chooses the style; the owner sets the default
The graph style is partly a taste, so the page has a small **picker** in the toolbar: the graph style (`flat`, `modern`,
`spectacular`) and a motion switch (on, off). The owner's `graph.style` and `graph.motion` are the defaults; the reader's choice
is remembered in the browser (`mapo-graph-style`, `mapo-motion`, shared by every map on the same origin like the panel widths)
and wins over the default. A stored value that is not a known style is ignored. The picker has a "use the map's default" entry,
shows only when more than one style is available (so in phase 1 it is hidden), and an owner can switch it off with
`graph.picker: false` for a map that must look one way (a client-facing page). The palette toggle stays as it is.
The reader's picker never changes the data, only the renderer, and respects the same motion rules.
Rejected: owner's choice only (a reader with a slow machine or a dislike of animation could do nothing about it).

### Values are validated, then written by Mapo, never pasted
A colour must be `#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb()`/`rgba()` or `hsl()`/`hsla()` with numeric arguments. A font stack
may contain letters, digits, spaces, commas, hyphens, periods and quotes. Enumerations (`style`, `motion`) accept only their
listed values, `depth` a number from 0 to 100, `helpUrl` an `http(s)` URL (the same rule the markdown renderer uses for
links). Anything else is an error and the value is not used. The generator builds the `<style>` block from validated tokens,
so a value cannot close the block or add a rule.
`theme.css` is raw by nature, so it is scanned instead: `@import`, `url()` that is not a `data:` URI, `expression(`,
`</style`, `<!--` and `<script` are errors. It cannot be made perfectly safe (CSS can restyle a page into misleading shapes),
so it is documented as the owner's own file, like a build script.
Rejected: sanitising by silently dropping bad parts (the result differs from what the author wrote and nobody notices).

### The page stays one file and never fetches
Logo and favicon are read at build time, checked (type among svg, png, jpg, webp, gif, ico; at most 128 KB each) and embedded
as `data:` URIs. An SVG is only ever used as an image (`<img>` and `<link rel="icon">`), where scripts do not run. The logo may
also be a short text glyph (up to 4 characters), which is how the built-in `◈` works. Web fonts are not embedded: a font
stack names fonts the viewer's machine has. This keeps "open the file offline" and the no-network guarantee in the README.
Rejected: remote logo and font URLs (a page that phones home when opened is a privacy change nobody asked for) and embedding
font files (large, licensing; can come later as an explicit option).

### Brand: name, logo, favicon, page title, help link
`brand.name` is shown small above the feature title in the header and, with the feature title, in the browser tab title
(`<feature> · <name>`); with no name the tab title is the feature title as now. `brand.logo` replaces the `◈`. `brand.favicon`
defaults to the logo when that is an image, and to a built-in mark otherwise. `brand.helpUrl` (with an optional `helpLabel`,
default "How to use these maps") adds a link beside the powered-by line, so a team can point readers at its own instructions
for using Mapo.

### "Powered by Mapo" is fixed
A quiet line in the top bar (it was at the foot of the left panel until the `workspace` change let that panel move): "Powered by Mapo", linking to the project, followed by the owner's help link when
there is one. Its wording and target are not configurable, and there is no setting to remove it. The project is MIT licensed,
so anyone can change their own copy of the code and `theme.css` can hide it; the design does not pretend otherwise, it just
does not make that a config option.

### Contrast is checked, not enforced
`mapo validate` computes the WCAG contrast ratio for the pairs that carry text (text on bg and panel, muted on panel, accent
on panel, each status and signal colour on panel) for both palettes of the merged result, and warns below 4.5 (3.0 for accent,
status and signal colours). `hsl()` is converted; anything it cannot parse is reported as "not checked". `--strict` makes the
warnings fail the build. It never rewrites a colour.

### Light and dark keep working
A theme can give either palette or both. The reader's toggle and the system preference choose the palette as before; the
generated CSS repeats the built-in selector structure (`:root`, the dark media query guarded by `:not([data-theme=light])`,
and `:root[data-theme=dark]`) after the built-in rules, so it wins at equal specificity without `!important`.

### Two phases, one change
Phase 1 builds everything that every theme needs and is useful alone: the token set and validation, brand, help link,
`theme.css`, presets `light` and `dark`, the scene/renderer split with the `flat` style, removal of hard-coded colours.
Phase 2 adds `modern` and `spectacular`, the `motion` and `depth` behaviour, the reader's picker, and their presets; it needs
the split from phase 1 and starts with prototypes on real maps, because the target look of `spectacular` is found by trying it. The `graph` parameters are accepted and validated from phase 1 (only `flat` is
available then), so a theme file written for phase 2 does not break in phase 1.

## Risks / Trade-offs

- **Hard-coded colours in the viewer** (the two badge colours and fallbacks in `viewer.js`, edge fallbacks) ignore a theme.
  Mitigation: phase 1 moves each to a token and adds a test that fails if a colour literal appears in the viewer's script
  outside a short allow-list.
- **Splitting the graph code touches the heart of the viewer.** Mitigation: `buildScene` is a move of existing code with tests
  written first against the current output (positions and paths for the existing maps), then the renderer is changed.
- **Fancy styles cost performance and attention.** Mitigation: motion off for reduced-motion, print, large maps, or by
  setting; the plain style stays the default.
- **3D and immersion on SVG may not look or click right, and the target is not yet defined.** Mitigation: prototypes on real
  maps before the style is built, a spec delta once the target is chosen, and the canvas/WebGL route named as the fallback.
- **`theme.css` breaks with updates.** Mitigation: documented as unstable; tokens are the stable surface; the page footer carries
  the Mapo version so a broken theme can be matched to a release.
- **A low-contrast or confusing theme** (for example swapping the meaning of status colours). Mitigation: validation warnings;
  nothing blocks it, because a deliberate choice is allowed.
- **Image size.** Two images of 128 KB add about 340 KB to a page of about 400 KB. Acceptable; the cap is a constant.

## Migration

None. A data folder without a theme renders as today, apart from the powered-by line.

## Open Questions

- What exactly is the target version of `spectacular` (how much 3D, how much camera movement, how much ambient animation)? Decided in phase 2 from prototypes, as agreed, and recorded as a spec delta.
- Should the reader's picker also offer the palette (light, dark, system) in the same place, replacing the current toggle? Left as is for now.
