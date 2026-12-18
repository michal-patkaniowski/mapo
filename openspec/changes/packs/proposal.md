# Change: Packs - one viewer for any subject, with the input and the output as two contracts

> **Status:** designed on 17 Dec 2026, not built. Nothing in this change is in the code yet; `tasks.md` is the list to build from.
> The evidence, the two spikes and the reasoning are in `docs/universal-mapo.md`; where this and that document differ, this change wins.

## Why

What makes Mapo worth using is the presentation: tiles in lanes (at most 7 in a lane), what depends on what, open questions and risks on the
exact tiles they concern, decisions with reasons, flows to walk through, a picture to share. None of that is about code. Two maps made by
hand and run through today's tool with no code change (`examples/day`, `examples/office`: a person's Thursday, an office worker's three
projects) validated, built, exported to a picture and read naturally. They also showed where the viewer is about code after all:

- **The words are written into the viewer.** "concept · not built" on every tile, `code @ <sha>` in the header and the picture's footer, "Not
  built yet · design says new", "No code yet: this is a planned component", the sections Spec / Requirements ("implements", "verifies"),
  and a first-visit "How to read this" that is almost all about commits and lines written
  (`viewer/app.js` `STATUS_LABEL`, `viewer/state.cjs`, `viewer/views/detail.js`, `tabs.js`, `header.js`, `graph.js`, `export.js`, `core/image.cjs`).
- **The details card and the rail are fixed code.** The sections are hard-coded, the tabs are `["overview", "code", "history"]` and appear only
  when a component has a `path`, the rail is a fixed list of eight.
- **What the page reads is shaped like git.** `derived` carries `add`, `del`, `featureCommits`, `region`, `historyTotal`, `source.blame`, and the
  views read them directly. So the output is not constant until the input is generic.
- **There is nowhere to say "done".** `actual` comes from git, so a task is "not built" for ever. Status has to come from whatever the work is
  tracked in, not from a field the author types (that would break the authored / derived split that keeps a map from rotting).
- **Owner, due and effort are prose** in `role`. `validate` accepts unknown fields silently and nothing shows or checks them.
- **A refresh needs a git repository**, so the examples point at Mapo's own and show its head.
- **A person drawn as a tile with an edge from everything that waits on them** is noise (the office map: 18 edges, four people).

The decision (docs/universal-mapo.md, section 2) is to keep this in Mapo, as **packs**, not as a separate product: one viewer and one data
model is the only way to stay consistent, and the spikes needed no fork.

## What Changes

1. **A pack is data.** A JSON file (`contract: 1`) that says how a kind of subject is presented: the words, the status set, typed fields, the
   tile's sub-line and marks, the lane capacity, the labels of the edges, the sections of the details card, the collections of the rail, and a few
   checks. It holds no code and no markup: a map is a file people send around and open offline, so a pack may only choose from lists Mapo defines.
2. **The output contract is fixed.** Four surfaces - the chart (tiles, lanes), the edges, the details card, the rail - and seven entities (component,
   edge, requirement, question, risk, decision, flow). A pack renames and re-skins them; it cannot add an eighth. A new section type, entity or artifact
   kind is a change to Mapo with its own spec.
3. **The input contract is generic.** The authored map gets typed fields. The derived snapshot a feeder writes is described as a **status**, a list
   of **facts** (label and value), a list of **artifacts** (evidence of a kind: `code`, `history`, `markdown`, `text`, `link`, `table`; each with a time
   and a hash so it can go stale) and a **stamp** (what the snapshot was taken from). Git is the first feeder and is written in these terms; the
   Code and History tabs are the renderers of the `code` and `history` kinds.
4. **Feeders.** `refresh` runs the feeders a pack names. `git` is today's. `progress` reads `progress.json` of the feature (a status for a component,
   from the pack's set). A pack whose feeders need no repository needs no repository: no git, no `repo`, and the stamp says "snapshot", not `code @ <sha>`.
5. **Checks, from a closed set:** `capacity` (the effort in a lane or the map against what it can hold), `overdue` (a due date passed in the snapshot,
   not done) and `load` (an owner with more open things than they can take). They appear in the Structure list and as marks, like the advice of `model-map`.
6. **Two packs ship:** `code`, which is exactly today (a map that names no pack is drawn byte-for-byte as before), and `personal`, made from the two examples.
7. **The contract is tested by the three maps** - Mapo's own, the day, the office - in the unit and browser tests, plus a test that fails when
   the viewer's own files contain a word that belongs to the code pack.

## Impact

- Affected specs: new `packs`. Touches `model-map` (the lane capacity is a setting of the pack; 7 stays the default), `export-image` (the footer
  comes from the stamp and the pack's template), `theming` (a pack is not a theme: a status `tone` is one of the theme's existing status colours, so every
  theme keeps working), `layers` (not built; if it is, its lanes are the code pack's).
- Affected code (when built): new `schema/pack.schema.json`, `packs/code/pack.json`, `packs/personal/pack.json`, `core/pack.cjs` (pure: validate and
  normalise a pack, templates, checks), `core/model.cjs` (merge the vocabulary, the status, the facts and artifacts in the model), `core/derive.cjs`
  (the git feeder's output as artifacts), `core/validate.cjs`, `core/structure.cjs` (checks as advice), `core/image.cjs`, `lib/services/refresh.mjs`
  (feeders, no repository), a new `lib/services/progress.mjs`, `lib/services/init.mjs` (`--pack`), `lib/render/pipeline.mjs` (embed the pack),
  `viewer/app.js`, `viewer/state.cjs`, `viewer/nav.cjs` (tab ids from the artifact groups), `viewer/views/{detail,tabs,header,graph,export,help,settings}.js`,
  `viewer/viewer.html` (the rail is built from the pack), `types/`, `skill/SKILL.md` and one short skill per pack, `README.md`, `test/architecture.json`.
- **Behaviour changes: none for a map with no `pack`.** The code pack carries today's words, sections, tabs and rail in today's order; `test/golden/`
  (`model.json`, `shell.html`) must not change in any phase except once, in the first, when the embedded pack itself is added (reviewed as that difference
  alone); a golden for each of the other two maps is added.
- A `vocabulary.json` in the data folder keeps working and is merged last, over the pack's.

## Not in this change

- **Group by**: lanes chosen by the reader (project, person, time, status) from one map. Lanes stay the author's `groups`. (Its own change; `layers` is the same idea for code.)
- New entity types, code or expressions in a pack, a template language (a template is text with `{field}` holes and nothing else), custom icons.
- Fields on questions, risks and decisions (so "waiting for Ewa" on a question stays text); only components have fields in this version.
- Planned against actual for a non-code map (`drift` is simply off in `personal`).
- Ticking a status on the page and saving it (`mapo serve` writing `progress.json`, like threads); a team's per-author progress files.
- Feeders for GitHub pull requests, Jira, a calendar, a folder of notes, and the extraction engine of graph-rag; each is a feeder written against this contract, later.
- Renaming `feature` to `map` in the schema and the commands; a hosted product; packs from outside the repository (a registry).
