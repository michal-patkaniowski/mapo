# Roadmap

Ideas and decisions collected while designing codematrix, so they are not lost. The real usage will reorder this list.
Status: `[ ]` open, `[x]` done.

## MVP (done)
- [x] feature.json data model + vocabulary (extensible dimensions, component kinds, edge types)
- [x] CLI: validate, refresh, pin, build, all; data folder and repo configurable via env/.env
- [x] Derived layer from git: feature commits, actual status, per-component history (file or symbol/region), unmapped files, resolved spec refs
- [x] Spec references as locators (heading, quote, lines) with content hash and stale detection
- [x] Single-file viewer: swimlane graph, questions/risks/spec/flows/drift tabs, detail panel, flow stepper, light/dark, mobile
- [x] Code, commit diffs and scoped history embedded in the page; local-only commit labels
- [x] Detail panel resized by dragging; wrap-lines toggle
- [x] Syntax highlighting with a built-in tokenizer
- [x] Spec excerpts rendered as formatted markdown (safe), source references as highlighted code
- [x] `codematrix` runnable as a command (`npm link`, global install from GitHub, or `npm run codematrix`)
- [x] Self-hosted example: this project's own feature map, designed first, planned vs actual

## Next (likely first, driven by real use)
- [ ] `init` command: scaffold `.codematrix/`, `config.json`, `.gitignore` entries, `.env.example`
- [ ] `suggest-commits`: propose the feature's commit set from branch, PR, or commit-message pattern, instead of listing SHAs by hand
- [ ] CI check: `validate --strict`, fail on broken refs, optionally on stale refs; post a drift summary as a PR comment
- [ ] Publish the built HTML per PR (CI artifact first; GitHub Pages only for public repos, since Pages on private repos is a paid feature and public by default otherwise)
- [ ] Real JSON Schema validation (ajv) in CI, plus schema versioning and migrations (`schemaVersion`)
- [ ] Claude Code skill/slash command packaging (`skill/SKILL.md` exists as the authoring guide)
- [ ] Vocabulary governance: report of unclassified edge types; guidance for adding dimensions

## Spec tools
- [ ] Adapters that create requirement/scenario/task nodes from: OpenSpec (`proposal.md`, `design.md`, `tasks.md`, spec deltas), GitHub Spec Kit, Kiro, ADR/RFC folders
- [ ] Task checkboxes feed component status (tasks.md progress vs git)
- [ ] Locator repair: when a heading is renamed, suggest the new one

## Drift on relationships and code structure
- [ ] Optional per-language analyzers producing `derived` edges (imports/calls): TypeScript (ts-morph), PHP (nikic/php-parser), Angular templates. An analyzer declares which edge types it produces, so extensions stay declarative
- [ ] Edge provenance `authored | derived | inferred` + confidence, and an edge-level drift view (planned edge missing in code, code edge missing in design)
- [ ] Optional analyzer backed by an external code-graph index (inferred edges, confidence < 1). Not in core: keep codematrix portable
- [ ] Symbol-level history without `git log -L` heuristics; rename tracking (`--follow` for symbols)
- [ ] Method-level nodes inside a class (expand/collapse)

## Viewer
- [ ] Automated browser smoke test (without making the project depend on a browser library)
- [ ] Show uncommitted working-tree changes as a pseudo-commit for work in progress
- [ ] Cache the expensive git work per (path, head) so `refresh` stays fast on large repositories
- [ ] Better highlighting: more languages, regex literals, heredocs; or an opt-in vendored highlighter
- [ ] Timeline scrubber: how the map changed between the design PR and the implementation PRs (diff two versions of feature.json/derived.json)
- [ ] Edge routing around nodes, lane collapse, better layout for 50+ components, minimap
- [ ] Epic view: aggregate several features into one map
- [ ] Hotspots: churn x number of authors per component; ownership from CODEOWNERS
- [ ] Other dimensions to consider: test coverage per requirement from real reports, feature flags/config, DB migrations, external contracts, rollout steps
- [ ] Export: PNG/SVG, Markdown summary for PR descriptions
- [ ] Filter by author / by commit / by PR

## Human understanding (the original goal, later phases)
- [ ] Per-person review state ("I have read and understood this component"), saved with results. Needs design: committed per-user files vs. local storage vs. PR approvals; risk of feeling like surveillance. Out of the MVP on purpose
- [ ] Guided review path: suggested order of components for a reviewer (new -> modified, riskiest first)
- [ ] "Explain this component" using Claude with the spec excerpt, diff and relationships as context

## Open decisions
- [ ] Final name before the first public release (the current name collides with an existing GitHub project in the same niche; candidates under evaluation)
- [x] Licence: MIT (decided 2026-12-10)
