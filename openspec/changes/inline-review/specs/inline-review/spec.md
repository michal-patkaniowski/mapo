## ADDED Requirements

### Requirement: Commit diffs are viewable inside the tool
The viewer SHALL show, for every commit of the feature, its message, its files and the diff of each file, without
requiring network access or a login.

#### Scenario: Reader opens a feature commit
- **WHEN** the reader selects a commit in the Commits tab or in a component's history
- **THEN** the commit's message, file list and per-file diffs are shown in the detail panel

### Requirement: Component code is viewable with feature attribution
The viewer SHALL show a component's source (its class or function, or the start of its file) and SHALL mark the lines
whose last change belongs to a commit of the feature.

#### Scenario: Reader opens a modified function
- **WHEN** the reader opens the Code view of a function the feature modified
- **THEN** its source is shown with line numbers, and lines last changed by feature commits are marked

### Requirement: Local-only commits are identified
The viewer SHALL label commits that are not reachable from any remote-tracking branch.

#### Scenario: Unpushed work
- **WHEN** a feature commit exists only in the local repository
- **THEN** it is labelled "local only"

#### Scenario: No remote configured
- **WHEN** the repository has no remote-tracking branches
- **THEN** no commit is labelled, because pushed state is unknown

### Requirement: Embedded content is capped and truncation is visible
The tool SHALL cap the size of embedded diffs and source and SHALL show when something was cut.

#### Scenario: Large diff
- **WHEN** a file's diff exceeds the configured cap
- **THEN** the viewer shows the first part and states how many lines were omitted

### Requirement: The detail panel is resizable by dragging
The viewer SHALL let the reader resize the detail panel by dragging its left edge, SHALL remember the width, and SHALL
offer line wrapping so long lines can be read without horizontal scrolling.

#### Scenario: Reader widens the panel to read code
- **WHEN** the reader drags the edge between the graph and the detail panel to the left
- **THEN** the panel grows, the graph shrinks, and the width is restored the next time the page is opened

#### Scenario: Keyboard use
- **WHEN** the edge has focus and the reader presses the left or right arrow key
- **THEN** the panel width changes in steps

### Requirement: Code and diffs are syntax highlighted
The viewer SHALL colour keywords, strings, comments, numbers and types in source and diffs according to the file type,
without network access or third-party libraries, and SHALL never change the text it displays.

#### Scenario: Known file type
- **WHEN** a TypeScript or PHP source file is shown
- **THEN** its keywords, strings and comments are coloured

#### Scenario: Unknown file type
- **WHEN** a file with an unrecognised extension is shown
- **THEN** it is shown as plain text

### Requirement: Spec excerpts are shown as formatted text
The viewer SHALL render the spec text it embeds (headings, lists, task checkboxes, emphasis, inline and fenced code,
quotes, tables, links) instead of showing raw markdown, SHALL show excerpts of non-markdown files as highlighted code,
and SHALL never execute or inject markup found in a spec.

#### Scenario: Markdown excerpt
- **WHEN** a component's spec reference points at a section of a markdown file
- **THEN** the excerpt is shown with its headings, lists and emphasis formatted

#### Scenario: Hostile content
- **WHEN** a spec contains HTML, a `javascript:` link or an image tag
- **THEN** the HTML is shown as text and the link is not clickable

#### Scenario: Source file reference
- **WHEN** a reference points at a source file instead of a document
- **THEN** the excerpt is shown as syntax-highlighted code
