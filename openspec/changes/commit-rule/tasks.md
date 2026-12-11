## 1. Rule
- [x] 1.1 `lib/commits.mjs`: `resolveCommitRule` (range, match, exclude, limit, merges and ignored-only commits skipped), `commitLog` in `lib/git.mjs`
- [x] 1.2 `lib/jsonedit.mjs`: a targeted append that keeps the file's style, creates `items` when only the rule is there

## 2. Command
- [x] 2.1 `mapo refresh` resolves the rule first, edits `feature.json`, checks the result, prints what was added
- [x] 2.2 `validate` checks the rule; the schema describes it

## 3. Quality
- [x] 3.1 Tests: the edit in several styles and with awkward strings; the rule against real repositories; the command end to end (stable on a second run, notes kept, a merged branch)
- [x] 3.2 README and the authoring skill

## 4. Later (not in this change)
- [ ] 4.1 `pr: <number>` through `gh`
- [ ] 4.2 Say which listed commits are no longer reachable from the head
