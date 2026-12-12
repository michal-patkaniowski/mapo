## 1. A: the guard (no code moves)
- [x] 1.1 Golden test: a deterministic fixture repository and feature; `derived.json` and the page compared with checked-in files after normalising times and version
- [x] 1.2 Architecture test: layer by path, the dependency table, files in no layer; `test/architecture.json` holds the layers, the rule and today's violations with a reason each
- [x] 1.3 The map's groups become the layers; each component placed in its target layer; refresh
- [x] 1.4 CONTRIBUTING: the layers and the rule, where a new feature's parts go

## 2. B: core
- [x] 2.1 `core/` (CommonJS): glob matching (`glob.cjs`), drift and vocabulary (`model.cjs`), diff and blame parsing, region finding, validation, JSON text edit, ref walking (`refs.cjs`), text helpers (`text.cjs`); `git mv` in one commit, edits in the next
- [x] 2.2 `style-rules.cjs`, the one module Node and the page share, moved to core and still loaded by the page; the other viewer modules are the page's own and stay
- [x] 2.3 Known violations for `init` → `refresh` (gone) and `theme` → `viewer` (gone); `init` → `util` left the known list

## 3. C: adapters
- [x] 3.1 `lib/adapters/git.mjs`, `fs.mjs`, `env.mjs` moved; `ports.mjs` builds the one `ports` object (git, fs, hash, env, log) from them and lists the functions of the interface
- [x] 3.2 `test/fakes.mjs` (a git that answers only what it is told, a file system in memory, a collected log) and `test/ports.test.mjs` (the fakes have exactly the real functions; the fake file system agrees with the real one on a story)

## 4. D: services and commands
- [x] 4.1 Refresh service in steps: `commit-set.mjs` (the commits), `components.mjs` (each component), `core/derive.cjs` (the rules that need no git), `refresh.mjs` (puts them together); one `ports` object
- [x] 4.2 The commit rule inside the refresh service (D1); init, pin as services taking ports; validate and build as use cases of the render side (`lib/render/pipeline.mjs`)
- [x] 4.3 `bin/mapo.mjs` is three lines; one file per command in `lib/commands/`, an `index.mjs` that dispatches
- [x] 4.4 Tests of the steps, init and pin with fakes (`test/services.test.mjs`); the real-git tests stay as contract tests through `createPorts`

## 4b. T: types
- [x] 4b.1 `types/index.d.ts`: the data model and `Ports`; `test/types.test.mjs` checks the authored shapes against `schema/feature.schema.json` (it found `Decision.title`, `Decision.affects` and `Edge.label` named in my first draft that nothing uses and the schema does not have)
- [x] 4b.2 `tsconfig.json` (`checkJs`, `noEmit`, `strict`) for `core/`, `lib/adapters`, `lib/services`; `tsconfig.loose.json` for `lib/commands`, `lib/render`, `bin`; TypeScript 5.9 and `@types/node` as devDependencies; `npm run typecheck`; a `types` job that the required `ci` now needs
- [x] 4b.3 JSDoc on every function of core, adapters and services (about 400 places); two overloads for `git` (a string, or null when allowFail); the viewer's scripts last
- [x] 4b.4 Every layer is checked strictly: `lib/commands`, `lib/render` and `bin` join the Node program; the viewer has its own (`tsconfig.viewer.json`, browser globals) once its UMD modules became plain CommonJS wrapped by the build; the tests have theirs (`tsconfig.tests.json`: strict, but a test helper's untyped parameter is allowed). `npm run typecheck` runs all three

## 5. E: render
- [x] 5.1 `theme.mjs` split by job into `core/theme-tokens.cjs` (vocabulary, palettes, limits), `core/theme-checks.cjs` (what is acceptable, contrast, graph options, merge; pure) and `lib/render/theme/` (`images`, `normalize`, `resolve`, `render`, and an `index.mjs` that keeps every old name); `theme.test.mjs` only changed its import
- [x] 5.2 `viewer/manifest.json` (styles and scripts, in order); `build.mjs` reads it and the template has one `<!--__SCRIPTS__-->` marker; `test/manifest.test.mjs`: every listed file exists, every script in `viewer/` is listed, the page holds each once in order

## 6. F: the browser suite
- [x] 6.1 `e2e/` with Playwright (1.57, a devDependency, a lockfile) in its own CI job `browser tests` (not part of the required `ci` yet); `npm run test:browser`; `MAPO_BROWSER=chrome` uses an installed browser
- [x] 6.2 24 tests of the reader's actions against the current viewer, grouped as open and select, tabs and flows, trail and keys, settings and style; run three times over without a failure; the fixture repository is shared with the golden test (`test/fixture.mjs`)

## 7. G to I: the viewer
- [x] 7.1 G: `viewer/state.cjs` (pure, tested): the indexes and selectors over the model and a small store with `set` and `subscribe`; `viewer.js` reads from it and writes the reader's choices through `setState`; the golden shell gains one script block, the browser suite passes unchanged
- [x] 7.2 H: `views/` - detail, tabs, flowbar, graph (with the toolbar and what paints the selection), header, settings, layout, and trail (the row at the top of the details); each draws from the page's context (`app.js`) and asks the page to move by action name; found and fixed on the way: two lookups the splitter did not know about, a variable shared between settings and layout, a reversed load order - each caught by the browser suite
- [x] 7.3 I: `events.js` (select and jump in one state change then the views redrawn; the trail and the browser's history; the keys) and `boot.js` (the first drawing in order, the events, the door for the graph styles); `viewer.js` is gone; eight more browser tests first (the details tab a stop remembers, a flow is one stop, a reload keeps the step, an address typed in, an unknown address, Escape closes the recent list first, the buttons disabled at the ends, the same thing twice adds no stop)
- [x] 7.4 Each slice: golden and browser suites passed unchanged (the golden shell only gained the markers of the new scripts)

## 7b. The map follows the code
- [x] 7b.1 Every slice's PR also updates Mapo's own map (`.mapo/features/mapo`): components moved or split in the layers they now live in, new components added, `mapo refresh` run, `derived.json` committed; each component is in the lane of its file's layer
- [x] 7b.2 After the last slice the map is regenerated once more and checked against the code (every file in a layer, every component's path exists)

## 8. Closing
- [x] 8.1 Tests regrouped to mirror the layers (`test/core`, `adapters`, `services`, `render`, `viewer`); the known list in `test/architecture.json` is gone (empty); the browser tests are part of the required `ci`
- [x] 8.2 README, CONTRIBUTING and the map brought up to date; ROADMAP

## 9. Later (not in this change)
- [ ] 9.1 Notes, review, findings, the CI check, built on services and the store
