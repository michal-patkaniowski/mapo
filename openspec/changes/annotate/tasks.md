## 1. Design
- [x] 1.1 Proposal and spec (this change)

## 2. The rules (pure, tested)
- [x] 2.1 `core/annotations.cjs`: the id, the browser's copy read back, the fence, the text (the file, the commands with `--dir`, the notes with what the map holds, a piece that is gone, a hostile note, a name that tries to leave its heading); tested

## 3. The build
- [x] 3.1 `model.source` from `lib/render/pipeline.mjs` and the type; golden output updated on purpose

## 4. The page
- [x] 4.1 The Notes list: rail button with a count, the box, add / edit / delete, the label that follows the selection, go to the piece, "copied" tags
- [x] 4.2 The copy: only new notes, "Copy all again", the cap (60,000 characters), the clipboard with a selected-text fallback, "Clear copied notes"
- [x] 4.3 The pencil in the details card and the `n` key (in the key table, so the legend shows it)
- [x] 4.4 Browser tests: add on two pieces, edit, delete, reload, the text copied, the refused clipboard, clear
- [x] 4.5 Fix: the badges of a note wrap in their own group so the edit and delete buttons never leave the card; a browser test with a very long badge

## 5. Docs
- [x] 5.1 README, ROADMAP, the `notes` change points here
- [x] 5.2 Mapo's own map gets the tiles (`core/annotations`, the notes view) with `refresh`

## 6. Later (see the `notes` change)
- [x] 6.1 Notes saved in the repository, one file per author; replies saved and shown in the page (done in the `threads` change)
- [ ] 6.2 A note on lines of the Code tab; a count on the chart's tiles; ticks; context levels
