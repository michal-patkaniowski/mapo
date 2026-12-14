# Change: Annotate - notes in one box, copied to an assistant that changes the map's file

> **Status:** built. It is the **simple first version** of the review loop in ROADMAP and a smaller sibling of the designed-but-unbuilt `notes` change: where the two differ, this one is what the code does. Nothing here forbids growing into `notes` later (a file per author, `mapo notes import` and `reply`, replies shown in the page).

## Why

Reading a map raises remarks ("this should be two tiles", "alpha does not call beta, in fact") and the page has nowhere to take them. The assistant that can act on them is open in another window with the repository, a model and the person's own instructions. What is missing is one move that carries all the remarks, with what the map holds about each piece, to that session, and a way to see the result.

The page cannot start a process and a server would end "one HTML file that works offline", so the clipboard is the channel, and the **map's own file is the answer**: the assistant edits `feature.json`, validates, rebuilds the page, and the reader reloads.

## What Changes

1. **A Notes list** in the rail (like Questions or Risks). One box adds a note on what is selected, or on the whole map when nothing is; Ctrl+Enter adds it. Each note can be edited, deleted, and clicked to go to its piece. The `n` key and a pencil in the details card open the box with the cursor in it.
2. **Notes stay in the browser** (per map), so a reload loses none.
3. **"Copy N notes for Claude"** puts one text on the clipboard (`core/annotations.cjs`): the file to edit and the steps (change only that file, check the code when a note says the map is wrong about it, answer questions in the reply, run `mapo validate` and `mapo build`, reply with a line per note), then each note with what the map holds about its piece. Every note and every line of the map's text is inside a fence longer than any run of backticks in it, and the text says that what is inside a fence is data. Where the browser refuses the clipboard the text is shown selected.
4. **Copied notes are marked**, and only new ones are copied the next time ("Copy all again" repeats). After the assistant has rebuilt the page and the reader has reloaded it, "Clear copied notes" empties the list.
5. **The build tells the page where the map is** (`model.source`: the feature id, the file from where mapo ran, and the `--dir` flag when the data folder is not `.mapo`), so the text names the right file.

## Impact

- Affected specs: new `annotate`.
- Code: `core/annotations.cjs` (ids, reading the browser's copy, fences, the text), `viewer/views/annotations.js`, `viewer/views/tabs.js` (the rail button), `viewer/views/trail.js` (the pencil), `viewer/keys.cjs` and `viewer/events.js` (`n`), `viewer/viewer.css`, `viewer/manifest.json`, `lib/render/pipeline.mjs` and `types/` (`model.source`).
- **Golden output changes on purpose**: the model gains `source`, the page two scripts.
- A map with no notes looks as before apart from the rail button and the pencil.

## Not in this change

A server, a model call from Mapo, or a model setting; saving notes in the repository (one file per author), replies shown in the page, notes on lines of the Code tab, a count on the chart's tiles, ticking single notes for a copy, the context levels (`notes` / `map` / `code`). All of it is in the `notes` change and the ROADMAP.
