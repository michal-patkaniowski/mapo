## Context

`refreshFeature` is a pure derivation: it takes a feature object and the repository and returns `derived.json`'s content. `commits.items` is its only
way to know the feature's commits. `mapo refresh` has never written `feature.json`.

## Goals / Non-Goals

- Goals: no hand-copied SHAs for a feature that lives on a branch or follows a message convention; a map that does not change when the branch is merged, squashed or deleted; the file stays readable and reviewable.
- Non-Goals: a model that proposes commits (this is deterministic); `pr: <number>` through `gh` (needs the network and a tool, left for later); removing commits from the list; finding the commits of a squash-merged branch.

## Decisions

### The rule is resolved before the derivation, and its result is written down
The rule is not evaluated at build time or inside `refreshFeature`. `mapo refresh` calls `resolveCommitRule` first, writes what it found into `commits.items`,
and then `refreshFeature` runs on a feature that simply has a longer list. So `refreshFeature` stays pure and every existing test of it is unaffected, and the list in the file is
always the truth about what the map covers.
Why write it down: a range like `main..HEAD` is empty once the branch is merged, a squash merge and a rebase change SHAs, and a deleted branch
is gone. If the rule were only evaluated, the map would lose its commits on the day the pull request merges. Rejected: evaluating the rule on every build and not storing it (the map would change with the repository's state, and "derived" would stop being reproducible from the two files).

### A targeted text edit of feature.json, not a rewrite
`refresh` appends to the array with `lib/jsonedit.mjs`, which finds the array by key path and inserts new elements in the style the file already uses
(one line or several, the same indentation). Re-serialising with `JSON.stringify` would reformat the whole hand-written file and bury the change in a diff.
After the edit the file is parsed again and the item count is checked; if it does not add up, nothing is written and the commits are named in a warning.
Rejected: a separate file for rule-found commits (two lists to reconcile, and a notes field that would live in a different place from its commit).

### What counts as the feature's commit
- `range` is a git revision range as git reads it (`main..HEAD` uses the `HEAD` of the moment, not `commits.head`); `match` is a JavaScript regular expression on the subject. With both, the range filtered by the pattern; with only `match`, the newest 1000 commits before the head (a cap so a pattern cannot scan a whole history).
- Merge commits are skipped: a pull request's merge is not the feature's code.
- A commit whose every file matches the `ignore` list is skipped. The map's own commits and the design documents are not what a map describes, and without this a `main..HEAD` rule would add the commit that adds the map.
- Commits already listed (any spelling of their id) and those in `exclude` are skipped. Nothing is ever removed: a deleted item comes back unless excluded, and after a rebase the old SHAs stay beside the new ones until someone deletes them. Removing automatically was rejected because a squash merge makes the branch's commits unreachable from `main`, and a rule that prunes unreachable commits would empty the map of a merged feature.
- If one run would add more than `limit` (default 200) commits it adds none and warns: a range typed wrongly should not put the whole history in the file.

### New items are only a SHA
The new item is `{ "sha": "<short>" }`, with no note: the page shows the commit's own subject, and a copied subject would only go stale. Notes are for words the commit message does not say, and stay with the person.

## Risks / Trade-offs

- **`refresh` writes a file it did not before.** Mitigation: only `commits.items`, only when the rule found something, in the file's own style, checked after the edit; features without a rule are not touched.
- **Duplicates after a rebase.** Accepted, documented; a warning for list entries that are not reachable from the head is a possible later addition.
- **A rule that matches too much.** Mitigation: the limit, the ignore-only skip, and the printed list of what was added, which is also what `git diff` shows.

## Open Questions

- `pr: <number>` through `gh`, for maps of someone else's pull request in the thin-client set-up.
- Should `refresh` say which listed commits are no longer reachable from the head (after a rebase)?
