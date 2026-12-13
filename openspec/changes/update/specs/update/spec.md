## ADDED Requirements

### Requirement: One command brings the tool and the data current
Mapo SHALL provide `mapo update [id]`, which runs the steps listed in `update.steps` of `config.json` in the fixed order `tool`, `migrate`, `skill`, `refresh`, `build`, whatever order they are written in, and SHALL default to all five when the key is absent. `--steps` SHALL replace the list for one run. `validate` SHALL run before `refresh`.

#### Scenario: The default
- **WHEN** `config.json` has no `update` and `mapo update` runs
- **THEN** the tool is checked, the data is migrated, the installed skill copies are refreshed, `validate` and `refresh` run, and the page is built

#### Scenario: Order is not the author's
- **WHEN** `update.steps` is `["build", "refresh"]`
- **THEN** `refresh` runs before `build`

#### Scenario: An unknown step
- **WHEN** `update.steps` names `deploy`
- **THEN** `validate` reports an error that lists the steps there are

### Requirement: Mapo calls no model
`update`, `build`, `all`, `refresh`, `validate` and `init` SHALL NOT call a model or start an assistant. `update --check` SHALL change no file.

#### Scenario: Check only
- **WHEN** `mapo update --check` runs
- **THEN** it prints each step with whether it would run and why, the installed and the latest version, and the skill copies it knows of with their versions, and nothing on disk changes

### Requirement: The tool compares itself with git tags
Mapo SHALL take the latest release to be the highest semantic version among the tags `vN.N.N` of the repository named by `update.tool.source` (default: the `repository` of its own `package.json`), read with `git ls-remote --tags --refs`, and SHALL ignore pre-release tags unless `update.tool.prerelease` is true.

#### Scenario: A newer tag
- **WHEN** the running version is 0.2.1 and the tags are `v0.2.1`, `v0.10.0` and `v0.3.0`
- **THEN** the latest is 0.10.0 (a version is compared by its numbers, not as text)

#### Scenario: Up to date or unreachable
- **WHEN** no newer tag exists, or the remote cannot be reached
- **THEN** `update` says which, changes nothing and goes on with the other steps

### Requirement: The tool step installs a tag, and only when asked
The `tool` step SHALL install the latest tag with `npm install -g github:<owner>/<repo>#v<version>`, or run `git pull --ff-only` in the checkout when Mapo runs from a git work tree, and SHALL then run the remaining steps with the installed version. It SHALL NOT run when `CI` is set unless `--steps` names it, and nothing other than `mapo update` SHALL install anything.

#### Scenario: A global install
- **WHEN** a newer tag exists and Mapo is a global install
- **THEN** the install command for that tag runs, and the other steps run in a new process with the new code

#### Scenario: A linked clone that cannot fast-forward
- **WHEN** the checkout has local changes or has diverged
- **THEN** nothing is changed, the reason is printed, and the other steps run with the code at hand

#### Scenario: Continuous integration
- **WHEN** `CI` is set and `update` runs without `--steps`
- **THEN** the `tool` step is skipped, with a line that says so

### Requirement: A passive notice says when something is out of date
After `build` and `all`, Mapo SHALL print at most one line when a newer tag exists or when `derived.mapoVersion` is older than the running version. It SHALL check the remote at most once in 24 hours, with a timeout of 2 seconds, keep the result in a file in the user's home, and SHALL print nothing, check nothing and fail nothing when `CI` is set, when output is not a terminal, or when `MAPO_NO_UPDATE_CHECK` is set.

#### Scenario: Offline
- **WHEN** the remote cannot be reached
- **THEN** the command ends as it would have, with no message and the same exit code

#### Scenario: Once a day
- **WHEN** the notice was checked an hour ago
- **THEN** the cached answer is used and no `ls-remote` runs

### Requirement: Data says what made it, and a newer format is refused
Mapo SHALL write `mapoVersion` in `derived.json`, SHALL treat a `schemaVersion` greater than the one it knows as an error that names `mapo update`, and SHALL treat an older `derived.json` as a note only.

#### Scenario: A feature.json from the future
- **WHEN** `feature.json` says `schemaVersion` 0.9 and the tool knows 0.1
- **THEN** `validate`, `refresh` and `build` stop with "made by a newer Mapo: run mapo update" and write nothing

### Requirement: Migrations are applied in order, and shown
The `migrate` step SHALL apply every registered migration whose `from` is the file's `schemaVersion`, in order, to `feature.json` and `config.json`, SHALL set the new `schemaVersion`, and SHALL print what changed. With no migration to apply it SHALL change nothing.

#### Scenario: A made-up step
- **WHEN** a migration from 0.1 to 0.2 renames a field, and a feature at 0.1 is migrated
- **THEN** the field is renamed, the version is 0.2, and running it again changes nothing

### Requirement: What needs judgment is computed from the data and printed
`refresh` SHALL write into `derived.json` a `report`: items `{ code, target, text, todo }` with the codes `unclaimed-file`, `path-missing`, `ref-broken`, `ref-stale`, `structure` and `schema-newer`. A file matched by `ignore` SHALL NOT be an `unclaimed-file`. `update` SHALL print the items last, under "needs judgment", or say that nothing does. The report SHALL NOT be stored anywhere else, and no list of "applied upgrades" SHALL exist.

#### Scenario: Fixed by hand
- **WHEN** a person adds the component for an unclaimed file and runs `refresh`
- **THEN** the item is gone from the report

#### Scenario: The end of the run
- **WHEN** `update` finishes and a path is missing
- **THEN** the last lines name the component, the path and what to do about it

### Requirement: The skill is installed outside the repository by default
`mapo init --skill` SHALL copy `skill/SKILL.md` to `mapo-feature-map/SKILL.md` in the user's own skills folder (`~/.claude/skills/`) and SHALL NOT change any file of the repository. With `--project` it SHALL copy it to the repository's `.claude/skills/` and add that path to `.git/info/exclude`; with `--project --shared` it SHALL copy it and not exclude it. With `--to <folder>` it SHALL use that folder. It SHALL NOT overwrite a skill that is there without Mapo's marker, and `--private` SHALL imply the default.

#### Scenario: The default
- **WHEN** `mapo init --skill` runs in a repository
- **THEN** the skill is in the user's folder and `git status` of the repository shows no change

#### Scenario: A project copy that is not committed
- **WHEN** `mapo init --skill --project` runs
- **THEN** the copy is in `.claude/skills/` and `.git/info/exclude` lists it, so `git status` does not show it

#### Scenario: A team that all uses Mapo
- **WHEN** `--project --shared` runs
- **THEN** the copy is there and no exclude line is added

#### Scenario: A skill someone wrote
- **WHEN** a file is already at the target and has no Mapo marker
- **THEN** it is left as it is and Mapo says so

### Requirement: Installed copies of the skill follow the tool
Each copy of the skill SHALL begin with a marker that holds the Mapo version that wrote it. The `skill` step SHALL rewrite the copies that have the marker, in the user's folder and in the project's folder of the repository being worked on, when their version differs from the running one, and SHALL NOT create a copy or change a file without the marker.

#### Scenario: A new release
- **WHEN** the tool was updated from 0.2.1 to 0.3.0 and a marked copy says 0.2.1
- **THEN** the `skill` step rewrites it and the marker says 0.3.0

#### Scenario: Not installed
- **WHEN** no copy exists
- **THEN** the step creates none, and `update` ends with a line that names `mapo init --skill`

### Requirement: The skill tells an assistant how to bring a map current
`skill/SKILL.md` SHALL have a section that tells an assistant to run `mapo update`, to fix what it lists under "needs judgment" by the skill's rules, to run `mapo validate` and `mapo build`, and to say in the pull request what changed, and SHALL say what it must not do: remove what a person wrote, and rewrite `planned`, requirements, questions, risks, decisions or flows to match the code.

#### Scenario: A reader of the skill
- **WHEN** the skill is read after `update` listed an unclaimed file
- **THEN** it says what a component for it needs (a real path, `planned: "unplanned"`, a one-sentence role) and which commands to run after

### Requirement: Setting up
`mapo init` SHALL write `update.steps` with the default list into a new `config.json` and SHALL NOT change a setting that is there.

#### Scenario: An existing config
- **WHEN** `mapo init` runs in a folder whose config has `update.steps`
- **THEN** the list is unchanged
