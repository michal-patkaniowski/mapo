## 1. A: the guard (no code moves)
- [ ] 1.1 Golden test: a deterministic fixture repository and feature; `derived.json` and the page compared with checked-in files after normalising times and version
- [ ] 1.2 Architecture test: layer by path, the dependency table, files in no layer; `architecture.known.json` with today's violations and a reason each
- [ ] 1.3 The map's groups become the layers; each component placed in its target layer; refresh; the drift shows the work
- [ ] 1.4 CONTRIBUTING: the layers and the rule, where a new feature's parts go

## 2. B: core
- [ ] 2.1 `core/` (UMD `.cjs`): glob matching, drift rules, diff and blame parsing, region finding, vocabulary merge, ref walking; `git mv` in one commit, edits in the next
- [ ] 2.2 The viewer's shared pure modules move or are marked as core; `lib/` and the page read one copy
- [ ] 2.3 Known violations for `init` → `refresh` and `theme` → `viewer` removed

## 3. C: adapters
- [ ] 3.1 `lib/adapters/git.mjs`, `fs.mjs`, `env.mjs` with the same functions behind one small interface
- [ ] 3.2 A fake git and a fake fs for tests

## 4. D: services and commands
- [ ] 4.1 Refresh service in steps (commit set, facts per commit, components, unmapped, references), adapters by argument
- [ ] 4.2 The commit rule inside the refresh service; init, validate, pin as services
- [ ] 4.3 `bin/mapo.mjs` is a dispatcher; one file per command in `lib/commands/`
- [ ] 4.4 Tests of the steps with fakes; the real-git tests stay as contract tests

## 5. E: render
- [ ] 5.1 `theme.mjs` split by job with an index that keeps the callers working; `theme.test.mjs` unchanged
- [ ] 5.2 `viewer/manifest.json`; the build and the two script tests read it; a test for files not in it

## 6. F: the browser suite
- [ ] 6.1 `test/browser/` with `puppeteer-core` as a devDependency, its own CI job (not required at first)
- [ ] 6.2 The reader's actions listed in the spec, written against the current viewer and passing

## 7. G to I: the viewer
- [ ] 7.1 G: `state.js` (store, selectors) with the existing code calling it
- [ ] 7.2 H: `views/` (graph, detail, tabs, settings, intro, header), each from state to DOM
- [ ] 7.3 I: `events.js` (one dispatcher for keys, history, panels, hash, clicks) and `boot.js`; `viewer.js` is gone
- [ ] 7.4 Each slice: golden and browser suites pass unchanged

## 8. Closing
- [ ] 8.1 Tests regrouped to mirror the layers; `architecture.known.json` deleted (empty)
- [ ] 8.2 README, CONTRIBUTING and the map brought up to date; ROADMAP

## 9. Later (not in this change)
- [ ] 9.1 Notes, review, findings, the CI check, built on services and the store
- [ ] 9.2 `core/` as ESM with a bundling step, if the open question says so
