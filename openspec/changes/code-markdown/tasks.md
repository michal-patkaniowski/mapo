## 1. Parser
- [x] 1.1 Top-level blocks carry `line` and `end`; tests

## 2. Viewer
- [x] 2.1 Code tab: formatted by default for markdown files, toggle to source
- [x] 2.2 Formatted view: block-level change marks that open the commit
- [x] 2.3 The cut note is shown in both views

## 3. Quality
- [x] 3.1 Checked in a real browser on a markdown component and on a source component
- [x] 3.2 README updated

## 4. Found on the way (not in the design)
- [x] 4.1 Whole-file components lost their blame: the final newline counted as an extra line, so `git blame` was asked for a line past the end and failed silently. Fixed in `refresh`, with a test. Without it the change marks could never show.
