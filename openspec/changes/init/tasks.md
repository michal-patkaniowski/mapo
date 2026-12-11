## 1. Detection
- [x] 1.1 `detectIgnore`: the rules, only patterns that match a tracked file, counts and reasons (pure, tested)
- [x] 1.2 `defaultBranch`; the data folder's place relative to the repository

## 2. Command
- [x] 2.1 `planInit` / `applyInit`: config, folders, git ignore line or exclude, starter feature; never overwrites; dry run
- [x] 2.2 `mapo init [id] [--private] [--dry-run]` and its report (what was written, kept, found, and why)

## 3. Quality
- [x] 3.1 Tests: detection, real repositories (fresh, twice, existing config, private, outside, not a repo), the starter validates, the command end to end into `all`
- [x] 3.2 README (quick start, thin client, commands, what `ignore` is), the authoring skill, ROADMAP

## 4. Later (not in this change)
- [ ] 4.1 `init --update`: add what it would still suggest to an existing config
- [ ] 4.2 `validate` warns when a component's path matches the ignore list
