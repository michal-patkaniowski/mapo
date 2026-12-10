## Context

`codematrix refresh` already reads git and writes `derived.json`: feature commits (subject, author, files, line
counts), per-component history lists, and resolved spec excerpts. `codematrix build` inlines that into one HTML
file. The viewer shows commit subjects with a link, and component paths with a link. No code or diff text is stored.

## Goals / Non-Goals

- Goals: read any feature commit's diff and any component's code without leaving the page, offline, logged out,
  including commits that are not pushed.
- Non-Goals: a full code browser; editing; syntax-aware navigation; showing uncommitted working-tree changes (later).

## Decisions

### Snapshot at refresh time, not fetch at view time
`refresh` embeds the text it needs into `derived.json`. The viewer stays a static file that works from `file://`.
Rejected: fetching from the hosting API at view time. It needs a token for private repositories, cannot see
unpushed commits, and breaks offline.

### Two kinds of diff
For the feature's own commits, store the full per-file diff. For a component's history, store the diff scoped to
that component (`git log -L <range> -p` for a symbol, `git log --follow -p` for a file), so a reader sees what
happened to *this* function, not a thousand-line commit. Diffs are capped per file and per commit, and a truncated
diff says so.

### Source with attribution
For each component store its source text at the feature's head revision, and `git blame --porcelain` for the same
lines. The viewer marks lines whose last change belongs to a feature commit. This answers "which lines did the
feature write" without a diff.

### Local-only detection
A commit is "local only" when it is not reachable from any remote-tracking ref (`git rev-list --remotes`). If the
repository has no remotes, the state is unknown and nothing is labelled.

### Own diff renderer
Unified diff lines are coloured by their first character. No library, no syntax highlighting in this change.

## Risks / Trade-offs

- **Size.** Embedded source and diffs make the files megabytes instead of kilobytes. Mitigation: caps, and
  component-scoped diffs instead of whole commits for history.
- **Disclosure.** The built HTML now contains source code and commit messages. Publishing it publishes them.
  Mitigation: documented prominently; `ignore` globs keep configured paths out.
- **Misleading truncation.** A capped diff can hide the interesting part. Mitigation: always show "truncated" with the
  number of omitted lines.
- **Blame on large files.** Mitigation: blame only the embedded range.

## Open Questions

- Should history entries from outside the feature also carry a diff? They are the bulk of the size.
- Syntax highlighting: vendor a small highlighter, or leave plain text?
- Should uncommitted working-tree changes appear as a pseudo-commit for work in progress?
