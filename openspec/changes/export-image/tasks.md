## 1. Design
- [x] 1.1 Proposal, design and spec (this change)
- [x] 1.2 **Spike (do first, throw away):** `chrome --headless=new --dump-dom` on a page that draws an SVG on a canvas after an image load and writes the PNG as a data URL into a `<pre>`; on Windows (Edge and Chrome), macOS and Linux. Does it wait, how large an answer prints, does a temporary profile work while the reader's browser is open? The result decides between plan A, B and C of the design

## 2. The rules (pure, tested)
- [x] 2.1 `core/image.cjs`: the options and their defaults, reading and writing the request in the page's address, the list of style properties to copy, the footer text, the scale that fits the canvas, the file name; tested, including a hostile title
- [x] 2.2 `schema/feature.schema.json` and `core/validate.cjs`: `exports` (shape an error, unknown flow or component an error, unknown option a warning)

## 3. The page
- [x] 3.1 `viewer/views/export.js`: the serialiser (clone, computed styles, background, footer, no scripts or animation), the canvas, the download and the clipboard; the resting state and the `select` and `flow` options
- [x] 3.2 The button and its menu in `#toolbar` (`viewer/viewer.html`, `viewer/viewer.css`, remembered choices); listed in `viewer/manifest.json`; "How to read this" mentions it
- [x] 3.3 `viewer/boot.js`: an export request in the address runs the export without the saved settings and writes `#mapo-export` with `data-state`; a plain page does nothing different
- [x] 3.4 The picture is made from `#graph` whatever style is on (the page's chart is kept when a style hides it, so the immersive style gives the flat chart; the flat and the immersive map were exported and looked at)
- [x] 3.5 Browser tests: the button gives a PNG of the right size and a valid SVG; the same with a component selected; a dark page exported light; the SVG has no script and opens by itself; the lowered scale on a wide map

## 4. The command
- [x] 4.1 `lib/adapters/browser.mjs`: find (flag, variable, config, the usual places per system) and run (temporary profile, the arguments, a large output buffer, a timeout); the `browser` port in `ports.mjs` and a fake in `test/fakes.mjs`; the ports test updated
- [x] 4.2 `lib/services/image.mjs`: the arguments, reading `#mapo-export`, checking and decoding, writing only a good result; tested over the fakes (a good answer, an error, no result, a wrong type, an older picture left alone)
- [x] 4.3 `lib/commands/image.mjs`: builds the page to a temporary file, flags, `exports` from the feature, `--check`; `all` makes the exports and only warns when no browser is found; help text in `args.mjs`
- [x] 4.4 `test/architecture.json` places the new files; a test that runs `mapo image` for real when a browser is found and is skipped with the reason when not

## 5. Docs
- [x] 5.1 README: the button, `mapo image`, `exports`, how the browser is found, what a picture discloses
- [x] 5.2 `skill/SKILL.md`: one line, "put the map in the spec with `exports` and `![map](map.png)`"
- [x] 5.3 ROADMAP: the export item is ticked and says what was built
- [ ] 5.4 Mapo's own map (`.mapo/features/mapo`) gets the tiles for it (core `image`, adapter `browser`, service `image`, command `image`, viewer `export`) with `refresh` and a rebuilt picture of itself in `exports`

## 6. Later (not in this change)
- [ ] 6.1 A key for the export (`E`)
- [ ] 6.2 Embed a font so the picture is the same on every machine
- [ ] 6.3 A picture of the whole page; PDF; `--all-flows`
- [ ] 6.4 The Markdown summary for PR descriptions, with the picture in it
