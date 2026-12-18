# Changelog

What changed in each release, for the people who use Mapo. The format follows [Keep a Changelog](https://keepachangelog.com); versions are git tags `vX.Y.Z` that equal `version` in `package.json` (how to release: `.github/MAINTAINING.md`). The details of a change are in its `openspec/changes/<name>/` folder, and the commit messages say the rest.

## [Unreleased]

### Changed
- **Sync with the team** (the page's button and `mapo sync`) now commits and pushes the map too (`feature.json` and `derived.json`, a commit of its own), not only your thread file, so nothing has to be pushed by hand. Any other changed file still stops it.
- After Claude changes the map from the page, the page reloads by itself to show it (unless something you wrote is not sent yet, then the Reload button stays), with the list of notes open again and the Undo in place, and without the first-visit welcome dialog.
- The composer is one frame, as in Claude's own input box: the text, and under it on one line the way of sending, the model, the effort and a round send arrow. The list beside the chart is also pulled by its bottom edge and corners.

## [0.1.0] - 2026-12-18

The first tagged version, made of what was built from 10 to 18 December 2026.

### The map and the page
- A single-file HTML page for one feature's map: the components in lanes (the layers of the code; vertical by default, horizontal with `layout.direction`), their edges, questions, risks, requirements, decisions and flows, and the drift of each between what was planned and what git shows.
- Code and history in the page: the source with the lines the feature wrote marked, scoped history diffs, whole commits, syntax highlighting, and spec text shown as formatted markdown (never as HTML) with a raw/formatted toggle.
- One look, with the measures of cards, lanes and connections as theme properties; themes and branding (`theme` in `config.json` or `feature.json`, light and dark presets, contrast checks).
- The boxes in a lane are ordered by who uses whom; a lane holds at most 7 tiles, and `restructure` advice (merge, split, move) shows on the tiles.
- Cards over the chart: a list opened from the rail on the left and a details card beside the selected box. Both can be moved by their header and pulled by their edges and corners (remembered, a double click puts them back). The details card has the controls of a flow in its header.
- A trail of what was open (browser Back and Forward, a list of recent items), one Settings panel, one key table, the chart that scrolls with the wheel (Ctrl + wheel zooms) and keeps its view.
- Marks that say more (shapes for open questions and risks, three dots for how much the feature wrote, a tick for a linked test), one set of thin outline icons.
- **Export** a PNG or SVG of the chart from the toolbar, and `mapo image` from the command line; `exports` in `feature.json` keeps the pictures a spec uses.

### The data and the commands
- `mapo refresh` builds the derived layer from git (feature commits, actual status, symbol history, blame, unmapped files, spec references with hashes that go stale), a commit rule (`commits.rule`) finds the feature's commits itself, and `mapo build`, `all`, `validate`, `pin`, `list` and `init` (which finds what to ignore) round it out.
- Spec references to OpenSpec and similar documents, resolved into the page and flagged when the text changed since it was pinned.
- `mapo --trace` shows every git call and where a slow run goes.

### Notes, threads and Claude
- Every note is the first message of a conversation; messages are saved one file per author (`threads/<author>.json`), read by `validate`, embedded in the page, and shared through git with `mapo open` and `mapo sync`.
- `mapo serve` serves the page from a local process (127.0.0.1, with a secret in the address) that saves messages as they are written, and lets the reader ask their **own** Claude Code: it answers at once or also edits the map (a level you pick in the composer, with a model and an effort), the run shows its steps and words as they come, and the ids in an answer lead to the map. Mapo holds no key and calls no model itself.
- Private by default: Claude conversations are in `threads/<you>.private.json`, which git ignores, `mapo sync` never commits and a built page never embeds. **Share** moves one into the shared file, **Delete** removes your own messages, and **Sync** is a button in the page.
- **Tickets and pull requests are links**: `#55`, `!12`, `owner/repo#55` and Jira keys such as `PROJ-123` in specs, notes, answers and commit messages open in a new tab (GitHub and GitLab from `origin`, Jira and overrides in `links.tickets` of `config.json`).

### Under the hood
- The code is in layers (core, adapters, services, commands, render, viewer) with one enforced rule, a golden test of what the Node side writes, a browser test suite (Playwright), and JSDoc types checked strictly by `tsc`.
- Two examples that are not code (a day, three projects) show that the same page can hold other maps.
