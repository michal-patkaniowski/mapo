## Context

A map is one HTML file, built with its data inside. The chart is one `<svg id="graph">` drawn in the browser by `viewer/views/graph.js` from a pure scene (`viewer/scene.cjs`); its look comes from the page's CSS and `var(--…)` colours, so a copy of the SVG taken out of the page loses it. The widths of the boxes are measured with the page's own font, so only the browser that draws the page knows the real size. Mapo's code has no runtime dependency, the CLI never starts a browser today, and the layers rule says a service gets what it needs as a port. The e2e config already reads `MAPO_BROWSER` as the browser to use.

## Goals / Non-Goals

- Goals: the same picture from a button and from a command; a picture for a spec that is made again when the code moves; nothing to install beyond a browser the machine already has; the picture says when it was made.
- Non-Goals: a second renderer in Node; a picture of the whole page or of the 3D style; the same pixels on every machine; PDF.

## Decisions

### One drawing: the page makes the picture
`exportImage(request)` is in the page and returns `{ svg, png?, width, height }`. The button calls it with the menu's choices. The command opens the page with the request in its address and reads what the page writes. A renderer in Node was rejected: it would copy `graph.js` and the graph styles, drift from them, and still could not measure text, so boxes would differ from the page's.

### What is drawn
Always `#graph`, the flat chart, even when the immersive style is on (that style only hides `#graph`, so a hidden element has no size to read: the export shows it off-screen for a moment, or draws the scene again on a detached element; which one is decided when building, and the test is that the picture is the same with every style). The **resting state**: selection, hover, dimming, the flow highlight and the filters are off, so two pictures of one map are the same. With `select` or `flow` the page applies that one selection first, through the same action the reader uses. The button's menu has a checkbox "as on screen (selection, filters)", **on by default** since the button acts on what is on the screen: the picture then keeps the selection and what is lit with it, the open flow, and the edge kinds and statuses the reader switched off (those are left out of the picture and its legend). Unticked, the picture is the whole map at rest. The command has no screen: `select`, `flow` and `edges` (the kinds of edge to show; the others are switched off as a reader does in the legend above the chart) make the picture "as on screen" for that choice.

**The legend**: under the chart, three rows (Edges, Colours, Marks) with a sample and a word for each thing the picture shows: the kinds of edge (and "dashed: planned, not built"), the status colours of the boxes, and the marks (open question, risk, how much the feature wrote, linked test or none, advice on the shape, drift). Only what is in the picture is listed, so an edge kind the reader switched off is not. The text is measured in the page; where each item goes is `layoutLegend` in `core/image.cjs`. `legend: false` leaves it out.

**Lane titles and other text the page shows in capitals** (`text-transform`) are written in capitals in the SVG, since the property is not carried by the copy.

**The footer**: one line under the legend, in the picture and not in the page: `<title> · code @ <sha8> · Mapo · https://github.com/michal-patkaniowski/mapo`. The code head says what the picture is of; the date of the derived facts is not in it. `exports[].footer: false` turns it off. The picture's height is the chart's plus the footer's.

**`theme`** is the colour scheme only (`light` or `dark`, the page's `data-theme`); the brand and theme files chosen in `config.json` stay as built. (The ROADMAP's `<name>` is dropped.)

### How the SVG is made standalone
1. Clone `#graph` (the real one is not touched); set `xmlns`, `width`, `height` from the scene's size and the viewBox.
2. For each element, write the **computed values of a fixed list of properties** as attributes (fill, stroke, stroke-width, stroke-dasharray, opacity, font-family, font-size, font-weight, text-anchor, filter, marker, display and the like); the list is in `core/image.cjs` and is unit tested. `var(--x)` and `color-mix()` are already resolved in a computed value, which is the point of doing it this way instead of copying the stylesheet.
3. Keep the `<title>` texts (accessible text, small). Drop scripts, `tabindex`, event attributes, animation and transition.
4. Add the background (`<rect>` in the page's `--bg`, unless `transparent`) and the footer text.
5. Fonts: the page's `font-family` list is kept; the picture uses whatever the machine has first in that list. Not embedded (see the risks).

### From SVG to PNG
A blob of the SVG is loaded as an image, drawn on a canvas of `width × scale` by `height × scale`, and `toBlob("image/png")` gives the file. A canvas has a size limit (about 16384 a side and a total area, less on phones); `core/image.cjs` lowers the scale to fit and says what it did (`scale 3 lowered to 2: the map is 7200 wide`). No `foreignObject` is used anywhere in the chart, which keeps the canvas from being marked as unreadable in some browsers.

### The button
In `#toolbar`, after the zoom buttons: an icon button "Export image" that opens a small menu (PNG, SVG, Copy image, and under them scale, light or dark, and "as on screen" and the legend). The menu closes on Esc. The toolbar sits above the legend (`z-index`): both have a blur behind them, which makes each its own layer, and the later one would cover the menu. Choices are remembered in the browser like the zoom (`try/catch`). Download uses a link with `download="<feature-id>.png"`. **Copy image** uses the clipboard's image item; where the browser or the address (a page from disk in some browsers) does not allow it, the item is not shown, not broken.

### The command
```
mapo image [id] [--format png|svg] [--out file] [--scale 2] [--theme light|dark] [--transparent]
               [--select <component>] [--flow <id>] [--check] [--browser <path>]
```
1. The command (not the service: a service may not use the render layer) builds the page to a temporary file with `buildPage` and passes its path.
2. **Finding the browser** (`lib/adapters/browser.mjs`): `--browser`, then `MAPO_BROWSER` (a path, or a name such as `chrome`), then `config.json`'s `browser`, then the usual places of Chrome, Edge and Chromium on Windows, macOS and Linux (and the `PATH` names `google-chrome`, `chromium`, `microsoft-edge`). The chosen one is printed. If none is found the error names `MAPO_BROWSER` and says the page's Export button needs no setting.
3. **Running it**: `<browser> --headless=new --disable-gpu --user-data-dir=<temp> --virtual-time-budget=<ms> --dump-dom file:///<page>#mapo-export=<request>`. A **temporary profile is required**: with the reader's own profile a running Chrome takes the request over and the headless one exits with nothing. `--no-sandbox` is added only when asked (`MAPO_BROWSER_ARGS`) or when running as root, as in some CI containers.
4. **The answer**: the page sees the request in its address, draws in the resting state without reading the browser's saved settings (no remembered zoom, style or card places), and writes `<pre id="mapo-export" data-state="done|error">` with the SVG text or the PNG as a data URL; the browser prints the page and exits. The service finds the `<pre>`, checks it, decodes it and writes the file. The output can be large (a PNG as base64), so the command reads it with a large buffer.
5. **Failure is loud**: a browser that exits with an error, prints no `<pre>`, or `data-state="error"` (the page puts the message in it) makes the command fail with that message. A zero-byte or non-PNG result is never written, and an older file at the target is left as it was.

**Plan A works (the spike of 13 Dec, Chrome and Edge on Windows):** with `--virtual-time-budget` `--dump-dom` waits for the image to decode and prints the PNG (a 5200 by 1160 picture is 1.2 MB of text); without it the browser prints before the picture is made, so the budget is not optional. macOS and Linux were not tried. **Plan B, if `--dump-dom` does not wait for the image to load on a platform:** the command first asks the page for the SVG only (no image decoding, so nothing to wait for), then runs the browser a second time with `--screenshot=<file> --window-size=<w>,<h>` on a small page that holds only that SVG. **Plan C** is the DevTools pipe (`--remote-debugging-pipe`), which has no port or WebSocket but is more code. Whichever is chosen, the page's function and the request stay the same.

### `exports` in `feature.json`
```
"exports": [ { "file": "../../openspec/changes/x/map.png", "format": "png", "scale": 2, "theme": "light", "flow": "f-save", "footer": true } ]
```
`file` is relative to the feature's folder, `format` is `png` or `svg` (default: the file's extension), the rest are the command's options. `mapo image` makes every picture listed; `mapo all` does it after the build when the feature has `exports`, and says so; with none listed it does nothing new, so `all` never needs a browser unless a map asks for one. A missing browser in `all` is a warning with the reason, not a failure, so a machine without one still builds the page. **`--check`** compares the time of `feature.json` and `derived.json` with each picture's time and fails with the list of old or missing ones, for a CI step; it starts no browser.

### The spec embeds it
The picture sits next to the spec (`![map](map.png)`). Whether the PNG is committed or only the SVG is the team's choice. The README says a picture holds component names, paths and spec titles, the same disclosure as the page.

### Layers
`core/image.cjs` (pure, no DOM, loaded by the page as `MapoImage`). `viewer/views/export.js` uses it and the DOM. `lib/adapters/browser.mjs` finds and runs a browser, behind a `browser` port (`find`, `run`) in `ports.mjs`, with a fake in `test/fakes.mjs` that returns a canned answer. `lib/services/image.mjs` takes the ports and the page's path. `lib/commands/image.mjs` builds the page and calls the service. The architecture test places every new file.

## Risks / Trade-offs

- **`--dump-dom` and async decoding.** If the browser prints before the PNG is made the answer is empty. Mitigation: the `data-state` marker, the spike, plan B.
- **Fonts differ between machines**, so box widths and pixels differ between the maintainer's machine and a CI container. Accepted for now; the tests check size and structure. A later change can embed a font.
- **Glows and blurs.** Some CSS effects of the themes may not survive SVG-to-canvas in every browser. They fall back to flat and the picture is still correct.
- **No browser on the machine.** The button still works for whoever has the page open; the command says exactly what to set.
- **A very large map.** The scale is lowered to the canvas limit and the command says so; past the limit an SVG is the answer.
- **A stale picture in a spec.** The footer says when it was made, `all` makes it again, `--check` fails CI.

## Open Questions

- Does `--dump-dom` with a virtual-time budget also wait for the image on macOS and Linux? (Windows: yes, see above.)
- The immersive style: show `#graph` off-screen for a moment, or draw the scene again on a detached element? Which keeps the picture the same more simply?
- A picture per flow in one go (`--all-flows`) for a spec that has several flows?
- `exports` sits in `feature.json` (it travels with the map and is about the feature's documents); a machine's wishes (the browser) sit in `config.json`. Revisit if people want a personal list.
