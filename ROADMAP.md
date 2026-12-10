# Roadmap

Ideas and decisions collected while designing Mapo, so they are not lost. The real usage will reorder this list.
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
- [x] `mapo` runnable as a command (`npm link`, global install from GitHub, or `npm run mapo`)
- [x] Self-hosted example: this project's own feature map, designed first, planned vs actual

## Next (likely first, driven by real use)
- [ ] `init` command: scaffold `.mapo/`, `config.json`, `.gitignore` entries, `.env.example`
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
- [ ] Optional analyzer backed by an external code-graph index (inferred edges, confidence < 1). Not in core: keep mapo portable
- [ ] Symbol-level history without `git log -L` heuristics; rename tracking (`--follow` for symbols)
- [ ] Method-level nodes inside a class (expand/collapse)

## Viewer
- [x] Resizable left panel; the tab bar wraps instead of scrolling; double-click fits the tabs; both panels share one width rule (OpenSpec change `sidebar-fit`)
- [ ] Collapse the left panel to a thin strip (left out of `sidebar-fit` on purpose)
- [ ] **Theming and branding: every Mapo can be styled as its owner wants, independent of its data.** Agreed: JSON tokens (including every status colour) plus an optional `theme.css`, one theme per data folder with a per-feature override, configurable logo/favicon/title, a fixed "powered by Mapo" line with an optional link to the team's own instructions, standard presets `light`, `dark`, then `modern` and `spectacular` (phase 2: card style, motion, depth; `spectacular` = animation, 3D, immersion, target found from prototypes) as a graph-style parameter with a reader-side picker. Display is kept apart from the data model (scene and renderer). Design: `openspec/changes/theming/` (merged; phase 1 done: tokens, brand, presets light/dark, validation, scene/renderer split; phase 2 = OpenSpec change `graph-styles`: modern, spectacular and immersive styles, the reader's picker, panel motion; prototypes tried on four real maps, design in review).
- [ ] Automated browser smoke test (without making the project depend on a browser library)
- [ ] Show uncommitted working-tree changes as a pseudo-commit for work in progress
- [ ] Cache the expensive git work per (path, head) so `refresh` stays fast on large repositories
- [ ] Better highlighting: more languages, regex literals, heredocs; or an opt-in vendored highlighter
- [ ] Timeline scrubber: how the map changed between the design PR and the implementation PRs (diff two versions of feature.json/derived.json)
- [ ] Edge routing around nodes, lane collapse, better layout for 50+ components, minimap
- [ ] Epic view: aggregate several features into one map (builds on the work-items item below)
- [ ] **The wider picture: epics, tickets and pull requests next to the map.** The left panel shows the map's own questions, risks, spec and commits, but a feature rarely stands alone: an epic spans several tickets and pull requests that depend on each other, and a map made for one small task should still show where that task sits. Refinement:
  - a **Work** tab in the left panel (and a count chip in the header): a tree of the epic, its tickets and its pull requests, each with title, status, owner and a link, plus dependency arrows between them (blocked by, follows, shares a branch). The current map's own ticket and pull requests are highlighted so a reader sees "this task, inside that epic, next to those PRs";
  - **authored first**: `feature.json` gets `links` (kind `epic`, `ticket` or `pr`, id, url, optional title, status and `dependsOn`), so it works with any tracker, like Mapo is already spec-tool-agnostic. An assistant skill can fill it in from a ticket key in the branch or PR title;
  - **then optional read-only adapters** behind a small interface: GitHub pull requests through `gh` (title, state, review state, checks, base and head, commits), Jira and others with the token in the environment and never in the repository. `refresh` stores a snapshot in `derived.json` so the page still works offline, and labels it with when it was taken;
  - **pull requests tied to components**: a PR's commits are already mapped to components, so selecting a PR lights up what it touches, and a component's detail lists the PRs that changed it;
  - **across maps**: a ticket or PR that has a Mapo map of its own links to it (a relative link when the maps are published together). The epic view then aggregates those maps: a component shared by two tickets is shown once, with the drift of each.

  Open questions: where the ticket-to-feature link lives (in `feature.json`, in a ticket key in the branch name or a commit trailer, or both); ticket titles and PR text are embedded in the page, the same disclosure as source code, so the README warning must cover them; how to label a stale snapshot; a PR that belongs to two features; authentication for private trackers when `refresh` runs in CI.
- [ ] Hotspots: churn x number of authors per component; ownership from CODEOWNERS
- [ ] Other dimensions to consider: test coverage per requirement from real reports, feature flags/config, DB migrations, external contracts, rollout steps
- [ ] Export: PNG/SVG, Markdown summary for PR descriptions
- [ ] Filter by author / by commit / by PR

## Human understanding (the original goal, later phases)
- [ ] Per-person review state ("I have read and understood this component"), saved with results. Needs design: committed per-user files vs. local storage vs. PR approvals; risk of feeling like surveillance. Out of the MVP on purpose
- [ ] Guided review path: suggested order of components for a reviewer (new -> modified, riskiest first)
- [ ] "Explain this component" using Claude with the spec excerpt, diff and relationships as context

## Review loop (insights from navigating a real map)
Reading a map raises questions the page cannot take an answer to, and teams that review with their own spec-conformance and
code-review skills have nowhere to put the results. Both are the same need: **annotations on a map's entities** (components,
questions, risks, requirements), written by a person or produced by a tool, anchored to something stable, with a status, that
flow back into the map. Refinement of the two ideas, to be designed as one capability (OpenSpec change first):

- [ ] **Notes and answers from the page.** A reader can attach a note to a component, question, risk or requirement: an answer, a request for more information, a nit, a blocker. Notes are kept in the browser while editing and exported as a small file (`notes/<name>.json` in the feature folder, committed with the map) or copied as a ready-made prompt. Mapo itself stays deterministic and makes no model calls: `mapo refresh` merges the notes into the map (open, addressed, dropped), and **a skill or an assistant does the resolving**, reading the open notes together with the map, answering a question with a decision, editing `feature.json`, or replying in the note. A note is anchored by entity id plus, for code, the component's path and region, so it survives a refresh and can be shown in the Code tab next to the lines it is about.
- [ ] **Review mode for other people's pull requests.** The same notes, used while walking a map of someone else's change: navigate the functionality, answer or ask on the spot, and at the end `mapo review` turns the notes into a review draft (a Markdown summary plus line-anchored comments from the component paths and blame) to post with `gh` or paste. Needs a map for the PR first, which an assistant skill can draft from the spec and the diff. Per-person state ("I have read this") and the guided review path below build on the same notes file.
- [ ] **Findings from the team's own checks.** Teams customise their spec and review skills (engineering conformance, code review against the design). `mapo` should let a user configure which of them feed the map, so findings, nits and blockers become map objects instead of text in a chat. Shape: a `findings` file per tool in the feature folder (`findings/<tool>.json`), each finding with id, severity (blocker, major, nit, info, extensible in the vocabulary), text, rule, the component or file and lines it concerns, the tool and the commit it was run at. `refresh` **ingests** these files and attaches them to components by id or by path and region, marks them stale when the code under them changed since the run (like a spec reference that changed since it was pinned), and replaces only that tool's findings on a re-run. Running a check is opt-in (`mapo refresh --run <check>` for commands listed in `config.json`); the default never runs a model, which would be slow, costly and non-deterministic. The shipped `skill/SKILL.md` documents the file format so any skill can produce it.
- [ ] **Viewer for annotations.** One new kind of node (`finding`, with `source: person | <tool>`), a Findings tab with filters by severity, status and source, severity badges on components next to the question and risk badges, a "blocking" count in the header, and the notes and findings of a component in its detail panel. Notes and findings share status values (open, addressed, waived, stale) so the viewer treats them alike.

Open questions for the design:
- Where do notes live so several reviewers can add theirs without conflicts: one file per author, or one per note?
- Notes from other people are untrusted text when turned into a prompt for an assistant; the exported prompt must mark them as data, never as instructions.
- Should a finding be able to block `validate --strict` in CI (a blocker finding fails the check), or stay informational?
- Does the run-a-check configuration belong in `config.json` (commands) or only in skills (Mapo ingests, never executes)? The safer default is ingest only.

## Open decisions
- [x] Name: Mapo, the feature mapper (decided 2026-12-10; the command is `mapo`, `featuremapper` is an alias; the npm package is `mapo-cli`)
- [ ] Logo: a simple geometric mark for the favicon and header, plus an optional hippo mascot for README and empty states (see Viewer > Branding)
- [x] Licence: MIT (decided 2026-12-10)
