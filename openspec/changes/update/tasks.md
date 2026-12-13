## 1. Design
- [x] 1.1 Proposal, design and spec (this change)

## 2. Releases and the version (no network in the tests)
- [ ] 2.1 `core/semver.cjs`: parse, compare by numbers, pick the latest release tag from a list (pre-releases off by default); tested
- [ ] 2.2 `git.lsRemoteTags` in the git adapter and in the fakes (the port lists and `test/adapters/ports.test.mjs` updated)
- [ ] 2.3 `mapoVersion` in `derived.json`; the "newer schemaVersion" error in `validate`, `refresh` and `build`; golden outputs updated on purpose
- [ ] 2.4 `.github/MAINTAINING.md`: how to release (bump `version`, tag `vX.Y.Z`); CI: on a tag, the tag equals `package.json`'s version. First tag
- [ ] 2.5 The notice (`build`, `all`): one line, a cache in the home folder, once a day, 2-second timeout, silent on CI, no terminal, `MAPO_NO_UPDATE_CHECK`; tested with a fake clock and fake git

## 3. The command and the tool step
- [ ] 3.1 `lib/adapters/proc.mjs` (run a command without a shell, with a working folder and a timeout; `npm.cmd` on Windows) and the `proc` port with its fake
- [ ] 3.2 `update.steps` in the config, the order, `--steps`, `--check`; `validate` checks the list; `lib/commands/update.mjs`, `lib/services/update.mjs`; HELP text
- [ ] 3.3 The `tool` step: global install of a tag, `git pull --ff-only` in a linked clone, the child process that runs the other steps, skipped on `CI`; tested with fakes (and once by hand on a real install)
- [ ] 3.4 `migrate`: `core/migrations.cjs`, the registry (empty), applied in order, shown as a diff; tested with a made-up step

## 4. The report
- [ ] 4.1 `core/discrepancy.cjs`: the items with their `todo`, from the feature, `derived.json` and the `ignore` list; `report` in `derived.json`; `update` prints it last; tested with each code and with the fix-by-hand case
- [ ] 4.2 The Drift tab and `validate` read the same report where they say the same thing (one list, not two)

## 5. The skill
- [ ] 5.1 `lib/services/skill.mjs`: install to the user folder (default), `--project` with `.git/info/exclude`, `--project --shared`, `--to`; the marker with the version; never overwrites an unmarked file; tested over the fake file system, including that the repository has no change by default
- [ ] 5.2 The `skill` step of `update`: refresh the marked copies, create none, say when none exists; `update --check` lists them
- [ ] 5.3 `skill/SKILL.md`: the section "Bringing a map current" (what to run, the report's codes and what each asks for, what is off limits)

## 6. Setting up and the docs
- [ ] 6.1 `init` writes `update.steps` in a new config and takes `--skill`, `--project`, `--shared`, `--to`; never overwrites; tested
- [ ] 6.2 README: install and update (tags), `mapo update`, the config, where the skill goes and why not into the repository by default
- [ ] 6.3 ROADMAP (done with this change's rewrite): layer 3 of "A `refresh` that brings the map up to date by itself" and "schema versioning" point here; Mapo's own map gets the new tiles when built

## 7. Later (not in this change)
- [ ] 7.1 `update --check` with a non-zero exit when something is pending (for a hook or CI)
- [ ] 7.2 New functions inside a claimed file and the new location of a moved file in the report
- [ ] 7.3 Skill folders of other assistants (a list of known ones, not only `--to`)
- [ ] 7.4 Mapo running a model for the person (the runner: finding Claude when it is only an editor extension, a checked patch, the `by: "agent"` marker), when a feature needs it: see the ROADMAP's conversations on a note
- [ ] 7.5 `init --from-pr`: a first map from a spec and a pull request
