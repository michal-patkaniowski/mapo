## 1. Collect (refresh)
- [x] 1.1 Per-file diffs for each feature commit, capped per file and per commit
- [x] 1.2 Component-scoped diffs for history entries (symbol range or file)
- [x] 1.3 Component source and per-line blame, capped
- [x] 1.4 Local-only detection from remote-tracking refs
- [x] 1.5 Caps configurable in `config.json`

## 2. Show (viewer)
- [x] 2.1 Diff renderer
- [x] 2.2 Commit view (message, files, diffs) and a Commits tab
- [x] 2.3 Code view per component with line numbers and feature-line marking
- [x] 2.4 "local only" label
- [x] 2.5 Wide detail panel (a button; replaced by 2.6 after review)
- [x] 2.6 Drag-to-resize detail panel with remembered width, keyboard support and optional line wrapping
- [x] 2.7 Syntax highlighting without dependencies, shared by source and diffs
- [ ] 2.8 Render spec excerpts as formatted markdown (safe: no raw HTML, restricted links) and non-markdown references as highlighted code

## 3. Quality
- [x] 3.1 Tests for diff splitting and capping, blame parsing, local-only detection
- [x] 3.2 README: what is embedded, size, and the disclosure warning

## 4. Later (not in this change)
- [ ] 4.1 Uncommitted working-tree changes
