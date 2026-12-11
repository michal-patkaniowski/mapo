## Context

`theming` phase 1 left the viewer with three layers: the model (data), the scene (`viewer/scene.cjs`: lanes, positions, edge paths, pure) and the renderer (`renderGraph` in `viewer.js`), which draws the scene as SVG and takes every colour from custom properties. The `graph` settings (`style`, `motion`, `depth`, `picker`) are accepted and validated, but only `flat` is drawn.

The prototypes (`prototypes/graph-styles/`, throwaway) were layered over the real viewer by reading its DOM. They answered the open questions and exposed rules that a design written beforehand would not have contained. This document records the result; where it says "learned", the rule comes from something that broke or measured badly in the prototype.

## Goals / Non-Goals

- Goals: the three styles above; every effect individually switchable; a reader's picker that remembers its choice; styles that cannot break the page, the data or the keyboard; no network, no theme-supplied code.
- Non-Goals: a WebGL or canvas renderer (named as the way forward for very large maps, see below); user-supplied renderers; changing the layout of the flat styles; hundreds-of-components performance for `immersive`.

## Decisions

### Which styles, and what each one is
| Style | What it is |
|---|---|
| `flat` | today's chart. The default of the engine |
| `modern` | the same chart as cards: rounded, soft shadow, quiet lanes, hover and focus feedback; lively side panels |
| `spectacular` | `modern` plus depth and motion over the same chart. The all-in preset |
| `immersive` | orbs instead of boxes, drawn by its own renderer over the same data |

`flat`, `modern` and `spectacular` draw the same scene: the same positions and sizes, only the drawing and the camera differ. `immersive` builds its own layout from the same lanes in the same order (see "Immersive").

### Every effect is a setting; presets are combinations
`spectacular` is not a monolith. Each ingredient is a boolean under `graph.effects`:

| Setting | What it does |
|---|---|
| `cards` | the card look of `modern` |
| `depth` (0 to 100, in `graph`) | how strongly the lanes are layered and the camera tilts |
| `parallax` | the camera follows the mouse |
| `entrance` | lanes arrive from the back, one after another |
| `flow` | light flowing along the connections of the selected component |
| `lights` | small lights travelling along a spread of connections (at most 14) |
| `glow` | the selection and what it concerns glow |
| `floor` | a receding grid and a soft light behind the graph |
| `fade` | far lanes fade |
| `fly` | selecting a component moves the camera to it |
| `panels` | motion in the side panels (see below) |

A preset is only a set of these. `themes/spectacular.json` switches them all on with `depth: 90`; a theme may start from it and turn any off. The picker (below) exposes the same switches, so a reader can mix them.
Rejected: shipping only the presets (the point of the prototypes was that people disagree on which ingredients they like), and a single "intensity" slider (it hides what is being turned up).

### The styles get an interface, not the page
The prototypes found their material by reading the DOM (class names, transforms). That does not survive a refactor. `viewer.js` hands `styles.js` one object:

```
{ scene,                      // from MapoScene: lanes, node positions, size
  components, edges,          // the model's, unchanged
  nodeElement(id), edgeElement(index),   // the flat graph's real elements (they keep the selection classes and the click handlers)
  highlight(),                // { sel, ring, any } as the viewer already computes it
  select(type, id),           // what a click does
  onState(callback),          // called whenever the highlight or a filter changes
  legend: { edgeKindOff(kind) } }
```
The flat graph is always built, because its nodes carry selection, filters and keyboard behaviour; a style that replaces the drawing (`immersive`) hides it and forwards clicks to it. `styles.js` contains no logic about what is selected; it only reads `highlight()`.
Rejected: styles that re-implement selection (it would diverge), and reading classes from the DOM.

### Pure rules apart from drawing
`viewer/style-rules.cjs` holds everything that can be decided without a browser, with unit tests:
- `resolveGraph(themeGraph, readerChoice, env)`: the effective style and effects (below);
- `motionAllowed(...)`: whether anything may move;
- the orb layout (lanes wrapped into columns, positions, lane boxes), the caption line breaking, the emphasis sets (who is in focus, who is a neighbour, who is greyed), the projection used by the orbs.
`styles.js` draws, listens and calls these.

### Resolving what is shown
For every setting the order is: reader's choice (if the picker is on and the value is valid), then the theme, then the built-in default. A stored value that is not valid is ignored. `graph.picker: false` ignores the stored choice completely and hides the picker. The picker offers a style only if it can be drawn here (see the size limit). Reader choices are kept in the browser under one key as a small JSON object, read inside `try`/`catch` so a blocked storage only means the choice is not remembered.

### The picker
A small button (a gear) at the top right of the graph opens a panel: **Style** (flat, modern, spectacular, immersive), **Motion** (on, off), and a collapsed **Details** section with the effects as switches and, when the style is `immersive`, the orb options. It shows only when more than one style can be drawn and `graph.picker` is not false. It does not change the data and the choice survives a reload.
Rejected: a visible dropdown (the prototype's panel was hidden behind the gear at the maintainer's request: it is for trying things, not for every visit), and owner-only choice (decided earlier: the style is partly a taste).

### Motion rules
`motionAllowed` is false, and nothing animates or moves, when: the reader's system asks for reduced motion; the page is printed; `motion` is `off` (theme or picker); or the map has more than 150 components and `motion` is `auto`. With motion off the styles still draw: cards, glow as a static outline, colours; the camera does not move and the orbs do not arrive. Hover and selection feedback in `immersive` still happens, instantly instead of eased.

Animation costs what it repaints. Learned: animating the dash flow on all 41 edges of the largest map and adding a light to each took it from 60 to 14 frames per second, while cards, glow and the floor cost almost nothing. Therefore: `flow` runs only on the edges of what is selected; `lights` are capped at 14 and spread over the edges; nothing else loops except the orbit and the floor.

### Spectacular
- The lanes and their boxes are drawn into separate `<svg>` layers (a background layer and a boxes layer per lane) inside a 3D context; the connections sit in one layer between them. The viewer builds the flat chart as always and exposes its lane elements and nodes through the interface; the style moves them into its layers and, when it stops, asks the viewer to redraw the plain chart. (The first plan was to have `renderGraph` draw into layers directly; moving the viewer's own elements through the interface needed no second drawing path.)
- Every layer is scaled so that it projects to exactly where the flat map would when the camera's tilt is zero (the prototype measured 0 px difference), so the spacing of the layers moves nothing by itself; depth shows through the tilt, which rests at an angle that follows `depth` and which the mouse turns further when `parallax` is on.
- **Learned: a layer scaled up is not hit-tested correctly** (clicks fell through to the camera). So every layer is kept at scale 1 or less: the nearest lane is the middle one and the others sit behind it, never the other way round.
- The connections stay in one plane, so under strong tilt their ends drift a few pixels from the boxes. Accepted, and a reason for `depth` being a setting.
- The camera: pan by dragging the background, zoom with the wheel, double-click to reset, `fly` moves it to a component when one is chosen. The viewer's own zoom buttons keep working.

### Immersive
- **Same data, its own layout.** Components and edges are the model's. The lanes keep their order; each lane is drawn as a glass slab with its title, and a lane with more items than the cell grid allows wraps into further columns, so a map with 30 components is a compact cluster rather than one tall strip (which shrank everything in the first prototype). This is why "same geometry in every style" is amended: it holds for `flat`, `modern` and `spectacular`; `immersive` is allowed its own layout.
- **Nothing moves when you interact.** The first prototype flew the selected orb toward the viewer and arranged its neighbours around it; it was disorienting and hid everything else. The accepted behaviour:
  - hovering an orb enlarges it, keeps the orbs it is connected to in colour (slightly enlarged), turns every other orb grey, and lights its connections, names each by its edge type and sends a few lights along them; the emphasised orbs are painted on top;
  - clicking selects through the real node (so the detail panel, the left panel and the keyboard are the real ones) and the same emphasis stays until Escape or another choice; hovering another orb meanwhile shows that orb's neighbourhood, leaving it returns to the selection;
  - choosing a question, risk, flow or commit emphasises the components it concerns;
  - the orbs only move when the page opens (they arrive from the back, lane by lane), and the camera tilts a little with the mouse, with the orbs keeping their places inside the view.
- **Options** (all remembered, all in the theme): `caption` (`inside` is the default: compact and readable; `below`; `beside` is too small at the zoom a whole map needs), `look` (`glossy` default, `glass`, `flat`), `size` (`uniform` default, or by number of connections: uneven, so not the default), `orbit` (a slow idle sway). The defaults are the maintainer's current picks and can be changed by looking at them in the picker.
- **Size limit.** Orbs are repositioned every frame in JavaScript, which was 26 to 48 frames per second on the 30-component map in headless Chrome. Above 120 components `immersive` is not offered (the picker says why) until a canvas renderer exists. The number is a constant to tune.
Rejected: arranging neighbours around the selected orb (disorienting), orbs sized by connections as the default (uneven field), scattered orbs with captions underneath (cluttered, lost the lanes).

### Keyboard and screen readers
Orbs are focusable buttons with the same label as the flat nodes; Enter or Space selects. **Keyboard focus emphasises exactly as hover does**, so the effect is not a mouse-only feature. The orbs' `svg` is a labelled group. The emphasis uses colour and size and also the connection labels, so it does not rely on colour alone. Greyed orbs keep their captions readable.

### The side panels
Motion in the side panels belongs to `spectacular`, `modern` and `immersive` (setting `effects.panels`):
- when another item is chosen (in the chart or in the left panel), the blocks of the detail panel arrive one after another and a light sweeps over the panel; code and diff lines reveal in turn;
- a change of the panel's own tab (Overview, Code, History) re-renders the same item, so it only fades (a short opacity transition, like the left panel's own);
- the left panel's list animates when its tab changes, not on every selection;
- the tab underline draws itself, cards lift on hover and glow when current, the panels slide in at load, the numbers in "How to read this" count up;
- all of it off under the motion rules above.
How the panel knows "the same item": it compares the heading of the new content with the previous one.
**Learned: animated blocks create their own stacking layers and paint over earlier floated controls.** The close and "Wrap lines" buttons stopped receiving clicks until they were lifted above the content. The header controls of the detail panel must always sit above its animated content; there is a browser check that clicks both in every style.

### The legend
In every style, each legend item carries the colour of the edge kind it switches: a coloured tick and border (and the checkbox's `accent-color` in `flat`, so it is not the browser's blue). Unchecked items grey out. In `modern` and richer styles the items are pills with a soft glow. The legend and the zoom buttons work in `immersive` too (the legend switches the connections the orbs draw).

### Settings, validation and presets
`theme.graph` gains `effects` (the booleans above) and `orbs` (`caption`, `look`, `size`, `orbit`); each value is validated against its allowed set like every other setting, unknown names are reported. `themes/modern.json`, `themes/spectacular.json` and `themes/immersive.json` ship with Mapo (the existing preset mechanism, including a folder file of the same name winning). `validate` warns when a setting does not apply to the chosen style (for example `depth` with `flat`, or `orbs` with a style that is not `immersive`).

### Defaults
The engine's default style stays `flat`: predictable for teams, light on large maps, and what existing maps already show. This repository's own maps are configured with the `spectacular` preset so the project uses what it ships. (The prototypes started in `spectacular`; whether the engine's default should change is an open question below.)

## Risks / Trade-offs

- **The effects look different in other browsers and on weaker machines.** The prototype was checked in headless Chrome only. Mitigation: motion is a setting and a rule, the picker lets a reader turn it off, large maps turn it off by themselves, and the `flat` style is always available.
- **CSS 3D on layered SVG is browser-sensitive.** Mitigation: the hit-testing rule, a browser check that clicks tilted nodes for real, and `depth: 0` as a way out.
- **More code in the viewer.** Mitigation: the pure rules are separate and tested, the styles use an explicit interface, and each step ships on its own.
- **`immersive` redraws everything every frame.** Mitigation: the size limit; a canvas renderer is the named next step, as its own design.
- **Settings multiply.** Mitigation: presets carry the sensible combinations, the picker hides the details until asked, and `validate` reports settings that cannot apply.
- **Browser-only behaviour is verified by scripts that live outside the repository** (the standing `Q-browser-test`). Mitigation: unit tests for every pure rule; the checklist of browser checks is written down in the tasks so it can be turned into a CI test later.

## Migration

None. Without a theme every page is `flat` as before. The prototype branch is not merged; the real implementation is built from this design.

## Open Questions

- Should the engine's default style change from `flat` to `spectacular`? Recommendation: no for the engine, yes for this repository's own maps.
- Should `immersive` get a larger size limit with a cheaper drawing mode (no lights, fewer curve samples) before a canvas renderer exists?
- Do the three orb options stay in the picker's Details for everyone, or only when the theme asks for them?
