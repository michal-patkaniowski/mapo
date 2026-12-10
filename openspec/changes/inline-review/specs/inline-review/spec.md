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
