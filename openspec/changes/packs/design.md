# Design: Packs

## Three pieces

| Piece | What it is | Changes when |
|---|---|---|
| **Input contract** | The authored map (entities, typed fields) and the derived snapshot a feeder writes (status, facts, artifacts, stamp). | A new kind of source appears (a feeder). |
| **Output contract** | The four surfaces and the closed lists they understand: section types, artifact kinds, marks, rail sources, check types, status tones. | Mapo itself changes, with a spec. |
| **Pack** | Data that maps the input onto the output: words, fields, status set, tile, lanes, edge labels, details sections, rail, checks. | Anyone, with no code. |

The output is constant only if the input is generic, so most of the work is the input (phase 4), not the pack.

## Why data, and why a closed list

A built map is one HTML file that is sent around and opened offline, and the pack is embedded in it like the theme. A pack that carried script or
markup would run someone else's code from a file; themes already stop at tokens and CSS for the same reason. So:

- a pack chooses from lists defined here and validated by `mapo validate`; an unknown section type, mark, tone, artifact kind or check is an error;
- a template is text with `{name}` holes (below) and is set with `textContent`, never as HTML;
- a `link` artifact is `http`, `https` or a relative path, opened with `rel="noopener"`; a `markdown` artifact goes through the page's existing safe renderer.

The closed lists are also what keeps this from becoming a framework. Rule of thumb for adding to a list: a setting or a section type is added when
one of the three maps (Mapo's own, the day, the office) needs it, not for a pack somebody might write.

## The pack file

`packs/<id>/pack.json` for the built-in ones, `.mapo/pack.json` for a data folder's own (it names `"extends": "<id>"` and is merged over it, lists by `id`).
Chosen by `pack` in `config.json`, overridden by `pack` in a `feature.json`; no name means `code`. Embedded in the page whole.

```json
{
  "contract": 1,
  "id": "personal",
  "label": "Personal and office work",
  "drift": false,
  "feeders": ["progress"],
  "words": {
    "component": { "one": "thing", "many": "things" },
    "requirement": { "one": "outcome", "many": "outcomes" },
    "question": { "one": "thing to decide", "many": "things to decide" },
    "risk": { "one": "deadline or risk", "many": "deadlines and risks" },
    "decision": { "one": "decision", "many": "decisions" },
    "flow": { "one": "order", "many": "orders" },
    "footer": "{title} · {stamp}"
  },
  "status": {
    "initial": "todo",
    "values": [
      { "id": "todo",    "label": "To do",   "tone": "unbuilt" },
      { "id": "doing",   "label": "Doing",   "tone": "modified" },
      { "id": "waiting", "label": "Waiting", "tone": "unknown" },
      { "id": "done",    "label": "Done",    "tone": "new", "closed": true },
      { "id": "dropped", "label": "Dropped", "tone": "untouched", "closed": true }
    ]
  },
  "fields": [
    { "id": "owner",     "label": "Owner",      "type": "ref" },
    { "id": "waitingOn", "label": "Waiting on", "type": "ref", "multi": true },
    { "id": "due",       "label": "Due",        "type": "date" },
    { "id": "effort",    "label": "Effort",     "type": "duration" }
  ],
  "vocabulary": {
    "componentKinds": [{ "id": "person", "label": "Person", "glyph": "☺" }, { "id": "concept", "label": "Item", "glyph": "◌" }],
    "edgeTypes": [{ "id": "waits_on", "dimension": "dependency", "description": "A cannot move until B is done",
                    "label": "waits on", "inverseLabel": "blocks", "orders": "up" }]
  },
  "tile": { "sub": "{status} · {due}", "marks": ["question", "risk", "deferred"] },
  "lanes": { "capacity": 7 },
  "details": {
    "sections": ["lede", { "type": "facts", "fields": ["owner", "waitingOn", "due", "effort"] }, "open", "requirements", "relations", "flows", "references"]
  },
  "rail": ["questions", "risks", "requirements", "flows", "decisions", "structure", "notes"],
  "checks": [{ "type": "overdue", "field": "due" }, { "type": "load", "by": "owner", "over": 4 }, { "type": "capacity", "field": "effort" }]
}
```

| Key | Meaning |
|---|---|
| `contract` | The version of this format. A page that knows a lower number than the pack's draws what it knows, ignores the rest and `validate` warns. |
| `drift` | `true` (code): `planned` is compared with `actual`, and the planned chip, the drift marks, the Drift collection and the legend's drift rows are there. `false`: none of them. `planned` stays valid in a file and is ignored. |
| `feeders` | Which feeders `refresh` runs, in order (`git`, `progress`). A feeder that needs a repository is the only reason `refresh` needs one. |
| `words` | Names of the six entities (`one`, `many`), the `footer` template, and `marks` (below). The code pack holds every string the viewer shows today, so nothing is written in a view. |
| `status` | The legal values of `actual`. `tone` is one of the theme's existing status colours (`new`, `modified`, `deleted`, `untouched`, `unbuilt`, `missing`, `unknown`), so every theme works; `unbuilt` and `missing` are drawn dashed, as today. `closed` says the thing is finished (for `overdue` and `load`). `initial` is the status of a component no feeder said anything about. |
| `fields` | Typed keys that a component may carry. Types: `text`, `date` (ISO), `duration` (`40m`, `2h`, `1h30m`), `enum` (with `values`) and `ref` (a component id; `multi` for a list; `kind` to say which kind of component). A key that collides with a built-in one (`id`, `name`, `kind`, `group`, `role`, `path`...) is an error. |
| `vocabulary` | The same shape as `vocabulary.json`, merged by id: default < pack < the data folder's `vocabulary.json`. An edge type gains `label` and `inverseLabel`. A built-in kind can be re-labelled. |
| `tile` | `sub` is the line under the name (a template); `marks` is a list from the closed set `question`, `risk`, `deferred`, `size`, `test`, `drift`, `advice`. A mark that needs data the component does not have (`size` without a measure) is not drawn. |
| `lanes.capacity` | The number past which a lane is flagged (7 by default; `model-map`). |
| `details.sections` | An ordered list of section types (below). A string is the section with its defaults; an object adds `title`, `fields`, `empty`. |
| `rail` | An ordered list of collections (below); a string or `{ "id", "title" }`. |
| `checks` | A list from the closed set below. |

### Templates

`{name}` where name is one of `{title}`, `{id}`, `{kind}`, `{status}` (the label), `{stamp}`, `{when}`, a field id, or a `facts` label (not in v1). An
unknown name is an error in `validate`; a missing value is empty and the separators around an empty one (` · `) are dropped. There is no
logic, no formatting and no HTML. A date field is shown as the reader's locale's short date; a duration as `1h 30m`.

### Closed lists

- **Section types** (`details.sections`): `lede` (the role and note), `facts` (the listed fields and the snapshot's facts, as label and value), `open` (the
  open questions and risks that affect it), `requirements` (implemented and verified by; the two verbs come from `words`), `relations` (edges, with the
  edge type's label in each direction, names not ids, and the fields of type `ref` seen from both ends), `flows` (appears in), `references` (the
  spec excerpts: "Sources" in a pack that says so), `advice` (restructure advice and the results of checks). `empty`: `"note"` (a line says there is none) or `"hide"`.
- **Artifact tabs** follow the sections: one tab per artifact `group` the component has, in the order the group first appears, labelled by the group.
- **Rail sources**: `questions`, `risks`, `requirements` (today's "Spec"), `flows`, `decisions`, `commits` (only with git artifacts), `structure`,
  `drift` (only with `drift: true`), `notes`. The icon belongs to the source; a pack changes the title and the order, and leaves a source out to hide it.
- **Marks**: as above, with their meaning in `words.marks.<mark>` (`label`, `text`) so the help can explain each in the pack's terms.
- **Status tones**, **field types**, **artifact kinds**, **check types**: as in this document.

## The derived snapshot, in the model

`derived.json` is written by feeders and read by `core/model.cjs`, which builds the model the page is made from. **The model is the contract; the file
may carry more.** So `derived.json` stays at `0.1` with its git fields, and the model builder (`core/derive.cjs`, pure) turns a component's derived data into

```
status:    the value of `actual` (a status id of the pack)
facts:     [{ label, value, tone? }]
measure:   0..3 or absent (the three dots of "how much of it the feature wrote")
artifacts: [{ id, kind, group, title, at?, hash?, stale?, ...payload }]
```

A feeder that is not git writes `facts` and `artifacts` beside `actual` in the same file, and nothing else about the file changes. The git feeder's
data becomes (so the views stop reading `add`, `del`, `region`, `source`, `history`, `featureCommits` directly):

| Today (`DerivedComponent`) | In the model |
|---|---|
| `actual` | `status` (the code pack's values are today's) |
| `add`, `del`, `featureCommits` | `facts`: "In feature", "+12 / -3 lines (file), 2 commit(s)" |
| `lines`, `add` | `measure` |
| `source` (lines, blame, shas, region, truncated) | one artifact, `kind: "code"`, `group: "code"` |
| `history`, `historyTotal` | one artifact, `kind: "history"`, `group: "history"`, label `History (n)` |
| `RefResolution` (spec excerpts, hash, stale) | artifacts of `kind: "markdown"`, listed by the `references` section |
| `repo.head`, `generatedAt` | `stamp`, a string the feeder writes: the git feeder's is "code @ 1e9139e2" (a git word, and it lives with the git feeder), the progress feeder's is "snapshot 17 Dec"; the pack's `footer` template only places it |

Artifact kinds and their renderers: `code` and `history` are the views that exist (`codeView`, `historyView`), moved behind the kind; `markdown` and `text` use the
safe markdown renderer and `textContent`; `link` is an anchor; `table` is `{ columns: [..], rows: [[..]] }` as a plain table. `at` and `hash` are what staleness is
computed from, by the feeder, exactly as for a spec reference today. Tab ids in the address (`tab=code`) are the group ids, so an old address still works; a group
a component does not have is not offered, and an address naming one falls back to Overview.

## Feeders

```
feeder = { id, needs: ["repo"] | [], run(context) -> { components: { id: { actual?, facts?, artifacts?, measure? } }, stamp?, warnings } }
```

The interface lives in `lib/services/`, like the other ports (git and files are ports there). `refresh` runs the pack's feeders in order and merges
per component: the later `actual` wins, `facts` and `artifacts` are appended, the first stamp wins. A `git` feeder is the present refresh moved behind
this and must write the same `derived.json` byte for byte (the golden). A pack without `git` in `feeders` never calls git, never asks for a repository
(`--repo` and `repo` are not read) and `derived.repo` is absent.

**`progress`**: `<feature>/progress.json`, `{ "schemaVersion": "0.1", "statuses": { "<component id>": { "status": "done", "at": "2026-12-18T10:00" } } }`. It is
the reader's progress, not authored design and not read from anywhere, so it is its own file (like `threads/`). An unknown id or a status the pack lacks is
a warning; a component not in it has the pack's `status.initial`. Setting it from the page through `mapo serve` is a later change.

## Relations without lines

A `ref` field is a relation: `owner: "x-marek"` means the component is related to `x-marek`. By default it is **not drawn**. The model gets it as an edge with
`drawn: false` and a type that is the field's id; selecting the person lights the tiles that point to it (the way selecting a tile lights its neighbours),
the details card shows it in both directions ("Owner of: ..."), and no line crosses the chart. A field with `"edge": "waits_on"` is drawn as that edge type.
This is what turns the office map's 18 lines into four marks. Needs a check in the browser that lighting tiles without a line reads well (open question 1).

## Checks

A check yields **advice** items of source `check` (the shape of `Advice` in `core/structure.cjs`), so they are in the Structure list and are marks on the tiles
they concern, and `mapo validate` prints them as warnings.

- `capacity` `{ field }`: the sum of the field (a `duration`) over the components in a lane whose status is not `closed` is more than the lane's `capacity`
  (a duration on the group, in `feature.json`); the same for the whole map with `capacity` on the feature. "Over by 40m". A lane with no capacity is not checked.
- `overdue` `{ field }`: a component whose date field is before the snapshot's time (`derived.generatedAt`, **not the reader's clock**, so a page says the
  same to everyone and a test is repeatable) and whose status is not `closed`.
- `load` `{ by, over, field? }`: an owner (a `ref` or a `text` field) with more than `over` open components (or, with `field`, more than `over` of it) in all
  lanes. The result names the lanes ("5 open in 3 lanes"). It is attached to the person's tile when `by` is a `ref`, and to the list only when it is text.

The lane count of 7 stays in `structure` and is `lanes.capacity`.

## The code pack is today's

`packs/code/pack.json` holds, as data, what is in the views today: the six entity names, `STATUS_LABEL` as the status values (tones are the same words),
`drift: true`, `feeders: ["git"]`, the sections Spec / Requirements / Open questions & risks / Appears in flows / Relationships in today's order, the rail in
today's order, the help text, the footer `{title} · {stamp}`. A map with no `pack` is drawn as before; the golden `model.json` and `shell.html` are
the proof, and they are not allowed to change in any phase. The one exception is phase 1: the embedded pack adds bytes to `shell.html` and a `pack`
to `model.json`; the golden is regenerated once, with the pack as the only difference, and reviewed as that alone.

## Tests

The three maps are the contract:

- **Unit**: `core/pack.cjs` (validate, merge by id, templates, tones, closed lists), the model builder (status, facts, artifacts from a git `derived.json` equal to
  what the views used to read), each check, the progress feeder, `refresh` without a repository.
- **Golden**: Mapo's own map (code pack, unchanged) and one for each example.
- **Browser** (Playwright, as the other pages): each of the three pages loads with no console error; a component can be selected; the details card has the pack's
  section titles in order; the rail has the pack's collections; the day and the office pages' visible text contains none of `commit`, `not built`, `code @`, `Spec`,
  `lines`, `path`, `diff` (a word list kept in one place).
- **A word test**, in the style of `test/architecture.test.mjs`: the files of `viewer/` and `core/` are scanned for a list of strings that belong to the code
  pack (the old `STATUS_LABEL` values, "Appears in flows", "No code yet", "code @", "Open questions & risks"...), and fail unless the file is on a short allowlist with
  a reason (the `code` and `history` renderers legitimately talk about commits and blame). The list can only shrink, like `known` in the architecture file.

## Risks

- **A configuration language grows.** The guard is the closed lists and the rule that a setting needs one of the three maps. A new list entry is a spec change.
- **Phase 4 is the large one** (the views stop reading git fields). Slice it so that each step leaves the golden unchanged: first add the generic fields to the
  model beside the old ones, then move one view at a time, then remove the old reads.
- **Byte-identical output** for the code pack is a constraint on every phase, not a goal at the end.
- **Untrusted packs.** A pack in a data folder someone else committed is data like a theme: validated, text-only, closed lists. The page makes no request it does not make today.

## Open questions

1. Does lighting tiles with no line between them read well? If not, a `ref` field is drawn as a short tick on the tile instead ("waiting on Marek"), and the highlight stays.
2. `drift` for a non-code map: "planned this morning, done by evening" is a real thing to show. Left off here; a later change can define planned against actual for status.
3. One `progress.json` or one per author, as `threads/`? A day belongs to one person; a team's does not. Start with one.
4. Do fields belong on questions and risks ("waiting for Ewa" is an owner)? Probably yes, by `on: [...]`; left out to keep the first slice small.
5. Is "pack" the right word, next to "theme" and "vocabulary"? It is the one used in `docs/universal-mapo.md`; renaming is cheap before anything is built.
6. Where packs from outside the repository live (a folder of the user's, a package), and whether a pack may extend a pack that is not built in.
