# Change: `mapo update` - the tool and the map's data kept current by one command (design only)

> **Status:** designed on 13 Dec, not built. Nothing in this change is in the code yet; `tasks.md` is the list to build from.
> An earlier version of this design had Mapo run a model itself (an `agent` step with a configured command and a checked patch). It was dropped on 13 Dec: see "Not in this change".

## Why

Mapo is installed once, as a thin client (`npm install -g github:...`), and then used in other repositories. Three things can fall behind, and today nothing says so:

1. **The tool.** A GitHub install is pinned to the commit it was installed from. `package.json` has never left 0.1.0, there are no tags, and `npm update -g` is not reliable for a git dependency. Nobody learns that a newer Mapo exists.
2. **The data.** A new Mapo can need something of the files in `.mapo/`: a `derived.json` made again, a field renamed, or an authored `feature.json` that no longer says what the tool now wants. `build` happily draws a stale map.
3. **The authoring skill.** `skill/SKILL.md` is what makes an assistant draw and update maps the way Mapo wants, but it lives inside the global npm folder, where no assistant session looks, and a copy of it goes stale at the next release.

The map's judgment work (a new file no component claims, a path that moved, a heading that was renamed) is done by an assistant in a session the person has open, following the skill, and reviewed as a diff of `feature.json` like any other change. Mapo's part is to keep the tool and the data current, to say exactly what needs that judgment, and to put the skill where the assistant reads it.

## What Changes

1. **One command, `mapo update [id]`, and a list of steps in `config.json`.** Steps are `tool`, `migrate`, `skill`, `refresh`, `build`, always run in that order. `update.steps` says which of them this data folder runs (default: all five). `--steps a,b` for one run, `--check` to say what would run and change nothing.
2. **The tool checks itself against git tags.** Releases are tags `vX.Y.Z` that equal `version` in `package.json`. The `tool` step reads the tags of the repository Mapo came from (`git ls-remote`, so it works over SSH for a private repository and needs no registry) and installs the newest: `npm install -g github:<owner>/<repo>#vX.Y.Z`, or `git pull --ff-only` when Mapo is a linked clone. After it, the new Mapo runs the remaining steps.
3. **A quiet notice, never an action.** At the end of `build` and `all`, one line when a newer tag exists or when `derived.json` was made by an older Mapo. At most one network check a day, cached in the user's home; skipped in CI and when output is not a terminal; `MAPO_NO_UPDATE_CHECK=1` turns it off.
4. **Data carries the version of what made it.** `derived.json` gets `mapoVersion`; `config.json` keeps the version that last ran `update`. A `schemaVersion` newer than the tool knows is an error that names `mapo update`.
5. **The `migrate` step is a small registry of codemods** for `schemaVersion` changes (feature.json, config.json). It is empty until a schema change needs one, and tested with a made-up one.
6. **A report of what needs judgment.** `refresh` already knows the files no component claims, the paths not found at head and the spec references that are broken. They become one list in `derived.json` (`report`), and `update` prints it last, under "needs judgment", each item with the thing to do. It is computed from the data every time: no ledger of applied upgrades, and whoever fixes an item (a person, an assistant) makes it disappear.
7. **The skill is installed where the assistant reads it, and kept current.** `mapo init --skill` copies `skill/SKILL.md` to the user's own skills folder (`~/.claude/skills/mapo-feature-map/`): nothing in the repository, so a colleague who does not use Mapo is not affected. `--project` puts it in the repository's `.claude/skills/` instead and adds it to `.git/info/exclude`, so it is not committed; `--project --shared` leaves it to be committed, for a team that all use Mapo. The `skill` step of `update` refreshes the copies Mapo itself installed (they carry a marker with the version) and never creates one. The skill gains a section: to bring a map current, run `mapo update`, fix what it lists under "needs judgment" by the skill's rules, run `mapo validate`, then `mapo build`.

## Impact

- Affected specs: new `update`; `init` (writes `update.steps`, gains `--skill`).
- Affected code (when built): `core/` (`semver`, `discrepancy`, `migrations`: pure and tested), `lib/adapters/` (`proc.mjs` for npm and git, the home folder in `env`, `lsRemoteTags` in `git.mjs`), `lib/services/` (`update`, `release`, `skill`), `lib/commands/update.mjs`, the notice in `build` and `all`, `lib/services/refresh.mjs` (stamps `mapoVersion`, writes the report), `lib/services/init.mjs`, `skill/SKILL.md`, `README.md`, `.github/MAINTAINING.md` (how to release), CI (tag equals version).
- **Golden output changes on purpose**: `derived.json` gains `mapoVersion` and `report`.
- Nothing changes for a data folder that does not mention `update`: `all` and `build` stay as they are, deterministic, offline and free, apart from the one-line notice.

## Not in this change

- **Mapo running a model.** No `agent` step, no configured command, no patch check, no `feature.proposed.json`. The assistant session the person already has open does that work, with the skill, and the diff is the review. The design of a runner (finding Claude when it is only a VS Code extension: `MAPO_AGENT`, a path with `*`, the extension folders; a task file; a checked patch) is kept in the ROADMAP for the day a feature needs Mapo to call a model for the person at the page (conversations on a note).
- Updating the tool by itself, without `mapo update`.
- Writing a first map from a spec and a pull request (`init --from-pr`).
- New functions inside a file a component already claims, and a moved file's new location (the two new pieces of the discrepancy report in the ROADMAP); the report of this change uses what `refresh` can see today.
- Applying the restructure advice of the Structure list: that is the author's judgment.
- A registry (npm) release.
