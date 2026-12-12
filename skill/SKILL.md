---
name: mapo-feature-map
description: Create or update a mapo feature.json (the interactive feature map) from a spec/design and the commits that implement it. Use when a design PR or implementation PR needs its map written or refreshed.
---

# Writing a mapo feature map

mapo shows one feature on one screen. You write `feature.json` (the judgment); the tool derives the rest from git.
Never write `derived.json`; run `mapo refresh`.

## Steps

1. Find the spec (OpenSpec change, Spec Kit, Kiro, ADR, plain design doc) and the feature's commits (`git log`, PR).
2. Run `mapo init <id>` if the data folder does not exist yet (it writes `config.json`, the `.gitignore` line and a starter `feature.json` with a commit rule and the spec folder it found), then fill `<MAPO_DIR>/features/<id>/feature.json` (default dir `.mapo`). Shape: `schema/feature.schema.json`.
3. Fill, in this order:
   - `groups`: 4-6 swimlanes in data-flow order (e.g. entry, gating, write path, persistence, tests).
   - `components`: one per class, function, module (file), table, test or document that matters. Give each `id`, `name`, `kind`, `group`, `role` (one sentence: what it does *here*), `planned`, and a real `path` (+ `symbol`, or `region` and `anchor`).
   - `edges`: relationships that explain the flow (`calls`, `dispatches_to`, `reads`, `writes`, `passes_to`, `depends_on`, `tests`). Only ones that help someone understand; not every import. The edge goes **from the one that uses to the one that is used** (`from` calls `to`). Write the `calls` between the components of a lane too, not only across lanes: the viewer orders the boxes of each lane by them (callers above callees), so a master that calls three others stands above them, and a map with no such edges shows its lanes in the order you wrote the components. Still write the entry points first among `components`; that order is the tie-break, and the only order if `layout.orderByFlow` is `false`.
   - **One pair, one edge.** A call already implies a dependency and a data flow (the arguments and the result), so do not add `imports`, `depends_on` or `passes_to` for a pair that has a `calls` edge. The *passive* dimensions are for what a call does not say: `imports`, `depends_on`, `inherits` (needed, never run: a type, a config, a base class) and `reads`, `writes`, `passes_to` (data that moves outside a call: state read or written, a message passed).
   - `requirements`, `questions`, `risks`, `decisions`, `flows` (3-10 steps each, each step names a component).
   - `commits`: either a `rule` (`{ "range": "main..HEAD" }`, or a `match` on the subject; `mapo refresh` then adds the commits to `items` itself) or `items` listed by hand, with a short `note` where the commit message is not self-explanatory. Prefer the rule when the feature lives on a branch; notes on items stay yours.
4. Run `mapo validate`, then `mapo refresh`, read the warnings and the Drift tab, fix, then `mapo build`.

## Rules

- **`planned` comes from the design, not from the code.** In a design PR every component is `new`/`modified`/`untouched` as the design says, with no commits yet. In an implementation PR keep `planned` as designed; components you add because the design missed them get `planned: "unplanned"`. Do not rewrite `planned` to match what was built: the difference is the point.
- **Components not built yet** have no `path` (kind `concept`). Use `deferred: true` only when the postponement was a decision.
- **Never invent a path or symbol.** Check it exists (`git show <head>:<path>`); `refresh` warns when it cannot find one.
- **Every claim points at the spec** with `refs: [{ "doc", "heading" }]` (or `quote`). Prefer headings; avoid line numbers. `./x.md` is relative to the feature folder, anything else to the repo.
- **Questions** need `affects` (components or flow steps `flowId.stepId`). A `resolved` question needs `resolvedBy` pointing at a decision with a `rationale`.
- **Risks** have `severity` (low/medium/high), `status` (open/mitigated/accepted), `mitigation`, `affects`.
- **Ids** are unique across the whole file (components, requirements, questions, risks, decisions, flows).
- If an edge type is missing from the vocabulary, add it to `<dir>/vocabulary.json` with a `dimension` instead of using an unknown name. Give it `"orders": "down"` if its `from` is above its `to` in the structure (A invokes B), `"up"` for the reverse (A returns to B); without `orders` it does not affect where boxes stand.
- If you could not verify something (a status, a root cause), write it as a question, not as a fact.

## Updating after implementation work

Add new commits to `commits.items` (or let the `commits.rule` do it on `mapo refresh`), add components the design did not foresee (`planned: "unplanned"`), tick questions that were settled (add the decision), re-run `refresh`, and read Drift: every "not built" or "not in design" entry deserves either a note in the PR or a new question.
