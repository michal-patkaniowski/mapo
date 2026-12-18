# Contributing

Thanks for looking. This is a small, opinionated tool and the maintainer decides what is merged, so a few notes
will save you time.

## Before you write code

- **Open an issue first** for anything bigger than a typo or an obvious bug fix. Say what problem you have, not only what you want built. A short discussion is cheaper than a rejected pull request.
- **Bigger changes start as a design.** This project is built design-first with [OpenSpec](https://github.com/Fission-AI/OpenSpec)-style change folders (see `openspec/changes/`): a `proposal.md`, a `design.md` with decisions and open questions, spec requirements with scenarios, and `tasks.md`. For a non-trivial feature, send the design as the first pull request (or the first commit of your pull request) and wait for a go-ahead. The project's own map in `.mapo/` shows the result.
- There is **no promise that a pull request will be merged**, however good it is. Scope and direction are the maintainer's call. A "no" is not a judgement of you.

## What fits

Good fits: bug fixes, language support for the highlighter, more markdown or diff cases, better layouts for large graphs, adapters for other spec tools, documentation, tests.

Needs a strong reason: new runtime dependencies. The viewer is a single self-contained HTML file and the tool has no dependencies on purpose.

## Ground rules

1. **Tests.** `node --test` must pass (Node 18+). New behaviour needs a test; a bug fix needs a test that fails without the fix. Also update the project's own map in `.mapo/features/mapo` when you add, move or remove a component, and run `npm run example`.
2. **No dependencies** in `package.json` without agreement in an issue.
3. **Safety invariants of the viewer** (these have tests; keep them):
   - Text from specs, commits or code is only ever inserted into the page with `textContent` / text nodes, never as HTML.
   - Highlighting and markdown rendering must never change the text they display.
   - Only `http(s)` and `mailto` links are clickable.
   - Nothing inlined into a `<script>` may contain the HTML comment opener.
4. **No private data.** Do not commit output built from a non-public repository. The built HTML and `derived.json` contain source code and commit messages.
5. **Docs.** If behaviour changes, update `README.md` (and `ROADMAP.md` if it is on it).

## Where code goes

The code is in layers, and a dependency may only point down (`openspec/changes/architecture` has the design; `test/architecture.json` is the rule, and `test/architecture.test.mjs` enforces it):

| Layer | What it is | May use |
|---|---|---|
| core | pure functions: no files, no git, no `process`, no `document`; Node and the page share them | core |
| adapters | the only code that touches git, files and the environment | core, adapters |
| services | the use cases (refresh, init, pin...); receive their adapters (`ports`) instead of importing them | core, services |
| render | the build side: the model into a page, themes | core, adapters, render |
| commands | read the arguments, call a service, print; no logic of their own | everything but the viewer |
| viewer | what runs in the page: modules (`*.cjs`, pure), views, events, boot | core, viewer |
| tests | `test/`, `e2e/` | everything |

A new source file has to be placed in a layer in `test/architecture.json`, or the test fails. A new script or stylesheet for the page is one more line in `viewer/manifest.json` (a test fails for a file in `viewer/` that is not listed). No file breaks the rule today; if one ever has to for a while, it is listed there as known, with the step that removes it, and that list only gets shorter.

If a change is meant to change what `mapo` writes, `test/golden/` changes too: run `UPDATE_GOLDEN=1 npm test`, read the diff, and say in the pull request why it changed.

## Where tests go

`test/` mirrors the layers: `test/core/`, `test/adapters/`, `test/services/`, `test/render/`, `test/viewer/` (the page's pure modules). What belongs to no one layer sits at the top: `architecture.test.mjs` (the rule above), `golden.test.mjs` (what `mapo` writes), `manifest.test.mjs`, `types.test.mjs`; `fakes.mjs` (stand-ins for the ports) and `fixture.mjs` (one small repository) are shared. A service is tested with fake ports (`fakePorts`), not with git; `test/adapters/ports.test.mjs` checks that a fake behaves like the real adapter. What a reader does in a built page is in `e2e/` (below).

## Types

The code is typed with JSDoc and checked by TypeScript, which is a dev-only dependency: nothing is compiled and nothing is shipped. `npm run typecheck` runs it; CI requires it. All of it is checked, in three programs because they have different globals:

- **`tsconfig.json`: the Node side**, strictly: `core/`, `lib/` (adapters, services, commands, render) and `bin/`. A parameter needs its type.
- **`tsconfig.viewer.json`: the page**, strictly, with the browser's globals and none of Node's: `viewer/`. The modules (`viewer/*.cjs`, `core/style-rules.cjs`) are plain CommonJS; the build wraps each as `window.MapoXxx` (`asGlobal` in `lib/render/build.mjs`), so the checker reads what they export and `types/viewer.d.ts` can say `window.MapoLayout` is `typeof import("../viewer/layout.cjs")`. What the page's scripts share (the model, the context in `app.js`, the views, the actions, the door the graph styles are given) is declared there.
- **`tsconfig.tests.json`: the tests** (`test/`, `e2e/`): strict, except that the untyped parameter of a test helper is not an error (a test passes whatever it is testing). A test gives the code only what it reads: `partial(...)` in `test/fakes.mjs` says so.

The shapes of the data are in `types/data.d.ts` (a feature, what git says, the derived layer, the model: nothing there refers to Node, so the page uses it too); the commands and the ports a service receives are in `types/ports.d.ts`; `test/types.test.mjs` checks that what the types say about feature.json is in the schema. An `any` needs a comment that says why.

## The page in a browser

`npm test` has no dependencies and does not open a browser. What a reader does in a built page (open a map, select, switch tabs, step a flow, go back through the trail, the keys, Settings and the graph styles) is tested in `e2e/` with Playwright, a dev-only dependency, in its own CI job:

```bash
npm ci
npx playwright install chromium     # once; or use a browser you already have: MAPO_BROWSER=chrome (or msedge)
npm run test:browser
```

The tests build a page from the fixture repository in `test/fixture.mjs` and use the `flat` graph setting (the modern style with every effect off), which stands still, so a click lands where it was aimed.

## Development

```bash
git clone <your fork> && cd mapo
npm test                  # node --test
npm run example           # validate + refresh + build this project's own map
npm run mapo -- list
```

Run `npm link` once if you want the `mapo` command on your PATH while you work.

## Commits and pull requests

- Small, focused commits with a message that says what and why (`feat(viewer): ...`, `fix(refresh): ...`, `docs: ...`).
- Fill in the pull request template. Explain how you verified the change; for viewer changes, say which browser you looked at it in.
- A change a user would notice (a `feat`, a `fix`, a changed behaviour) adds a line under `## [Unreleased]` in [CHANGELOG.md](CHANGELOG.md), written for the people who use Mapo. Releases are tags; see `.github/MAINTAINING.md`.
- CI must be green. A maintainer may ask for changes or close a pull request that is out of scope.

## Licence

By submitting a contribution you agree that it is licensed under the project's [MIT licence](LICENSE), the same as the rest of the code, and that you have the right to submit it. Do not submit code you did not write or that you may not share.

## Conduct and security

Be kind and specific. See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Report security problems privately as described in [SECURITY.md](SECURITY.md), not in a public issue.
