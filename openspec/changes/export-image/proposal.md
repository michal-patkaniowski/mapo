# Change: Export image - a fixed PNG or SVG of the map, from the page and from a command (design only)

> **Status:** designed and built on 13 Dec, except what `tasks.md` leaves open (Mapo's own map has no tiles for it yet; only Windows was tried with Chrome and Edge).
> It is the refinement of the ROADMAP's "A fixed picture of the map" item. The Markdown summary for PR descriptions is a separate item and stays out.

## Why

A map is an interactive page, and a spec, a pull request or a slide cannot hold a page. The reader who wants "the map, as it is now, in this document" takes a screenshot by hand, crops it, and the picture is wrong the day the code moves. Two things are missing: a button in the page that gives the picture at once, and a command that makes the same picture without a person, so a spec can embed a picture that `mapo all` keeps up to date.

There is already one drawing of the chart (a live SVG made in the browser from the model). A second drawing in Node would copy `graph.js` and every graph style and could not measure text. So the picture is made **by the page, in both ways**: the button calls the page's export function, and the command opens the built page in a headless browser and asks the same function.

## What Changes

1. **An Export button in the chart toolbar** (next to zoom) with a small menu: **PNG**, **SVG**, **Copy image**. It exports the whole chart in its resting state, whatever the zoom or the scroll, with a legend (edges, colours, marks) and a footer line (title, code head, where Mapo is).
2. **`mapo image [id]`**: writes the same picture to `<dir>/dist/<id>.png` (or `--format svg`, or `--out`). It needs a browser; Mapo finds an installed Chrome or Edge (`MAPO_BROWSER` first) and runs it headless on the built page. Mapo gets **no new dependency**.
3. **Options shared by both**: `scale` (1, 2, 3; default 2), `theme` (`light` default, or `dark`), `transparent`, `footer`, `legend`, `edges` (only these kinds of edge), `select` (a component) and `flow` (a flow, whose numbered steps are marked). The page's menu has the scale, the colours, the transparent background, the legend and "as on screen" (on by default: the selection, the open flow and what the reader switched off in the legend are in the picture); the command has all of them as flags. `select`, `flow` and `edges` are the command's way to say what a reader does on the screen.
4. **`exports` in `feature.json`**: a list of pictures this map keeps, each with a file, a format and the options. `mapo all` makes them (`mapo image` makes them too), so the picture in a spec follows the code. `mapo image --check` fails when a listed picture is older than the map.
5. **The standalone SVG is a result of its own**: the live chart cloned with its computed styles written on every element, no scripts, no animation. It is also what the PNG is drawn from.

## Impact

- Affected specs: new `export-image`.
- Affected code (when built): `core/image.cjs` (the options, the request in the page's address, the styles to copy, the footer, the size cap, the file name; pure), `viewer/views/export.js` (the button, the menu, the serialiser, the canvas), `viewer/boot.js` (an export request in the address runs it and writes the result into the page), `viewer/viewer.html` and `viewer/viewer.css` (the button), `viewer/manifest.json`, `lib/adapters/browser.mjs` (finds and runs a browser; a new port), `lib/adapters/ports.mjs` and `test/fakes.mjs` (the port), `lib/services/image.mjs` (what to run and how to read the answer), `lib/commands/image.mjs`, `lib/commands/all.mjs`, `lib/commands/args.mjs` (help and flags), `schema/feature.schema.json` and `core/validate.cjs` (`exports`), `test/architecture.json` (the new files placed), `README.md`, `skill/SKILL.md` (one line: the picture for a spec).
- Nothing changes in the model or the golden outputs of the page, apart from the toolbar button. A map with no `exports` is made as before.

## Not in this change

- A picture of the whole page (cards, lists), PDF, and the immersive style's 3D orbs (the picture is always the flat chart).
- Embedding a font so the picture is identical on every machine; a PNG is compared by size and structure in tests, never by bytes.
- A key for the export (`E` can come later, in the key table).
- A Markdown summary for PR descriptions (its own ROADMAP item; it will reuse the picture).
- Playwright as a runtime dependency. It stays a dev dependency used by the browser tests.
