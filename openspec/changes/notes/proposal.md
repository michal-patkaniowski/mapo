# Change: Notes - a review basket in the page, handed to an assistant by the clipboard (design only)

> **Status:** designed on 13 Dec, not built; **its simple first slice (notes in one box, copied to an assistant that edits the map file) is built as the change `annotate`**, and this change grows from there. Nothing in this change is in the code yet; `tasks.md` is the list to build from.
> It is the first slice of the ROADMAP's "Review loop" (notes on the page), refined on 13 Dec: a session panel, a copy to the assistant, and the answer saved back. It needs no server and no model call from Mapo.

## Why

Reading a map raises questions the page cannot take an answer to ("I don't understand this", "this function does not do that, in fact"), and the reader has nowhere to put them down while walking. An assistant that has the repository, the model and the instructions the person chose is already open in another window; what is missing is a way to get the reader's remarks, with the context of where they were made, into that session in one move, and to keep the answers where the map can show them.

Mapo cannot call the assistant from a page (a page opened from disk has no way to start a process), and a server for it would end "one HTML file that works offline". The clipboard is enough: the page builds the text, the person pastes it, and the assistant writes the answer back with a command.

## What Changes

1. **A Notes list** in the page, next to Questions, Risks and the others: the reader's remarks of this session. An icon in the details card (and the `n` key) adds a line for what is selected, with its context captured: the piece (component, question, risk, requirement, decision, flow, commit), the tab, the selected code lines, the head. The reader types and presses Enter, and keeps walking. A piece can have any number of notes; a note can be edited and deleted (soft: it can be brought back).
2. **Notes survive in the browser** (per map), so a reload or a closed tab loses nothing. A note is a **draft** until it is **copied**, **saved** (in the notes file) or **replied** to; the list says which, and a note that was copied but is not in the file yet stays marked, so a paste into the wrong window is not forgotten.
3. **One button, "Copy for Claude"**, copies the ticked notes as one text: short instructions, the components the notes mention (described once), and the notes, each with its place, plus the JSON to save them. The reader pastes it into their own assistant session. The context is chosen: notes only, notes plus map context (default), or plus the code of the components mentioned; the size is shown first and capped.
4. **Two small commands bring it back to the map.** `mapo notes import` saves notes to `notes/<author>.json` of the feature (merged by id, repeatable). `mapo notes reply <note-id>` saves the assistant's answer as a reply. The text the page copies tells the assistant to run them. `mapo build` embeds the notes, so the page opens with the notes and the replies, and the reader marks each reply accepted or disputed.
5. **`mapo brief`** writes the same text from the saved notes (and, with `--target`, the context of one component), for an assistant that has no clipboard: the page and the command use one pure function.
6. **A copy of the notes can also be downloaded** from the page as the JSON file, for the reader who prefers to drop it into the folder.

## Impact

- Affected specs: new `notes`.
- Affected code (when built): `core/notes.cjs` (shape, merge by id, status of a note, code anchors; pure), `core/brief.cjs` (the text; pure), `lib/services/notes.mjs`, `lib/commands/notes.mjs`, `lib/commands/brief.mjs`, `lib/adapters/git.mjs` (the git user's name), `lib/render/pipeline.mjs` (embeds the notes), `core/validate.cjs` and `schema/notes.schema.json`, `viewer/views/notes.js` (the list), `viewer/views/detail.js` (the icon), `viewer/views/tabs.js` and the rail, `viewer/badges.cjs` (the count on a piece), `viewer/keys.cjs` (`n`), `viewer/state.cjs` (the notes slice, the browser store), the Code tab (selecting lines), `skill/SKILL.md` (how to answer a batch of notes), `README.md`.
- **Golden output changes on purpose**: the model gains the embedded notes (empty for Mapo's own map until it has some).
- Nothing changes for a map with no notes: the Notes list is empty and the page looks as before apart from the rail button and the icon.

## Not in this change

- A server (`mapo serve`), a model call from Mapo, and a model or an agent configured in Mapo: the conversation happens in the session the person already has, with the model and the instructions they chose there. If the round trip proves too slow, a local server is only a different way for the text to get to the assistant and the answer back; the file format stays.
- Saving straight into the file from the browser (File System Access in Chromium): a download and `notes import` come first.
- The review document (`mapo review`: summary, grouped by theme and severity, line-anchored comments for `gh`), review mode for other people's pull requests, and findings from the team's own checks: they read the same notes file.
- Threads between people, markdown in a note, statuses beyond active and deleted, per-person "I have read this".
