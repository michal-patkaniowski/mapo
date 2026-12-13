## 1. Design
- [x] 1.1 Proposal, design and spec (this change)

## 2. The rules (pure, tested)
- [ ] 2.1 `core/notes.cjs`: the shape, the id, merge by id (later `editedAt` wins, a deletion wins), the state of a note (draft, copied, saved, replied), the count for a piece, finding a code block again (same lines, elsewhere, gone) with a small pure string hash; tested on awkward cases
- [ ] 2.2 `core/brief.cjs`: the text at three levels, the components described once, fences longer than any backtick run, the cap and the size; tested, including a hostile note and a golden text
- [ ] 2.3 `schema/notes.schema.json`; `validate` checks the files (shape an error, unknown target or reply a warning)

## 3. Commands
- [ ] 3.1 `git.userName` in the git adapter and the fakes (ports list and test updated); the author rule and its file name
- [ ] 3.2 `lib/services/notes.mjs` and `lib/commands/notes.mjs`: `import`, `reply`, `list`; atomic, idempotent, one file for each author; tested over the fake file system, including two authors and a run twice
- [ ] 3.3 `lib/commands/brief.mjs` (`--notes`, `--level`, `--target`); a test that it equals the page's text for the same notes
- [ ] 3.4 `lib/render/pipeline.mjs` embeds the notes and replies (a deleted note only as its id and time); the author is built into the page; `notes.instructions` is read at build time; golden outputs updated on purpose

## 4. The page
- [ ] 4.1 The notes slice in `viewer/state.cjs` and the browser store (`try/catch`, per map), merged with the embedded notes by id, with the states
- [ ] 4.2 The Notes list (`viewer/views/notes.js`): the rail button with a count, the card (movable and remembered like the others), add, edit, delete and restore, ticks, the state of each, go to the piece, "Copy for Claude", the level, the size, the cap, download of the JSON
- [ ] 4.3 The icon in the details card and the `n` key in `viewer/keys.cjs` (not while typing); the count on a piece (`viewer/badges.cjs`); "How to read this" explains it
- [ ] 4.4 Notes and replies under the piece in the details card; replies through the safe markdown renderer; accepted and disputed marks
- [ ] 4.5 Selecting lines in the Code tab and "note on these lines"; the code anchor found again (moved, changed, not checked)
- [ ] 4.6 The clipboard with the fallback of a selected text; browser tests for the whole walk: add on two components, copy, the text, reload, a build with the file embedded shows saved and a reply

## 5. Docs
- [ ] 5.1 `skill/SKILL.md`: answering a batch of notes (check against the code, say if the reviewer is right, save each answer with `mapo notes reply`, change nothing, say which notes imply a change)
- [ ] 5.2 README: the Notes list, the copy, the commands, what is in the HTML (the notes travel with it), where the files are and that each author has one
- [ ] 5.3 ROADMAP (done with this change's writing): the notes item points here; Mapo's own map gets the new tiles when built

## 6. Later (not in this change)
- [ ] 6.1 Saving straight into the file from the browser (File System Access in Chromium)
- [ ] 6.2 `mapo serve`, if the round trip proves too slow: the same files and commands over a local address, the answer shown in the page as it arrives
- [ ] 6.3 `mapo review`: the brief with review instructions, the review document in `reviews/`, line-anchored comments for `gh`; review mode for other people's pull requests
- [ ] 6.4 Findings from the team's own checks; a status for a note that led to a change ("addressed")
- [ ] 6.5 Threads between people, markdown in a note
