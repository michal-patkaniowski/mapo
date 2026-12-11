# Change: mapo init

## Why

Starting a map means making the data folder by hand, writing a `config.json` that points at the repository, working out which files should not count as the feature's
(the map's own files, lockfiles, design documents, files that may hold secrets), keeping the folder out of git the right way, and writing a `feature.json` from nothing. Each step is easy to
get a little wrong, and the ignore list in particular is something people do not know to set until a map is full of noise or a diff of a secrets file is in a page they sent to someone.

## What Changes

- `mapo init [feature-id]`: creates `<dir>/config.json` and `<dir>/features/`; with an id, also a starter `feature.json` that validates.
- The `ignore` list is found from the repository's tracked files, each pattern only when it matches something, and printed with its file count and reason.
- Git: by default adds `<dir>/dist/` to `.gitignore` (for maps that are committed); `--private` adds the whole folder to `.git/info/exclude` and touches no file of the repository.
- The starter `feature.json` has a `commits.rule` of `<default branch>..HEAD` when run on another branch, and the OpenSpec folder `openspec/changes/<id>` as its spec when it exists.
- Never overwrites; running it again says what it kept and what it would still suggest. `--dry-run` writes nothing.

## Impact

- Affected specs: `init` (new capability).
- Affected code: new `lib/init.mjs`, `bin/mapo.mjs` (the command and its flags), tests, README, `skill/SKILL.md`, ROADMAP.
- No change to the data model, to `refresh`, `build` or the viewer.
