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
holds the presets and every option separately. Settings are remembered in the browser and survive a reload.

## Presets

| Preset | What it is |
|---|---|
| `flat` | today's graph |
| `modern` | cards (rounded, soft shadow, quiet lanes) and lively side panels |
| `spectacular` | **everything on** over today's chart: cards, 3D depth and tilt, parallax with the mouse, entrance, flow on the selected component's edges, lights travelling on the edges, glow, floor grid, fly-to, lively panels. The default |
| `immersive` | a different renderer over the same data: orbs instead of boxes in a small 3D space (see below) |

Individual options (depth, layer spacing, parallax, flow, particles, entrance, fly-to, slow orbit, glow, floor, fading far lanes, cards, orbs, panel motion) stay available as separate switches, which is what a theme's `graph` settings would expose.

## Immersive: how it works

The orbs are drawn from the same component data. Their size follows how connected a component is. A long lane wraps into several columns (the immersive look may lay things out its own way; the flat scene is untouched), and the camera fits the whole cluster to the stage at rest.

- **Select an orb** (in the graph, or anything from the left panel): it comes toward you (phase A), then the camera steps back (phase B) and the components it is connected to settle around it: what it depends on on the left, what depends on it on the right, with the connections lit, the type of each written on it, and lights travelling along them. Everything else recedes and fades.
- **Click a connected orb** to move the focus to it. **Escape** sends everything home. Selecting a question, risk, flow or commit lights up and brings forward the components it concerns.
- Drag to pan, wheel to zoom, double-click to reset; the mouse tilts the view a little; a slow orbit when idle; a starfield behind, with parallax.
- Clicks go to the real nodes, so the detail panel, the left panel and the keyboard are the real ones.

## Lively side panels

Staggered arrival of the blocks of the detail panel and of the left panel on every refresh, with a light sweep over the detail panel; code and diff lines reveal one after another; the tab underline draws itself; cards lift on hover and glow when current; the panels slide in at load and the header numbers count up. Off with reduced motion.

## What was learned

- True depth works on SVG only if the lanes are separate layers (CSS 3D does not apply to SVG children). Each layer is scaled so that at rest it projects exactly where the flat map would (0 px difference).
- Layers scaled *up* are not hit-tested correctly by the browser (clicks fell through). Every layer is kept at scale 1 or less. A real mouse click on a tilted node is part of the check.
- **Animating every edge is what costs frames**, not cards, glow or the floor. Dash flow on all 41 edges plus a light on each took the biggest map from 60 to 14 fps. Flow only on the selected component's edges and at most 14 lights: 47 fps, with everything else on.
- Edges stay in one plane in the layered 3D look, so under strong tilt their ends drift a few pixels from the boxes. Fine at moderate tilt, visible at the top of the range.
- Tall maps lose the bottom to perspective in the layered look; the immersive layout (long lanes wrapped into columns) avoids it.
- Drawing orbs with our own projection (SVG elements, repositioned every frame) is cheap for tens of components (26 to 48 fps in headless Chrome on the biggest map). Hundreds would need a canvas.
