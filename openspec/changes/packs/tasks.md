Each phase can be shipped alone and must leave the golden of Mapo's own map as it was (the one exception is 1.1, below). Build in this order; the three
maps (Mapo's own, `examples/day`, `examples/office`) are the acceptance test of every phase.

## 1. Words, status and the pack file
- [ ] 1.1 `schema/pack.schema.json`; `core/pack.cjs` (pure): validate, merge by id and `extends`, the closed lists, templates, `contract`; `packs/code/pack.json` holding today's strings (`STATUS_LABEL`, the six entity names, section titles, rail titles, help text, footer). **Regenerate `test/golden/model.json` and `shell.html` once, with the embedded pack as the only difference.**
- [ ] 1.2 `pack` in `config.json` and `feature.json` (schema, types, `validate`: an unknown pack is an error that lists the packs); `.mapo/pack.json` with `extends`; the pack embedded by `lib/render/pipeline.mjs`
- [ ] 1.3 The viewer reads names, status labels and tones, and the help text from the pack (`viewer/app.js` `STATUS_LABEL`, `state.cjs`, `detail.js`, `tabs.js`, `header.js`, `graph.js`, `export.js`, `help.js`, `settings.js`, `core/image.cjs`); no word of the code pack stays in a view
- [ ] 1.4 `drift: false`: no planned chip, drift marks, Drift collection or legend rows
- [ ] 1.5 `packs/personal/pack.json` with the words and the status set; `examples/day` and `examples/office` name it and drop their own `vocabulary.json` for the pack's
- [ ] 1.6 Tests: unit for `core/pack.cjs`; the **word test** (the strings of the code pack in `viewer/` and `core/` outside an allowlist with reasons); a browser test that the day and office pages show none of `commit`, `not built`, `code @`, `Spec`, `lines`, `path`, `diff`

## 2. Typed fields and relations
- [ ] 2.1 `fields` in the pack: `text`, `date`, `duration`, `enum`, `ref` (`multi`, `kind`, `edge`); `core/validate.cjs` checks the values, the collisions with built-in keys and the references; undeclared keys still accepted
- [ ] 2.2 The model expands a `ref` field into an edge with `drawn: false` (or the named type); inverse view for the details card; selection lights the tiles that refer to the selected one (`viewer/state.cjs`, `graph.js`) and draws no line
- [ ] 2.3 `label` and `inverseLabel` on edge types; relations shown by label and by name, not id
- [ ] 2.4 `tile.sub` and `tile.marks`; `lanes.capacity` (the 7 of `model-map` becomes its default)
- [ ] 2.5 `examples/office` uses `owner` and `waitingOn` in place of its 18 edges to people; check in the browser that lighting without a line reads well (open question 1; if not, a tick on the tile)
- [ ] 2.6 Tests: field types and errors, the relation both ways, the lit tiles, the labels, the sub-line, the capacity flag

## 3. Details sections and the rail from the pack
- [ ] 3.1 `detail.js` builds the card from `details.sections` (`lede`, `facts`, `open`, `requirements`, `relations`, `flows`, `references`, `advice`; `empty`); the code pack's list reproduces today's card (golden HTML of a card)
- [ ] 3.2 The rail is built from `rail` (`viewer/viewer.html` loses its fixed buttons; `tabs.js` and the key table read the list); sources `questions`, `risks`, `requirements`, `flows`, `decisions` (new list), `commits`, `structure`, `drift`, `notes`
- [ ] 3.3 `skill/SKILL.md` says to choose the pack first; a short `packs/<id>/SKILL.md` for `code` (today's guide, moved) and `personal`; `mapo init --pack <id>` writes the config and a starter map with the pack's words
- [ ] 3.4 Tests: the card of each of the three maps, the rail of each, the order, a section left out

## 4. The snapshot, generic
Slice it so every step leaves the golden alone: add to the model beside the old fields, move one view at a time, then remove the old reads.
- [ ] 4.1 `core/derive.cjs`: the model builder gives each component `status`, `facts`, `measure` and `artifacts` from a `0.1` `derived.json` (table in `design.md`); the old fields stay in `derived` for now
- [ ] 4.2 The views read the new fields: the size mark from `measure`, the "In feature" line from `facts`, the Code and History tabs as the renderers of the `code` and `history` kinds, the tab list from the artifact groups (`viewer/nav.cjs` `TABS` is no longer a constant; an old address still opens the same tab)
- [ ] 4.3 The renderers of `markdown`, `text`, `link` (scheme allowlist, `rel="noopener"`) and `table`
- [ ] 4.4 The feeder interface in `lib/services/` and the merge; `refresh` runs the pack's `feeders`; the `git` feeder is the present refresh and writes the golden byte for byte
- [ ] 4.5 No repository: a pack without `git` never reads `--repo`; `derived.repo` absent; the stamp from the feeder; the footer of the page and of `mapo image` from `words.footer` and the stamp (`core/image.cjs`, `header.js`)
- [ ] 4.6 `lib/services/progress.mjs` and `progress.json`: status from the pack's set, warnings for unknown ids and statuses; the initial status
- [ ] 4.7 Remove the reads of `add`, `del`, `region`, `source`, `history`, `featureCommits` from the views; `types/data.d.ts` says what the model is
- [ ] 4.8 Tests: the model of a `0.1` file equals what the views read before (a snapshot test over Mapo's own `derived.json`); a feeder that is not git; two feeders; `refresh` with no repository; the progress feeder; an artifact link that is `javascript:`

## 5. Checks
- [ ] 5.1 `core/structure.cjs`: advice of source `check`; `capacity` (`capacity` on a group and on the feature in `feature.json` and the schema), `overdue` (against `generatedAt`), `load` (by `ref` or `text`)
- [ ] 5.2 They are in the Structure collection and are marks on the components they concern; `validate` prints them as warnings
- [ ] 5.3 `examples/day` gets `effort` and `capacity`; `examples/office` gets `due` and `owner`, and each reports something true (a day that does not fit; Marek with five things in three projects)
- [ ] 5.4 Tests: each check, the closed things not counting, the snapshot's clock

## 6. The contract
- [ ] 6.1 A golden for each of the two examples; both validate with no error and no warning other than the ones they are meant to show
- [ ] 6.2 Browser tests for the three pages (load, no console error, select a component, the card's sections and the rail in the pack's order)
- [ ] 6.3 `test/architecture.json`: `packs/` is data and has no layer; `core/pack.cjs` is `core` and pure
- [ ] 6.4 Docs: `docs/packs.md` (the format, the closed lists, how to write one), the README (the subtitle, a section "Beyond code" with the two pictures), `docs/universal-mapo.md` (what became of each finding), `ROADMAP.md`, Mapo's own map (a tile for the pack and one for the feeders)
- [ ] 6.5 Looked at in light and dark for the three maps, and the two pictures re-made
