# Change: architecture

## Why

Mapo's own map (87 components) shows the shape of the code, and the shape is not designed. Features were added one at a time and each landed where it was easiest:

- `bin/mapo.mjs` is both the argument parser and the commands (`doInit`, `doRefresh`, `doBuild`, `applyCommitRule`); the commit-rule step of refresh runs in the CLI, not in refresh.
- `refreshFeature` is one function of about 180 lines that runs git, applies caps and ignore, resolves references and collects warnings, and calls the git helpers directly, so nothing in it can be tested without a real repository.
- A pure helper (`globToRegex`) lives in `refresh.mjs` and is imported from there by `commits.mjs` and `init.mjs`.
- `theme.mjs` (485 lines) holds constants, colour maths, a CSS scanner, normalising, resolving (file access) and rendering.
- `lib/` reaches into `viewer/` (`theme.mjs` loads `viewer/style-rules.cjs`; `build.mjs` reads viewer files by hand), and adding one viewer script is four edits in four places.
- `viewer/viewer.js` is 1317 lines in one scope with one mutable `S`: selectors, SVG drawing, tabs, history, settings, panel layout, keys and `boot`, all calling each other.

The seven pure modules in `viewer/*.cjs` (badges, nav, keys, layout, scene, markdown, highlight) show the way: small, tested, independent. The rest of the code should look like them.
The next features (notes, review, findings, a CI check) each need a service, a command and a view; they are cheaper and safer to write on a structure that has those places than on this one.

## What Changes

- Seven layers with one rule, dependencies point down only: **core** (pure) ← **adapters** (git, fs, env) ← **services** (use cases) ← **commands** (thin), with **render** (theme, build) beside services and the **viewer** (state, events, views, boot) on the browser side sharing core.
- A test reads every `import` and `require` and fails on an upward dependency; today's violations are listed as known and the list shrinks as slices land (it ends empty).
- `refreshFeature` splits into steps that take their adapters as arguments, so they can be tested with fakes; the commit rule moves into the refresh service; `bin/mapo.mjs` becomes a dispatcher.
- `theme.mjs` splits into constants/schema, colour maths, scanning, normalising, resolving and rendering.
- The viewer is built from an ordered **manifest** of script files; adding a script is one line.
- `viewer.js` splits into `state` (one store and its selectors), `views` (functions from state to DOM), `events` (one dispatcher fed by keys, history, panels and the hash) and `boot`.
- The layers become the `groups` of Mapo's own map, so the map shows the structure of the code (a component sits in the lane of its file's layer); the architecture test's list of known violations is what shrinks.
- **No behaviour changes.** A golden test (a deterministic fixture repository; `derived.json` and the built page, with times and versions normalised) is added first and must stay identical through every slice.

## Impact

- Affected specs: `architecture` (new capability, about the code rather than the product).
- Affected code: nearly all of `lib/`, `bin/`, `viewer/`, `test/`, `.mapo/features/mapo`; README and CONTRIBUTING (where things live), ROADMAP.
- No change to the data model, the file formats, the commands or what the page shows.
- Migration: none for users. Contributors: file paths move; each slice says where.
