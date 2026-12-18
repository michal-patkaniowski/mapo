## ADDED Requirements

### Requirement: A pack is data, chosen by name
Mapo SHALL present a map according to a pack: a JSON file with `contract: 1` that holds no code and no markup and chooses only from the lists Mapo defines. The pack comes from `pack` in a `feature.json`, else `pack` in `config.json`, else `code`. A pack in the data folder (`.mapo/pack.json`) names the pack it `extends` and is merged over it (lists by `id`). The pack SHALL be embedded in the built page, which SHALL make no request it did not make before.

#### Scenario: No pack
- **WHEN** neither the map nor `config.json` names a pack
- **THEN** the page is drawn with the `code` pack, with the same words, sections, tabs and rail it had before packs existed

#### Scenario: A feature names a pack
- **WHEN** `config.json` says `"pack": "code"` and one `feature.json` says `"pack": "personal"`
- **THEN** that feature is drawn with `personal` and the others with `code`

#### Scenario: A pack of the folder
- **WHEN** `.mapo/pack.json` says `{ "extends": "personal", "words": { "flow": { "one": "plan", "many": "plans" } } }`
- **THEN** the page uses `personal` with flows called "plan" and "plans"

#### Scenario: A name that is not a pack
- **WHEN** a map says `"pack": "garden"` and there is no such pack
- **THEN** `mapo validate` reports an error that names the packs there are

### Requirement: A pack chooses from closed lists
A pack SHALL name only section types, artifact kinds, marks, rail sources, status tones, field types and check types that Mapo defines, and `mapo validate` SHALL report an error for any other. A pack SHALL NOT define a new entity: the entities are component, edge, requirement, question, risk, decision and flow, which a pack can rename.

#### Scenario: An unknown section
- **WHEN** a pack's `details.sections` contains `"chart"`
- **THEN** `mapo validate` reports an error that names `chart` and lists the section types

#### Scenario: A mark needs data
- **WHEN** a pack lists the mark `size` and a component has no measure
- **THEN** no mark is drawn on that component and nothing is reported

### Requirement: The contract is versioned
A pack SHALL carry `contract`. A page SHALL draw what it knows of a pack with a higher number, ignore the rest and not fail, and `mapo validate` SHALL warn that the pack is newer than this Mapo.

#### Scenario: A newer pack
- **WHEN** a pack says `"contract": 2` and has a section type this Mapo does not know
- **THEN** `validate` warns, the section is left out, and the rest of the card is drawn

### Requirement: Templates are text
A template (`tile.sub`, `words.footer`) SHALL be text with `{name}` holes, where a name is `title`, `id`, `kind`, `status`, `stamp`, `when` or a field of the pack. It SHALL be set as text, never as markup, SHALL contain no logic, and SHALL drop the separators around a value that is empty.

#### Scenario: A hole with no value
- **WHEN** `tile.sub` is `"{status} · {due}"` and a component has no `due`
- **THEN** its line says `To do`, with no separator

#### Scenario: Markup in a field
- **WHEN** a component's `due` text contains `<img src=x onerror=alert(1)>`
- **THEN** it is shown as those characters and nothing runs

#### Scenario: An unknown name
- **WHEN** a template says `{colour}` and the pack has no such field
- **THEN** `mapo validate` reports an error that names it

### Requirement: The words come from the pack
Every word the page shows that depends on the subject - the names of the six entities, the status labels, the sections' titles, the rail's titles, the legend and the "How to read this" text, the footer - SHALL come from the pack, and the viewer's own files SHALL hold none of the `code` pack's. The `code` pack SHALL hold today's words exactly.

#### Scenario: A page that is not about code
- **WHEN** the day map is drawn with `personal`
- **THEN** the visible text of the page has none of `commit`, `not built`, `code @`, `Spec`, `lines`, `path`, `diff`, and says "To do", "thing to decide" and "order" where the code pack says "not built", "open question" and "flow"

#### Scenario: A word of the code pack in the viewer
- **WHEN** a file of `viewer/` or `core/` outside the allowlist contains `Appears in flows`
- **THEN** the word test fails and names the file

### Requirement: Status is the pack's, and is derived
The legal values of a component's `actual` SHALL be the `status.values` of its pack, each with a label and a `tone` that is one of the theme's status colours, so every theme draws every pack. A status of `unbuilt` or `missing` tone is drawn dashed. A component no feeder said anything about SHALL have `status.initial`. `actual` SHALL NOT be a field of `feature.json`.

#### Scenario: Done
- **WHEN** `progress.json` says `t-shop` is `done` and the pack's `done` has tone `new`
- **THEN** the tile's stripe has the colour of `new` in the current theme, its box is not dashed and its line says `Done`

#### Scenario: Nobody said
- **WHEN** a component is not in `progress.json`
- **THEN** it has the status `todo`, the pack's `initial`

#### Scenario: A status the pack does not have
- **WHEN** `progress.json` says `t-shop` is `finished` and the pack has no such status
- **THEN** `refresh` warns, names the legal values and gives the component the initial status

### Requirement: Drift can be off
A pack with `drift: false` SHALL NOT show the planned chip, the drift marks, the Drift collection or the drift rows of the legend, and SHALL NOT compare `planned` with `actual`. `planned` SHALL remain valid in `feature.json` and be ignored.

#### Scenario: Personal
- **WHEN** a map with `personal` has components with `planned: "new"`
- **THEN** none of them shows "not in the design", "differs from the plan" or a drift mark, and the rail has no Drift

### Requirement: Fields are typed
A pack MAY declare fields for components, each with a type of `text`, `date`, `duration`, `enum` (with `values`) or `ref` (with `multi` and `kind` optional). `mapo validate` SHALL report an error for a value of the wrong type, for a key that is the name of a built-in key, and for a `ref` that is not a component (or not one of the stated kind). A key that is not declared SHALL be accepted as before.

#### Scenario: A date
- **WHEN** a component has `"due": "next week"` and `due` is a `date`
- **THEN** `validate` reports an error that names the component and the field

#### Scenario: A duration
- **WHEN** a component has `"effort": "1h30m"`
- **THEN** it is read as 90 minutes and shown as `1h 30m`

#### Scenario: A reference to nothing
- **WHEN** `"owner": "x-zbyszek"` and there is no such component
- **THEN** `validate` reports an error

#### Scenario: A key that collides
- **WHEN** a pack declares a field `name`
- **THEN** `validate` reports an error that it is a built-in key

### Requirement: A reference is a relation that is not drawn unless it is told to be
A field of type `ref` SHALL make the component related to the one it names, in both directions, without a line on the chart. Selecting the named component SHALL light the components that refer to it; the details card of each SHALL show the relation under the field's label and from the other end ("Owner of: ..."). A field with `edge` set to an edge type SHALL be drawn as that edge.

#### Scenario: Eighteen deliverables, four people
- **WHEN** every deliverable of the office map has `owner` or `waitingOn` naming a person and the fields have no `edge`
- **THEN** the chart has no line to a person, and selecting Marek lights every tile that names him

#### Scenario: Drawn when asked
- **WHEN** `waitingOn` is declared with `"edge": "waits_on"`
- **THEN** each reference is a `waits_on` line, as an authored edge of that type is

### Requirement: An edge has a name in each direction
An edge type MAY carry `label` and `inverseLabel`. The details card SHALL show a relation by the label for the component it starts from and by the inverse label for the one it ends at, and SHALL show the other component's name, not its id.

#### Scenario: Waits on, blocks
- **WHEN** `t-tomatoes waits_on t-shop` and `waits_on` has the labels "waits on" and "blocks"
- **THEN** the card of `t-tomatoes` says "waits on - Shop: tomatoes + lunch" and the card of `t-shop` says "blocks - Peel the tomatoes"

#### Scenario: No label
- **WHEN** an edge type has no label
- **THEN** the card shows the type's id, as it does today

### Requirement: The tile is drawn from the pack
A tile SHALL show the component's name, its kind's glyph, the pack's `tile.sub` template as the line under the name, the marks the pack lists, and a stripe in the tone of its status. A lane SHALL be flagged past `lanes.capacity` tiles (7 by default).

#### Scenario: The sub-line
- **WHEN** `tile.sub` is `"{status} · {due}"` and a component is `doing`, due 2026-12-18
- **THEN** the line under its name says `Doing · 18 Dec`

#### Scenario: Capacity
- **WHEN** a pack says `"lanes": { "capacity": 5 }` and a lane has six tiles
- **THEN** the lane is flagged crowded, and a lane of five is not

### Requirement: The details card is built from sections
The details card of a component SHALL be its header (name, kind glyph, status, lede) and then the pack's `details.sections` in order. The section types are `lede`, `facts`, `open`, `requirements`, `relations`, `flows`, `references` and `advice`. A section with nothing to show SHALL follow its `empty` (`note` or `hide`). The `code` pack's sections SHALL produce the card as it is today.

#### Scenario: Order and titles
- **WHEN** the pack lists `["lede", {"type":"facts","fields":["owner","due"]}, "open", "relations"]`
- **THEN** the card has, in that order, the role, a Facts block with the owner and the due date, the open questions and risks, and the relations

#### Scenario: Empty
- **WHEN** a component has no relations and the section's `empty` is `hide`
- **THEN** the card has no Relations block

#### Scenario: The code card
- **WHEN** a map with no pack is built
- **THEN** its details cards are the same HTML as before packs

### Requirement: Evidence is attached to a component as artifacts
The derived snapshot of a component MAY carry artifacts: `{ kind, group, title, at?, hash?, stale? }` and the payload of the kind, where the kinds are `code`, `history`, `markdown`, `text`, `link` and `table`. The card SHALL have an Overview tab and one tab for each group a component has, labelled by the group, whether or not the component has a `path`. A `link` artifact SHALL be `http`, `https` or relative and SHALL open with `rel="noopener"`; `markdown` SHALL be drawn by the page's safe renderer.

#### Scenario: A component with no code but a ticket
- **WHEN** a component has an artifact `{ kind: "link", group: "ticket", title: "PROJ-123", url: "https://example.com/PROJ-123" }`
- **THEN** its card has a tab "ticket" with that link

#### Scenario: An address
- **WHEN** a page is opened at `#component:c-main&tab=code`
- **THEN** the Code tab of that component is open, as before

#### Scenario: A tab the component does not have
- **WHEN** a page is opened at a tab the component has no artifact group for
- **THEN** the Overview tab is shown

#### Scenario: A link that is script
- **WHEN** an artifact's url is `javascript:alert(1)`
- **THEN** it is not an anchor, and `validate` or `refresh` reports it

### Requirement: The model is the contract between feeders and the page
`derived.json` SHALL stay readable as it is (`schemaVersion` `0.1`). The model built from it SHALL give each component a `status`, `facts`, an optional `measure` and `artifacts`, with the git feeder's data expressed in them: its source as a `code` artifact, its history as a `history` artifact, its line counts as facts and the measure. The views SHALL read these and not the git fields.

#### Scenario: A map from before
- **WHEN** a `derived.json` written before this change is built with the `code` pack
- **THEN** the page is the same as before, without a new `refresh`

#### Scenario: A feeder that is not git
- **WHEN** a feeder writes `facts` and `artifacts` for a component beside its `actual` and no git fields
- **THEN** the page shows them and nothing breaks for want of `add`, `del` or `region`

### Requirement: Feeders produce the snapshot, and a repository is needed only by one that asks
`refresh` SHALL run the feeders a pack names, in order, and merge per component (the later `actual` wins, `facts` and `artifacts` are added, the first `stamp` wins). A pack whose feeders do not need a repository SHALL need none: `--repo` and `repo` are not read, git is not run and `derived` has no `repo`. The `git` feeder SHALL write the `derived.json` it wrote before, byte for byte.

#### Scenario: No repository
- **WHEN** `refresh` runs for a map with `personal` in a folder that is not a git repository
- **THEN** it succeeds, writes `derived.json` with no `repo`, and the page's stamp says `snapshot` and the date, not `code @`

#### Scenario: Git as before
- **WHEN** `refresh` runs for the `code` pack on the golden repository
- **THEN** `derived.json` is identical to the golden

#### Scenario: Two feeders
- **WHEN** a pack lists `["git", "progress"]`, git says a component is `modified` and `progress.json` says `done`
- **THEN** its status is `done`, and its code and history are still there

### Requirement: The progress feeder
`progress.json` of a feature, `{ "schemaVersion": "0.1", "statuses": { "<id>": { "status", "at"? } } }`, SHALL give components their status. It is the reader's progress and not authored design, so it is not in `feature.json`. An id that is not a component, or a status the pack lacks, SHALL be a warning and not stop the build.

#### Scenario: An unknown id
- **WHEN** `progress.json` names `t-nothing`
- **THEN** `refresh` warns and the rest is applied

### Requirement: The rail is the pack's list of collections
The rail SHALL show the pack's `rail` collections in order, each with its title (the pack's, else the source's) and its count, from the sources `questions`, `risks`, `requirements`, `flows`, `decisions`, `commits`, `structure`, `drift` and `notes`. A source the pack does not list SHALL NOT be shown. `commits` SHALL be shown only for a map that has git artifacts and `drift` only for a pack with `drift: true`; the icon belongs to the source.

#### Scenario: A day
- **WHEN** `personal` lists `questions` as "To decide" and `risks` as "Deadlines"
- **THEN** the rail has those two titles, no Spec, no Commits and no Drift

#### Scenario: The code rail
- **WHEN** a map with no pack is built
- **THEN** the rail has Questions, Risks, Spec, Flows, Commits, Structure, Drift and Notes in that order

### Requirement: Checks produce advice
A pack MAY list checks of the types `capacity`, `overdue` and `load`; each result SHALL be advice of source `check`, shown in the Structure collection and as a mark on the components it concerns, and printed by `mapo validate` as a warning. `overdue` SHALL compare with the time of the snapshot (`generatedAt`) and not the reader's clock, and SHALL ignore a component whose status is `closed`.

#### Scenario: Over capacity
- **WHEN** a lane has `capacity: "3h"` and its open components have efforts of 2h, 1h and 40m
- **THEN** the Structure list says the lane is over by 40m and names the components

#### Scenario: Closed things do not count
- **WHEN** the 2h component is `done`
- **THEN** the lane is not over capacity

#### Scenario: Overdue
- **WHEN** a component is due 2026-12-10, is `doing`, and the snapshot was taken on 2026-12-17
- **THEN** it is reported overdue, however the reader's clock stands

#### Scenario: Load
- **WHEN** `load` is `{ "by": "owner", "over": 4 }` and Marek owns five open components in three lanes
- **THEN** the Structure list says "Marek: 5 open in 3 lanes" and his tile carries the mark

### Requirement: The picture and the footer use the stamp
The footer of the page and of an exported picture SHALL be the pack's `words.footer` template with the snapshot's stamp, so a map with no repository does not say `code @`.

#### Scenario: A picture of the day
- **WHEN** `mapo image` is run for the day map
- **THEN** its footer reads the title, `snapshot 17 Dec` and Mapo's line, and has no `code @`

### Requirement: The three maps test the contract
Mapo's own map (the `code` pack), `examples/day` and `examples/office` (the `personal` pack) SHALL each be built, validated with no error and no warning, and opened in the browser tests, where each page loads without a console error, a component can be selected and the pack's sections and rail are present. A change to a pack, a section type or a feeder SHALL NOT be accepted that breaks one of the three.

#### Scenario: One change, three maps
- **WHEN** a section type is changed
- **THEN** the golden and the browser test of every one of the three maps run, and one that no longer matches fails the build
