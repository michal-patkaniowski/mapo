# Change: Markdown files are formatted in the Code tab

## Why

Spec excerpts are rendered as markdown, but the Code tab of a component shows every file as source. A component whose file is
`README.md` or a spec document therefore appears as plain text with `#`, `**` and pipes, even though the viewer already has a
markdown renderer. The Code tab is the place where a reader decides "did this change do what the design said", and for
documentation components that means reading the document, not its markup.

## What Changes

- For a markdown file the Code tab shows the formatted document by default, with a toggle to the line-by-line source.
- The source view is the one that exists today: line numbers, blame marks, who last changed which lines.
- The formatted view keeps the blame information at block level: a block (heading, paragraph, list, table, code fence) that
  contains a line changed by the feature's commits gets the same accent bar as in the source view, and the bar opens the commit.
- The markdown parser records, for each top-level block, the lines it came from, so the viewer can do this mapping.
- All other file types are unchanged.

## Impact

- Affected specs: `code-markdown` (new capability).
- Affected code: `viewer/markdown.cjs` (line range on top-level blocks), `viewer/viewer.js` (`codeView`), `viewer/viewer.css`, tests, README.
- No change to the data model or the CLI.
