# Graph style prototypes (phase 2 of `theming`)

Throwaway. These files are not part of Mapo and are not shipped; they exist to find the target look of the `spectacular` and
`modern` graph styles from real maps, as agreed in `openspec/changes/theming/design.md` (task 5.1). Once a target is chosen it is
written down as a change to the `spectacular` requirement, and the real styles are built from that.

## Try it

```
node bin/mapo.mjs build                        # builds .mapo/dist/<id>.html for every map
node prototypes/graph-styles/build.mjs         # writes .mapo/dist/proto/<id>-proto.html
```

Open `.mapo/dist/proto/inline-review-proto.html` (30 components, the biggest) or any other. A panel in the top right of the graph
mixes the effects; the presets are `flat` (today), `calm`, `cinematic`, `max` and `modern` (cards only). Drag to pan, wheel to
zoom, double-click to reset, click a component to fly to it.

## What it does

| Effect | How |
|---|---|
| Depth | Each lane and its boxes are moved into their own `<svg>` layer at a different depth inside a 3D context; the middle lane is nearest. Every layer is scaled so that at rest it projects exactly where the flat map would (measured: 0 px difference); depth shows when the camera moves. |
| Tilt and parallax | The camera tilts by `Tilt` degrees and follows the mouse; nearer lanes slide over farther ones. |
| Entrance | Lanes arrive from the back one after another (Web Animations). |
| Flow and particles | A slow dash flow along every edge; small lights travelling along each real edge (SVG `animateMotion`). |
| Fly-to | Selecting a component (from the graph or the left panel) moves the camera to it. |
| Glow | The selected component and the ones it concerns glow. |
| Floor | A receding grid and a soft light behind the graph. |
| Far lanes fade | Depth cue. |
| Cards | The `modern` look: rounded cards, soft shadow, quieter lanes. |

## What was learned

- True depth works on SVG if the lanes are separate layers. A single SVG cannot have depth inside it (CSS 3D does not apply to SVG children).
- Layers scaled *up* are not hit-tested correctly by the browser (clicks fell through to the camera). Every layer is therefore kept at scale 1 or less. A real mouse click on a tilted node is part of the check.
- Edges stay in one plane, so under strong tilt their ends drift a few pixels from the boxes. Acceptable at calm and cinematic, visible at max.
- Tall maps (30 components in a column of lanes) lose the bottom to perspective; wide or compact maps look best. A camera that follows the reader down the map is the likely answer.
- Heaviest preset (max, particles on 41 edges): 38 fps headless on the biggest map, 47 to 61 on the others.
