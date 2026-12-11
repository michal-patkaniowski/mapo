## Context

`resolveEnv` already works without a data folder (an absent `config.json` is an empty config), so nothing in the other commands has to change. `ignore` (globs in `config.json`) is read by `refresh`
(commit diffs are left out and files are not "unmapped") and by the commit rule (a commit that touches only ignored files is skipped).

## Goals / Non-Goals

- Goals: one command from "no data folder" to a map that validates; an ignore list that is right for most repositories without the reader having to know it exists; no surprise files, no overwriting.
- Non-Goals: writing the map (that is judgment: the authoring skill); a configuration wizard with questions; detecting the project's language or framework; ignoring by churn or size.

## Decisions

### How it knows what to ignore: from the files git tracks, by a short list of rules
Mapo has no way to know a project's conventions, but a handful of kinds of file are not a feature's code in almost any repository, and `git ls-files` says which of them are present. Rules, each a few glob patterns and a reason:
the data folder itself; spec and design folders (`openspec/`, `.specify/`, `.kiro/`, ADR and RFC folders, and `specs/` only when it contains `specs/<name>/spec.md`, `plan.md` or `tasks.md`, because a plain `specs/` could be anything);
lockfiles of the common package managers; generated or vendored files committed anyway (`dist/`, `build/`, `out/`, `coverage/`, `vendor/`, minified files, source maps, snapshots); files that may hold secrets (`.env`, `.env.*` except `.example`, `.sample`, `.template`, key and certificate files).
A pattern is written only if at least one tracked file matches it, so the config is short and every line is explainable; init prints each with its count and reason.
The secrets rule matters beyond tidiness: an ignored file's diff is never embedded in the page, and a page is something people send to others.
Rejected: a fixed default list written into every config (it would contain patterns that match nothing and hide the ones that matter), asking the reader questions (the answer is usually "yes" to all of it, and a printed list can be edited afterwards), and guessing from history (churn or file size says little about whether a file is a feature's code).
What it cannot know: a project's own generated folders and fixtures. It says so, and running init again shows what it would still suggest without touching the file.

### Never overwrite; say what was kept
`config.json`, an existing `feature.json`, and lines already in `.gitignore` are left as they are, and the output says "kept". With an existing config, init prints the patterns it would add that are missing, and the reader decides. This makes it safe to run twice and safe to run in a repository that already has a map.

### Two ways to keep the folder out of git
Maps that are committed need only their built pages out of git (`<dir>/dist/` in `.gitignore`, as this repository does). Maps that are private to one reader need the whole folder out of git without touching the repository: `.git/info/exclude` (found with `git rev-parse --git-path`, so worktrees work). The first is the default because a committed map is what the README leads with; `--private` is the thin-client case. A data folder outside the repository needs neither.

### The starter feature.json carries the commit rule
On a branch other than the default one, the starter has `commits.rule: { range: "<default>..HEAD" }`, so the first `mapo refresh` already finds the feature's commits. The default branch is origin's HEAD when it is known, else a local `main` or `master`; on the default branch itself no rule is written (a range from it would be empty) and the output says to add one. If `openspec/changes/<id>` exists it becomes the `spec`. Everything else (groups, components, edges) is left empty on purpose: that is the map, and it is judgment.

### No .env.example
The roadmap listed one. `config.json` already holds the repository path (as `repo`, relative to the data folder), and `.env` is only for a working directory that differs from both, so a file in the target repository would be one more thing to explain and to remove.

## Risks / Trade-offs

- **A wrong default in the ignore list hides something a reader wanted** (a `build/` folder that is real source). Mitigation: only patterns that match are written, each is printed with its reason and count, the config is plain JSON to edit, and ignoring never stops a component from showing its file.
- **A pattern missing that should be there** (a secrets file under a name not listed). Mitigation: the secrets list is conservative and documented as a starting point; the README tells readers to look at the list.
- **`.gitignore` is a file of the repository.** Mitigation: only in the default mode, only one line, never duplicated; `--private` touches none.

## Open Questions

- Should `init` offer to add what it would still suggest to an existing config (`--update`)?
- Should `validate` warn when a component's path matches the ignore list, since the page would then embed a file the owner meant to keep out?
