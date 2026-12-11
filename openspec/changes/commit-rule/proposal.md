# Change: A commit rule, so refresh finds the feature's commits itself

## Why

`mapo refresh` builds everything from `commits.items`, a list of SHAs written by hand. A commit that is not in the list does not exist as far
as the map is concerned, so after every new commit someone has to look up its SHA and add it, and forgetting one makes the map quietly
under-report. Which commits belong to a feature is mostly mechanical (the branch, a message convention), so it should not need a person, or an
assistant, at all.

## What Changes

- `commits.rule` in `feature.json`: `range` (a git revision range) and/or `match` (a regular expression for the subject), with `exclude` and `limit`.
- `mapo refresh` resolves the rule first and **writes the commits it found into `commits.items`** in `feature.json`, with a targeted text edit (the file's formatting is kept, hand-written notes are untouched), then continues as before.
- Merge commits are never added; neither are commits that touch only files in the `ignore` list (the map's own commits, the design documents).
- A run that would add more than `limit` commits adds none and warns.
- `validate` checks the rule's shape. The schema, README and the authoring skill describe it.

## Impact

- Affected specs: `commit-rule` (new capability).
- Affected code: new `lib/commits.mjs` (the rule), new `lib/jsonedit.mjs` (the targeted edit), `lib/git.mjs` (a commit log), `lib/validate.mjs`, `bin/mapo.mjs` (`refresh`), `schema/feature.schema.json`, tests, README, `skill/SKILL.md`.
- `refresh` now writes to `feature.json` (only `commits.items`, only when the rule found something). It wrote only `derived.json` before.
- No change to `derived.json`, to the viewer, or to features without a rule.
