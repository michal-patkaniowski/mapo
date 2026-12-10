# Graph style prototypes (phase 2 of `theming`)

Throwaway. These files are not part of Mapo and are not shipped; they exist to find the target look of the graph styles from real
maps, as agreed in `openspec/changes/theming/design.md` (task 5.1). Once a target is chosen it is written down as a change to the
`spectacular` requirement, and the real styles are built from that.

## Try it

```
node bin/mapo.mjs build                        # builds .mapo/dist/<id>.html for every map
node prototypes/graph-styles/build.mjs         # writes .mapo/dist/proto/<id>-proto.html
```

Open `.mapo/dist/proto/inline-review-proto.html` (30 components, the biggest) or any other. A panel in the top right of the graph
holds the presets and every option separately; it is hidden behind a small gear (top right of the graph) and the page starts in `spectacular`. Settings are remembered in the browser and survive a reload.

## Presets

| Preset | What it is |
|---|---|
| `flat` | today's graph |
| `modern` | cards (rounded, soft shadow, quiet lanes) and lively side panels |
| `spectacular` | **everything on** over today's chart: cards, 3D depth and tilt, parallax with the mouse, entrance, flow on the selected component's edges, lights travelling on the edges, glow, floor grid, fly-to, lively panels. The default |
| `immersive` | a different renderer over the same data: orbs instead of boxes in a small 3D space (see below) |

Individual options (depth, layer spacing, parallax, flow, particles, entrance, fly-to, slow orbit, glow, floor, fading far lanes, cards, orbs, panel motion) stay available as separate switches, which is what a theme's `graph` settings would expose.

## Immersive: how it works

Round two, after trying the first version (orbs scattered with captions underneath looked cluttered, and the lane structure was lost):

- **Lanes stay visible** as glass slabs with their titles, in the same order as the flat graph, standing at slightly different depths; long lanes wrap into more columns.
- **Captions are an option**: `inside` the orb (the default: compact and readable, names broken at camelCase, dots and spaces, up to three lines), `below` it, or `beside` it (too small at the zoom a whole map needs).
- **Three looks**: `glossy` balls, `glass` rings, `flat` discs. **Size**: `uniform` (default; sizing by connections made the field uneven) or by connections. Changing an option restarts the mode.

Behaviour (round three: **nothing moves** when you interact; the first version flew the selected orb toward the viewer and re-arranged its neighbours, which was disorienting and hid the rest):

- **Hover an orb**: it grows, the orbs it is connected to stay in colour (slightly enlarged), everything else turns grey, and its connections light up, are named (`calls`, `reads`, ...) and carry travelling lights. The emphasised orbs are painted on top.
- **Click an orb** (or choose anything in the left panel): the same emphasis stays after the pointer leaves, until Escape. Hovering another orb meanwhile shows that orb's neighbourhood; leaving it returns to the selection. Selecting a question, risk, flow or commit emphasises the components it concerns.
- Orbs only ever move when the page opens (they arrive from the back, lane by lane). Drag to pan, wheel to zoom, double-click to reset; the mouse tilts the whole view a little (the orbs keep their places in it); a slow orbit when idle; a starfield behind, with parallax.
- Clicks go to the real nodes, so the detail panel, the left panel and the keyboard are the real ones.

## Lively side panels

When another item is chosen (in the chart or in the left panel) the blocks of the detail panel arrive one after another with a light sweep. A change of the panel's own tab (Overview, Code, History) only fades, the way the left panel already does; code and diff lines reveal one after another; the tab underline draws itself; cards lift on hover and glow when current; the panels slide in at load and the header numbers count up. Off with reduced motion.

## Legend and toolbar

The edge legend becomes a row of pills: each carries the colour of the edge kind it switches (tick, border, glow), greyed when off; status chips glow in their status colour; zoom, search and buttons respond to hover and focus. The legend and the zoom buttons work in the orb mode too.

## What was learned

- Animated blocks create their own stacking layers and paint over earlier floated controls: the close and wrap buttons stopped receiving clicks until they were lifted above the content. The real implementation must keep header controls above animated content.
- The panel animation must follow the *selection*, not every re-render: the detail panel re-renders for a change of its own tab, so it compares the heading to decide whether it is the same thing.
- A checkbox in the browser's own blue says nothing about the colour it controls; the legend sets `accent-color` (and a coloured tick) from the edge colour.

- True depth works on SVG only if the lanes are separate layers (CSS 3D does not apply to SVG children). Each layer is scaled so that at rest it projects exactly where the flat map would (0 px difference).
- Layers scaled *up* are not hit-tested correctly by the browser (clicks fell through). Every layer is kept at scale 1 or less. A real mouse click on a tilted node is part of the check.
- **Animating every edge is what costs frames**, not cards, glow or the floor. Dash flow on all 41 edges plus a light on each took the biggest map from 60 to 14 fps. Flow only on the selected component's edges and at most 14 lights: 47 fps, with everything else on.
- Edges stay in one plane in the layered 3D look, so under strong tilt their ends drift a few pixels from the boxes. Fine at moderate tilt, visible at the top of the range.
- Tall maps lose the bottom to perspective in the layered look; the immersive layout (long lanes wrapped into columns) avoids it.
- Drawing orbs with our own projection (SVG elements, repositioned every frame) is cheap for tens of components (26 to 48 fps in headless Chrome on the biggest map). Hundreds would need a canvas.
