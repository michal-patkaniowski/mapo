## Context

Mapo has no notion of its own version beyond `package.json` (0.1.0, never changed), and no step that is meant to be run again and again as the tool and the repository move. `init` writes the data folder once; `all` is validate, refresh, build. Everything in `derived.json` is regenerated and safe; everything in `feature.json` is a person's (or an assistant's) judgment and is reviewed in a pull request.

The judgment is done in an assistant session, with `skill/SKILL.md`. So this change does not make Mapo call a model: it makes the deterministic part one command, tells the assistant exactly what is left, and puts the skill where the assistant looks.

## Goals / Non-Goals

- Goals: one command to bring the tool and the data current; a short config; no cost, no model and no network beyond git and npm; the skill installed without touching a repository that does not want it, and never stale.
- Non-Goals: a model inside any Mapo command; a self-updating tool; recreating a `feature.json` from nothing (it is revised in a session, never regenerated: that would lose `planned`, `restructure`, the notes and every decision).

## Decisions

### One verb, a list of steps
`mapo update` is the one thing to remember. `update.steps` in `config.json` is a list from a fixed set, run in a fixed order whatever order it is written in:

| Step | Does | Needs |
|---|---|---|
| `tool` | installs the newest tagged Mapo, then runs the remaining steps with it | git, npm (or a linked clone) and the network |
| `migrate` | applies the codemods a changed `schemaVersion` needs | nothing |
| `skill` | refreshes the copies of the skill that Mapo installed | nothing |
| `refresh` | `validate`, then the existing `refresh`: commit rule, git, specs, `derived.json`, and now the report | the repository |
| `build` | the existing `build` | nothing |

Default: all five. A list and not booleans: a person can read it, order is not theirs to get wrong, and a later step is one more word. `--steps tool,build` overrides it for one run, `--check` runs nothing and prints what would run and why, `id` limits the per-feature steps to one feature. `update` ends by printing the report's items under "needs judgment" (or "nothing needs judgment") and, if the skill is not installed anywhere Mapo knows of, one line saying `mapo init --skill`.

The `tool` step is skipped when `CI` is set: the pipeline's install is the pipeline's business, and a build must not change under it.

### Tool versions are git tags
A release is a tag `vX.Y.Z` on a commit whose `package.json` says `X.Y.Z` (CI checks it when a tag is pushed; `MAINTAINING.md` has the steps). The latest is the highest tag by semver among the tags that are releases (`vN.N.N`, no pre-release unless `update.tool.prerelease` is set), read with `git ls-remote --tags --refs <source>`. `source` is the `repository` of Mapo's own `package.json` unless `update.tool.source` says otherwise (a fork, an internal mirror). Why `ls-remote`: Mapo's remote is SSH and may be private, so a registry's public metadata is not available, and git is already required. Why not `npm update -g`: npm pins git dependencies to a resolved commit and does not reliably move them.

The install is `npm install -g github:<owner>/<repo>#v<latest>` for a global install (on Windows through `npm.cmd`), or `git pull --ff-only` in the checkout when the running `bin/mapo.mjs` is inside a git work tree (a linked clone: `npm link`). Both stop with a message, and no change, when they cannot: a dirty or diverged clone, no network, no npm. After a successful install the running process starts the new `mapo update --steps <the rest>` as a child with the same arguments and exits with its code, so the data steps always run with the new code. Children are started without a shell, arguments as an array (the one exception is `npm` on Windows, which is `npm.cmd`).

### The notice is passive and cheap
`build` and `all` end with `noticeLine`: at most one line, from two facts that need little work: a cached latest tag (checked by a 2-second `ls-remote`, at most once in 24 hours, in `<home>/.mapo/state.json`) and `derived.mapoVersion` against the running version. Skipped when `CI` is set, when stdout is not a terminal, or when `MAPO_NO_UPDATE_CHECK` is set; any failure of the check is silent. It never changes a file other than its own cache and never blocks: the check runs after the command's own work and has the timeout.

### The data says what made it
`derived.json` gets `mapoVersion` (the running version) and `schemaVersion` as now. `config.json` keeps `mapo` (the version that last completed `update`); it is for the notice and for a person, not for logic. The two rules that matter are: a `schemaVersion` newer than the tool's is an error everywhere ("made by a newer Mapo: run mapo update"), and a `derived.json` older than the tool is a note, because it is safe and `refresh` makes it again.

### Pending judgment is computed, not recorded
There is no ledger of "applied upgrades". `core/discrepancy.cjs` is a pure function from the feature, `derived.json` and the config to a **report**: a list of items `{ code, target, text, todo }`.

| Code | Seen from | `todo` says |
|---|---|---|
| `unclaimed-file` | `derived.unmapped`, minus the `ignore` list | add a component for it (`planned: "unplanned"`), or add the path to `ignore` |
| `path-missing` | a component's `path` or `symbol` not found at head | repair the path, symbol or region, or the component is not built |
| `ref-broken` | a spec reference that does not resolve | repair the heading or quote |
| `ref-stale` | a pinned reference whose text changed | read the change and re-pin if the map still agrees |
| `structure` | the Structure rules (crowded lane, advice) | the author's shape decision |
| `schema-newer` | `schemaVersion` | update the tool |

The report is stored in `derived.json` (`report: { items }`) and printed by `update`. Because it is computed from the data, it is true whoever fixed the thing; when nothing is left it is empty, and it is the same check that says whether the assistant finished. A future feature of Mapo that needs judgment from authored data adds one code here and one paragraph to the skill; it never needs a stored migration.

### The skill: installed outside the repository by default, never stale
`mapo init --skill` copies `skill/SKILL.md` as `mapo-feature-map/SKILL.md`:

- **By default to the user's own folder, `~/.claude/skills/`.** Nothing in the repository, nothing to ignore, and every repository of that user gets it. It is the right default because Mapo is often used by one person in a repository where colleagues do not use it.
- **`--project`** puts it in the repository's `.claude/skills/` and adds the path to `.git/info/exclude` (not `.gitignore`: that file is committed and would announce Mapo to everyone), so it stays local. **`--project --shared`** leaves it to be committed, for a team that all uses Mapo; the data folder's `.gitignore` is not involved.
- **`--private`** (the existing flag) implies the default: a thin client touches no file of the repository.
- The copy begins with a marker (`<!-- installed by mapo <version> -->`). The `skill` step of `update` rewrites every copy that has the marker at the places Mapo knows of (the user folder, and the project folder when it exists in the repository being worked on) and never creates one or touches a file without the marker, so a skill a person edited and un-marked stays theirs. Where the folder of another assistant differs (Claude Code in an editor extension uses the same `~/.claude/skills/`), `--to <folder>` takes any path.

The skill's new section is short: run `mapo update`; read what it lists under "needs judgment"; change `feature.json` by the rules above (`planned` comes from the design, one tile for each module, a path must exist); run `mapo validate`; run `mapo build`; say in the pull request what changed. It tells the assistant what it may not do: remove things a person wrote, rewrite `planned`, requirements, questions, risks, decisions or flows to match the code.

### Migrations are a registry, and it is allowed to be empty
`core/migrations.cjs` holds `{ from, to, files, apply(json) }` entries, applied in order for every file whose `schemaVersion` is below the tool's, each as a pure transformation. All changes are written in the file's own style where possible and always shown as a diff. There is none today (everything is `0.1`); the mechanism, the "newer than I know" error and a test with a made-up step go in now, so the first real schema change is a registry entry and not a design.

## Risks / Trade-offs

- **A tool that updates itself is a way to run new code unasked.** Mitigation: only `mapo update` does it, from a tag of the repository Mapo came from, never in CI, and the notice only informs.
- **The skill is guidance, not a gate.** An assistant can still rewrite `planned`. Mitigation: it is a change to `feature.json`, so it is a diff in the pull request; the skill says what is off limits; the report makes the work concrete, which is most of what keeps it on track. A machine check of an assistant's patch is not built; it belongs with the day Mapo itself calls a model.
- **A copy of the skill can be stale or edited.** Mitigation: the marker and the `skill` step; an edited copy without the marker is left alone, and `update --check` says which copies exist and their versions.
- **A tag without a matching `package.json` version.** Mitigation: CI refuses it.
- **A `ls-remote` that hangs on an unreachable remote.** Mitigation: the 2-second timeout of the notice; `update` itself says what it is waiting for.

## Open Questions

- Should `update --check` exit non-zero when something is pending, so that a team can use it in a hook or in CI?
- Where other assistants read skills from (Codex, Cursor): `--to` covers it by hand; a list of known folders can come when someone asks.
