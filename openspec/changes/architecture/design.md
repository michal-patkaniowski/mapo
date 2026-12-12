## Context

Mapo is a compiler from two inputs (authored `feature.json`, derived facts read from git) to one self-contained HTML page, plus the viewer that runs in that page. It has no runtime dependencies, no build step for the viewer (scripts are inlined into the page through `/*__SLOT__*/` placeholders), and runs on Node 18, 20 and 22 on Ubuntu and Windows. These constraints are what make it easy to adopt, and the refactor keeps them.

The layers below are chosen for this shape (a pipeline and a page), not copied from a web-service template: there is no "events" backend and no database. "Events" are real, but they live in the viewer.

## Goals / Non-Goals

- Goals: places for new code to go (a service, a command, a view); logic that can be tested without git or a browser; an architecture that a test enforces instead of a document that is read once; no change that a user can see.
- Non-Goals: new features; TypeScript, a bundler, or any runtime dependency; changing the file formats, commands or look of the page; rewriting working modules for style.

## Decisions

### The layers and the rule

```
core        pure: no fs, no git, no process, no window or document. Node and the browser both load it.
adapters    the only code that touches the outside: git, the file system, env and config.
services    use cases: refresh, init, validate, pin, commit rule. Take adapters as arguments.
commands    thin: parse arguments, call a service, print, set the exit code. No logic.
render      the build side: theme (resolve, normalise, render CSS) and build (assemble the page from the manifest).
viewer      the browser side: state, views, events, boot. Uses core only.
tests       mirror the layers.
```

Allowed dependencies:

| from \ to | core | adapters | services | render | viewer parts |
|---|---|---|---|---|---|
| core | yes | no | no | no | no |
| adapters | yes | yes | no | no | no |
| services | yes | by argument | yes | no | no |
| render | yes | yes | no | yes | reads viewer files as data |
| commands | yes | yes | yes | yes | no |
| viewer/views | yes | no | no | no | state, other views |
| viewer/state | yes | no | no | no | no |
| viewer/events | yes | no | no | no | state, views |

"By argument" means a service never imports an adapter; the command (or a test) passes in one `ports` object (`{ git, fs, hash, env, log }`), and every service has the signature `service(ports, input)`. That is what makes a fake possible. `render` may read the viewer's files because it assembles the page, but only as text, through the manifest.

### Where the folders go
`core/` holds `.cjs` files: plain CommonJS (`module.exports = { ... }`, so Node's ESM `import { x } from "../core/x.cjs"` works) for the modules only Node uses, and the UMD form the viewer's pure modules already use (`window.MapoX` in the page, `require` in Node) for a module the page also loads (today only `style-rules.cjs`), so both sides share one copy. A test loads every core file in an empty sandbox (no `process`, no `require` of anything but its neighbours), so purity is checked by running it. Today's `viewer/*.cjs` that are not about the page (`style-rules`, `layout` rules, and so on) move or stay according to who uses them; a module used by Node and the page is core, a module only the page uses stays in `viewer/`. `lib/` is split into `lib/adapters`, `lib/services`, `lib/commands`, `lib/render`. The viewer keeps its folder and gains `state.js`, `events.js`, `boot.js` and `views/`.
Rejected: one `src/` tree with `src/node` and `src/browser` (moves every file for no gain), and keeping `lib/` flat with naming conventions (that is today).

### One test enforces the rule
`test/architecture.test.mjs` finds every `import ... from`, `import()`, and `require()` with a literal path in the layered folders, maps each file to a layer by its path, and fails on a dependency the table forbids. Files that are not covered by a layer fail too (a new file must be placed). Today's violations are listed in `known` in `test/architecture.json`, with a reason each; the test also fails when a listed violation no longer exists, so the list can only shrink and is deleted when empty.
Rejected: a lint rule (adds a dependency), a document only (nothing enforces it), and a check against the map (the map is judgment and may be out of date; the test reads the code).

### A golden test freezes behaviour first
A deterministic fixture: a repository the test builds with fixed author, committer and dates, a few commits, a feature using most of the data model (commit rule, ignore, regions, references, a theme). The test runs `refresh` and `build` and compares `derived.json` and the HTML with files checked in. Times (`generatedAt`) and the package version are replaced by fixed text before comparing. The first slice adds it and records the current output; no later slice may change those files except by a reviewed, explained edit. A diff means the refactor changed behaviour, which is a bug.
The golden test covers the Node side exactly. It covers the page only as text (the same HTML in, the same HTML out), which proves the build but not that the viewer still behaves; see the next section.

### The viewer needs a browser to be tested
Splitting `viewer.js` cannot be checked by text comparison. The repository has no browser dependency, and the runtime must stay free of dependencies. Decision: a `test/browser/` suite that drives the built page with Playwright as a **devDependency**, runs in its own CI job (not in `npm test`, so the published package and the main test run stay dependency-free and fast), and checks what a reader does: open a map, select a component, switch tabs, step a flow, open settings, go back through the trail, press the keys, switch a style. It is written *before* the viewer slices, against the current viewer, and has to pass unchanged after each. If that job is too slow or flaky it is a risk (below), not a reason to skip it.
Rejected: jsdom (it does not do layout, and the viewer's panel and graph code depends on measured sizes), and testing by eye (what we did so far; it does not scale to three slices).

### Splitting refresh
`refreshFeature` becomes a service with explicit steps, each a function that takes what it needs: resolve the commit set (the rule and the listed commits), read facts per commit (info, body, patch, pushed), derive each component (actual status, history, blame), find unmapped files, resolve references. Each step takes a `git` adapter and a `fs` adapter in an object; tests give it fakes that return canned answers, so the logic (caps, ignore, drift inputs, warnings) is tested without a repository. The real-git tests that exist stay, as contract tests that the adapter does what the fakes pretend.
The commit rule moves into the refresh service (it runs first, as today); the command no longer knows it exists.

### Commands, and where validate and build live
`bin/mapo.mjs` is three lines. `lib/commands/` has one file per command (`init`, `list`, `validate`, `refresh`, `pin`, `build`, `all`) and an `index.mjs` that reads the arguments, finds the data folder and the repository, builds the ports and runs the command (once per feature for the per-feature commands). A command calls one service or use case, prints what it returns, and says whether it went well (`false` sets the exit code); it has no decision of its own. `init`, `refresh` and `pin` are services (`lib/services/`, taking `ports`). `validate` and `build` are use cases of the render side (`lib/render/pipeline.mjs`: `checkFeature`, `buildPage`) because they need the theme and the page, which are the render layer's, and the render layer may use adapters directly; they return what happened and print nothing. An unknown command is now reported before the data folder is read.

### Splitting theme
Seven small files by job: constants and schema, colour maths, the CSS scanner, normalising, resolving (reads files), rendering (CSS text), and a thin index that keeps `import ... from "./theme.mjs"` working for the callers that exist. The largest risk is in the scanner and renderer, which have the most tests (`theme.test.mjs`, 338 lines), so these move first and the tests do not change.

### A manifest instead of four edits
`viewer/manifest.json` lists the page's script files in order, each with the slot it fills (or none: the build generates one `<script>` block per entry). The build reads it; the tests that count script blocks and list slots read it too. Adding a viewer script is one line. A test fails if a file in `viewer/` that is a script is not in the manifest, or the reverse.

### Splitting the viewer
- **state.cjs** (pure, so it is unit tested; the others are DOM code): one store (`S`, the selection, the flow, the filters, the settings flags) with `get`, `set`, `subscribe`, and the selectors (`openQ`, `coverage`, `highlightSets`, the drift buckets), which are pure functions of the model and the store.
- **app.js**: the page's shared context, made once (helpers, the model's indexes and selectors, the store, the shared words and colours) and the two places the other files meet: `views` (each views/ file registers what it draws) and `actions` (what a view may ask the page to do: select, jump, record). A view takes what it needs from it, never from another view.
- **views/**: `graph`, `detail` (component, question, risk, requirement, decision, flow, commit), `tabs`, `settings`, `intro`, `header`. A view is a function from state to DOM; it does not read globals and does not call another view's internals. A view's user actions are events.
- **events.js**: the page's few events - `select` (one change of the state, then the views that show it are redrawn), `jump`, moving along the trail with the browser's history mirrored (`goTrail`, popstate), and the keys (the table in `keys.cjs` says which action a key means; `events.js` says what each does). The dispatcher asks the views by name; the store's `subscribe` is there for a view that wants to follow the state by itself, and nothing needs it yet (a subscriber-driven redraw would change when things are drawn, which a refactoring should not).
- **boot.js**: reads the model, builds the store, registers sections and keys, starts.
Styles (`immersive.js`, `spectacular.js`, `styles.js`) keep their own files and the existing scene contract.
Rejected: a framework (breaks the no-dependency, one-file rule), a virtual DOM or reactive library (the page is small and redraws are cheap), and splitting by file size alone (that moves the knot without untying it).

### Types: JSDoc checked by `tsc`, not `.ts` files
Much of the code is untyped (an `env`, a `feature`, a `derived`, a model are plain objects whose shape is only in the schemas and the reader's head), and a typed `Ports` is what makes a fake trustworthy. Types are added as JSDoc and `.d.ts` files and checked with `tsc --noEmit --checkJs`, with TypeScript as a **devDependency** and a CI step. Rejected for now: `.ts` sources, because Node 18 cannot run them (so the package would ship compiled output and `bin/` would point at a build), and because the viewer's scripts are inlined as text and the `core/` files are loaded by both Node and the page as `.cjs` (decided above), which a compile step would have to reproduce. JSDoc types convert to `.ts` almost mechanically if that is chosen later. Strictness grows: strict for `core/`, services and adapters first (the new code), looser for the viewer until its slices land. The data-model types are written once in `types/` and a test checks them against `schema/*.json`, so the schema stays the source of truth for the file format.

### Order
A guard first (golden, architecture test, map groups), no code moves. B core extraction. C adapters. D services and commands. E render (theme, manifest). Then the browser suite, then the viewer in three slices (state, views, events). Last, tests regrouped. The Node side before the viewer, because it is smaller, the golden test covers it fully, and it settles where core lives, which the viewer then uses.

### The map shows it
The groups of `.mapo/features/mapo/feature.json` become the layers (commands, services, adapters, core, render, viewer, tests), each component in the layer of its file, decided by the same table the architecture test reads (`test/architecture.json`), so the map and the test cannot disagree. A map grouped by layer shows the mixture at once: the viewer lane holds 24 components that will become state, views and events, and the services lane holds components that import adapters.
What Mapo's drift does not show: drift compares a component's planned status (new, modified, untouched) with git's, not where it lives, so "in the wrong layer" is not drift. That gap is the test's list of known violations, and it is the thing that shrinks. Each slice also updates the map (moved and split components, new ones, `mapo refresh`), so the lanes follow the code.

## Risks / Trade-offs

- **A refactor changes behaviour by accident.** Mitigation: the golden test, the browser suite before the viewer slices, small PRs that each keep CI green, no feature work in between.
- **Moving files makes the history harder to follow.** Mitigation: moves and edits in separate commits (`git mv` first, content after), so `git log --follow` and blame keep working, and Mapo's own region history keeps its anchors (components are anchored by symbol, and are moved in the map in the same PR).
- **The browser suite is slow or flaky in CI.** Mitigation: its own job, not a required check until it has been stable; the checks are few and about what a reader does, not pixels.
- **Too many layers for a small project.** Mitigation: the layers are folders and one test, not frameworks; a layer with a single file is allowed. If a layer proves empty (adapters may be only three files) it stays, because the rule is what matters.
- **A refactor with no feature stalls the roadmap.** Mitigation: it is sliced so each PR is small and useful alone (the guard and the manifest pay off at once), and notes and review are cheaper afterwards.

## Open Questions

None open. Settled in review:

- `core/` stays `.cjs` (loadable from the page and from Node with no build). ESM with a bundling step is not pursued.
- The browser driver is Playwright (`@playwright/test` or `playwright` as a devDependency), not puppeteer-core: the maintainer knows it, and it installs its own browser in CI.
- Services receive one `ports` object (`{ git, fs, hash, env, log }`) everywhere, not separate adapter arguments, so every service has the same signature `service(ports, input)` and one fake `ports` serves every test.
