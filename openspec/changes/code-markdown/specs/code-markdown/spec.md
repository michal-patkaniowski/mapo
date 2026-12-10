## ADDED Requirements

### Requirement: Markdown files are formatted in the Code tab
The viewer SHALL show a component whose file is markdown (`.md`, `.markdown`, `.mdx`) as a formatted document in the Code tab by
default, and SHALL offer a toggle to the line-by-line source.

#### Scenario: A markdown component
- **WHEN** the reader opens the Code tab of a component whose path ends in `.md`
- **THEN** headings, lists, tables, code fences and emphasis are formatted, and a control switches to the source view

#### Scenario: Other files
- **WHEN** the reader opens the Code tab of a component whose file is not markdown
- **THEN** the source view is shown as before, without a toggle

### Requirement: The source view keeps line numbers and blame
The viewer SHALL show the existing source view, with line numbers and blame marks, when the reader switches a markdown file to
source.

#### Scenario: Switching to source
- **WHEN** the reader chooses source on a markdown component
- **THEN** every embedded line is shown with its number and, if a feature commit last changed it, a mark that opens the commit

### Requirement: The formatted view marks blocks changed by the feature
The viewer SHALL mark, in the formatted view, each top-level block that contains a line last changed by one of the feature's
commits, and SHALL open that commit when the mark is activated.

#### Scenario: A changed paragraph
- **WHEN** a paragraph contains a line last changed by a feature commit
- **THEN** the paragraph carries the accent mark and activating it opens the newest such commit

#### Scenario: An untouched block
- **WHEN** no line of a block was changed by a feature commit
- **THEN** the block carries no mark

### Requirement: Cut documents say so
The viewer SHALL show which lines of the file are embedded, in both views, when the file is cut.

#### Scenario: A long document
- **WHEN** the file is longer than the embedded limit
- **THEN** the note above the document states the range shown and the total, and the formatted view renders only those lines
