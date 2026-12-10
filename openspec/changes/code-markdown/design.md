## Context

`codeView` in `viewer/viewer.js` takes `component.derived.source` (lines, blame index per line, commit table) and draws one row
per line, highlighted by `highlight.cjs` when the extension is known. Markdown has no highlighter language, so it shows as
plain rows. The same file already has `excerptContent`, which formats a spec excerpt with `markdown.cjs`, so the renderer is
available; only the Code tab does not use it.

## Goals / Non-Goals

- Goals: a markdown component reads as a document in the Code tab; the "changed by this feature" information is not lost; the
  raw lines with blame stay one click away.
- Non-Goals: rendering images, reference links or HTML (the parser does not support them and says so); rendering markdown inside
  other file types (comments in source files); editing.

## Decisions

### Formatted by default, with a toggle to source
The spec excerpt view already starts formatted with a `raw` toggle, so the Code tab does the same for consistency. The toggle
choice is remembered for the session only (a variable on the page), not stored in the browser, because it is a per-file habit
rather than a preference.
Rejected: showing both side by side (the detail panel is narrow), and formatting only on request (the reported problem is that
the default looks broken).

### Keep blame at block level in the formatted view
Per-line marks make no sense on rendered text, but "what changed in this document" is exactly what the reader wants. The parser
reports each top-level block's first and last source line; a block that contains any line from the feature's commits gets the
accent bar, and clicking it opens the newest feature commit among its lines.
Rejected: dropping blame in the formatted view (the reader would have to switch to source to answer the main question), and
nested blocks (list items, quote content) getting their own bars (the added precision is small and it needs line tracking
inside every nested parser).

### Line ranges come from the parser, not from re-scanning
`parseBlocks` already walks the lines with an index; recording `line` (zero-based start) and `end` (exclusive) on each top-level
block costs nothing and keeps one source of truth. The extra fields are ignored by everything that does not need them.

### Partial files
The embedded source can be cut (`maxSourceLines`) or be a region. The formatted view renders the embedded lines only and shows
the same "lines a–b of n" note as the source view, so a cut document is visibly cut.

## Risks / Trade-offs

- **A cut can split a block** (a table or a code fence cut in the middle). Mitigation: the parser treats an unclosed fence as
  running to the end, which is the correct reading of a cut; the note says the file is cut.
- **Markdown the parser does not support** (images, reference links, setext headings) shows as text in the formatted view.
  Mitigation: the toggle to source; the limits are documented in the parser header and the README.

## Open Questions

- Should the choice between formatted and source be remembered across visits?
