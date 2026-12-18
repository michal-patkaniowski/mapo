# Change: Sync shares the map too

## Why

Sync with the team (the page's button, and `mapo sync`) committed and pushed only the reader's own thread file, and refused when anything else was changed. But the reader's
Claude edits `feature.json` from the page, and a refresh writes `derived.json`; to share the map the reader had to leave Mapo, commit and push by hand. That is the point
of the button: sharing what was done here without leaving.

## What Changes

- Sync commits the **map's own files** of the feature(s) it syncs, `feature.json` and `derived.json`, as one commit `map: <id>`, then the reader's thread file as `threads: <name>` as before, pulls (rebase) and pushes.
- Any **other** changed file still stops it, named, and nothing is committed: the rule that keeps unrelated work out of a sync stays, only the map is part of what is shared.
- "Something to share" in the page also lights up when the map is changed.

## Impact

- Affected specs: `sync-the-map` (a delta of `private-threads`' "Sync from the page").
- Affected code: `lib/services/sync.mjs`, `lib/commands/sync.mjs` (text), `viewer/views/annotations.js` (the button's tooltip), tests, README, `docs/team.md`, CHANGELOG.
- **A change of behaviour**: a map edit that does not validate would now be committed by Sync; a change made by Claude from the page is already checked and undone when it does not validate, a hand edit is the reader's own.
- Private conversations are still never committed.

## Not in this change

Validating the map before it is committed; sharing a file other than the two named; choosing what to commit in the page.
