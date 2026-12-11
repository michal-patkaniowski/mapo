## ADDED Requirements

### Requirement: init sets up a data folder
`mapo init` SHALL create the data folder's `config.json` and `features/` folder, pointing the config at the git repository, and SHALL refuse to run outside a git repository.

#### Scenario: A fresh repository
- **WHEN** `mapo init` is run in a repository with no `.mapo/`
- **THEN** `.mapo/config.json` and `.mapo/features/` exist and the config's `repo` leads back to the repository

#### Scenario: Not a repository
- **WHEN** it is run where git finds no repository
- **THEN** it fails with a message saying so and writes nothing

### Requirement: The ignore list comes from the repository
`mapo init` SHALL write an `ignore` list into the config made of the data folder itself and of the patterns, from a fixed set of rules (spec and design folders, lockfiles, generated or vendored files, files that may hold secrets), that match at least one tracked file, and SHALL print each pattern with its file count and the reason.

#### Scenario: Only what is there
- **WHEN** the repository has a `package-lock.json`, an `openspec/` folder and no `dist/`
- **THEN** the list has the data folder, `openspec/**` and `**/package-lock.json`, and no `dist/**`

#### Scenario: Example env files are not secrets
- **WHEN** the only env file is `.env.example`
- **THEN** no secrets pattern is written

#### Scenario: A specs folder that is not Spec Kit
- **WHEN** `specs/` holds only `api.yaml`
- **THEN** `specs/**` is not written

### Requirement: init never overwrites
`mapo init` SHALL leave an existing `config.json`, an existing `feature.json` and the lines already in a git ignore file as they are, SHALL say what it kept, and SHALL print the ignore patterns it would still suggest for an existing config.

#### Scenario: Run twice
- **WHEN** it is run a second time
- **THEN** nothing is written and every line of its report says "kept"

#### Scenario: An existing config
- **WHEN** `config.json` exists and lacks a pattern init would write
- **THEN** the file is unchanged and the missing pattern is printed

### Requirement: Keeping the data folder out of git
`mapo init` SHALL add `<dir>/dist/` to `.gitignore` by default, SHALL with `--private` add `<dir>/` to the repository's `info/exclude` and touch no file in the working tree, and SHALL add nothing when the data folder is outside the repository.

#### Scenario: Private
- **WHEN** `mapo init --private` is run
- **THEN** `git status` shows no new file and the folder is excluded

### Requirement: A starter feature
`mapo init <id>` SHALL create a `feature.json` that passes validation, with a `commits.rule` of `<default branch>..HEAD` when the current branch is not the default one and with the OpenSpec folder `openspec/changes/<id>` as its spec when that folder exists, and SHALL refuse an id that is not lower-case letters, digits, hyphens or underscores.

#### Scenario: On a feature branch
- **WHEN** it is run on `feat/x` in a repository whose default branch is `main`
- **THEN** the starter has the rule `main..HEAD` and the next `refresh` finds the branch's commits

### Requirement: A dry run
`mapo init --dry-run` SHALL write nothing and SHALL report what it would do.

#### Scenario: Dry run
- **WHEN** it is run with `--dry-run`
- **THEN** no file or folder is created and the report says "would write"
