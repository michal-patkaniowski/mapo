# Mapo beyond code: what we decided, what we tried, what to change

Written 17 Dec 2026 after a strategy session and two spikes. The change that follows from it is `openspec/changes/packs`; this is the evidence and the
reasoning that the changes should come from. Where this and a change disagree, the change wins.

## 1. The idea

Mapo today is a *feature mapper* for teams that build with AI. The part that is worth more than that is the
**presentation**: one page where a person can take in a complicated thing: tiles in lanes (at most 7 in a lane), what
depends on what, open questions and risks on the exact tiles they concern, decisions with reasons, flows to walk
through, and a picture to share. None of that is about code. Code is the first thing that feeds it.

Thesis for the wider use: AI made *producing* things cheap, so **understanding is the bottleneck**. Models do not give
people a persistent, shared, inspectable picture of something; a map that lives outside the model does.

## 2. Decisions taken in the session

| Decision | Why |
|---|---|
| **Keep it in Mapo, as packs; no spinoff.** A pack is a folder (vocabulary, status words, authoring skill, examples). | One viewer and one data model is the only way to stay consistent. The spikes needed zero code changes, so a fork would duplicate everything and fix every bug twice. Sprawl comes from separate products, not from a folder. |
| **Split off only the hosted consumer product, later**, as its own repo that uses Mapo as a library. | Accounts, billing, server-side model calls and privacy are a different product. Only after the experiment in section 7 says there is demand. |
| **Keep the name Mapo; change the line under it.** "Feature mapper" goes. | The name is short and friendly. "Complexity simplifier" over-promises (Mapo makes complexity holdable, it does not remove it), "AI reducer" collides with Redux, "cognimap" reads clinical (and is unchecked for trademarks). Check "Mapo" itself for domain and trademark before investing in the brand. |
| **Lines to test:** umbrella "See how it all fits."; office "Your three projects on one page."; personal "Your day, in an order where nothing blocks anything."; dev keeps "Your guide through AI-written features." | Test them cheaply by posting the same map with different opening lines. |
| **Developers stay free** (MIT CLI). Paid, if ever, is hosted: private links, the AI included, connectors, team threads. | Developers have Claude and can run it themselves. Others cannot, and a hosted AI costs money per map. |
| **The paid wedge is not "consumers who want an explanation".** It is people who explain and maintain work for others: PMs, managers, QA, consultants. | A one-shot explanation is free in NotebookLM, Claude and Miro AI. What they do not do: sources that go stale, a map that stays true as the work changes, a thread with the AI on a tile. That matters for *living* maps. |
| **Aisome (graph-RAG) is the engine for non-code sources, not a separate product to revive.** | Mapo's trusted layer for code is git. For a PDF, a Jira epic or a transcript there is no git, so something has to extract candidate components and edges: that is graph-rag. Mapo already has what makes extraction safe to show people (spec references with hashes that go stale, `authored/derived/inferred`, "drafted, unreviewed"). Retrieval *for the AI* has eroded (agents search on their own); the human-facing map has not. |
| The aisome/graph-rag docs themselves say a non-code example must exist before a second vertical. | The two examples below are the start of that. |

## 3. The two examples, and how to rebuild them

`examples/day/` is one Thursday: three projects, an overdue invoice run, a call at 14:00, lunch, and tomatoes that must be
peeled before 17:30. `examples/office/` is an office worker's January: a CRM migration, a budget and two new hires, with
four people everything waits on.

```
cd examples/day    && node ../../bin/mapo.mjs all && node ../../bin/mapo.mjs open thursday
cd examples/office && node ../../bin/mapo.mjs all && node ../../bin/mapo.mjs open three-projects
```

Pictures made from them: `examples/day/thursday.png`, `examples/day/thursday-details.png` (the details card of one tile),
`examples/office/three-projects.png`. Both have a `.mapo/vocabulary.json` (a `person` kind and a `waits_on` edge).

Both are authored by hand, not drafted by an agent. Whether an assistant can write such a map from a messy description
is **not tested yet** and is the next thing to learn (section 6).

## 4. What the spikes showed

**It works with no code change**: `validate`, `refresh`, `build`, `image` all run; the details card, the question and
risk marks, "postponed on purpose", the flow stepper and the decision log read naturally for a day and for projects.
A vocabulary file alone gave the office map a `person` kind with its own glyph and a new edge type.

**What does not fit yet**, found by looking at the pictures and the page:

1. **Dev words are baked into the viewer.** Every tile says "concept · not built"; the legend, the filter chip and the
   "dashed = planned, not built" note say so too; the footer and the header say `code @ <sha>`; the details card says
   "Not built yet · design says new" and "No code yet: this is a planned component"; it lists Spec, Requirements
   "implements / verifies"; and the **first-visit "How to read this" dialog is almost all about commits and lines
   written**. Where: `viewer/app.js:87` (`STATUS_LABEL`), `viewer/state.cjs:121`, `viewer/views/detail.js:624-628`,
   `viewer/views/header.js:16`, `core/image.cjs:129`, `viewer/views/graph.js:356`, `viewer/views/export.js:101`,
   `viewer/views/tabs.js:185` (not an exhaustive list). The words must come from the pack.
2. **Status has nowhere to come from.** `actual` (new, modified, unchanged, not built) is derived from git, so a task can
   be "not built" forever and never "done". Done, doing and waiting must come from a feeder (a checklist, a ticket
   status, a calendar), not be typed into the authored file, which would break the authored/derived split.
3. **Owner, due, effort are prose.** They sit in `role` text. `validate` accepts unknown fields silently (checked), but
   nothing displays or checks them. Time and capacity are the new dimension: the "7 in a lane" rule has a day-sized
   twin, *"your day has 7h 40m of things and 6h 10m free"*. Nothing computes it.
4. **A person as a tile with 18 edges is noise.** Office map: every deliverable has an edge to the one person it waits on,
   and the picture turns to spaghetti (look at `three-projects.png`). For people, **who is a facet, not a node**: a mark on
   the tile (owner / waiting on), a filter ("show everything Marek is in"), and a *derived* count on the person ("5 things,
   3 projects, same fortnight"). That derived load is the useful insight of the whole map, and it is computed, not drawn.
5. **A lane should be a choice, not only authored `groups`.** The day reads by *place* when you are deciding and by
   *time* when you are doing; the office by *project* or by *person*. One map, several groupings, switched by the reader.
   (The roadmap's `layers` item is the same idea for code.) Also, `orders` on an edge type only orders tiles *within* a lane;
   lane order is the author's.
6. **Edge direction.** Mapo puts callers above callees. For "must happen before" the prerequisite should come first.
   `waits_on` with `orders: "up"` is the first try; the arrowhead still points at what is waited on, which needs a label
   ("blocked by") to read right. `blocks` already exists in the default vocabulary (no ordering); the day example first used
   `calls`, which was wrong.
7. **No-path warnings.** A component with `planned: untouched` and no path warns "cannot be compared with git"
   (`person` tiles in the office example). Non-code components must not trigger it.
8. **A repository is required.** `refresh` needs a git repo, so the examples point at Mapo's own and the footer shows
   Mapo's head. Non-code maps need a no-repository mode (or a feeder that is not git).
9. **Relationships show raw ids** (`waits_on → t-shop`) in the details card; names would read better for people.

## 5. Proposed shape (to turn into OpenSpec changes, smallest first)

1. **Pack = vocabulary + words + skill.** `vocabulary.json` already merges by id and carries `orders`. Add *words*: status
   labels, the lane noun, what the footer says, the help text. A pack is chosen in `config.json` (`mapo init --pack
   personal`). The code pack is what exists today. The core never names a pack (an architecture test, like the existing
   "a dependency only points down").
2. **Status from a feeder, not from the author.** Define the status words per pack (to do, doing, waiting, done, dropped) and
   let a feeder fill `derived.actual`. First non-git feeder: a Markdown checklist, or a calendar file. The page shows the
   state; with `mapo serve` the reader can tick it (as threads are saved today).
3. **Artifacts on a component.** The details card has Code and History tabs. Generalise to a list of attached evidence:
   a ticket, an event, a note, a passage of a document, a link; each with a time and a hash so it goes stale like a spec
   reference. Code and commits become one kind of artifact.
4. **Owner / due / effort as fields**, shown on the tile and in the card, with one derived check per pack: a lane that is
   over capacity, a person who is the bottleneck, a due date that has passed. Mapo's version of "7 in a lane".
5. **Group by** in the viewer: lane = project / person / time / status, from the same map.
6. **A mode with no repository.**
7. Later: feeders for GitHub pull requests and Jira (the roadmap's "Work" tab), then the extraction engine from graph-rag
   behind them. Anything an agent drafts is marked "by agent, unreviewed" until a person accepts it.

Order: 1, then 2, then 4, with the examples as the acceptance test. Leave the schema's `feature` -> `map` rename until
the experiment in section 7 says the direction is real.

## 6. Next examples worth building (each teaches something different)

- **A map drafted by an agent from a messy description** (a pasted email thread, a brain dump). Tests the skill and
  the "by agent, unreviewed" path. This is the real product test and has not been done.
- **A bureaucratic process** (register a company, sell a car, a tax return) with a source for every step. Public,
  evergreen, and the one place where "goes stale when the source changes" is the headline. Teaches artifacts (3).
- **A decision** (rent or buy, two job offers): options as tiles, questions, risks, a recorded decision.
- Moving house or a wedding: many people, hard dates, the same shared-resource problem as the office map.
- A month of money: bills, what waits for payday, what is overdue.
- Held back: contracts, leases and insurance (liability and privacy).

## 7. The experiment, and when to stop

Six weeks. Make six maps of things people know are complicated (the two here, a process, a decision, two more) and publish
the HTML. One LinkedIn post a week: the picture, a few lines, a link to the interactive page. Mapo is MIT, so unlike
the Maigica series there is no IP guardrail; do not map anything real from a client or a customer. End each post with
"send me something you cannot explain and I will map it", and do the first requests by hand. Try the different opening
lines from section 2 on the same picture.

**Stop if** fewer than about five people ask for a map and none would pay. Then Mapo stays an open-source tool and a
profile asset, and what is lost is one folder of examples. Do not start the hosted product before this passes.

Honest competition: NotebookLM, Miro AI, FigJam and a plain Claude artifact all draw a diagram from text for free. The
claim has to be *living, sourced, shared* maps, not "AI draws a diagram".

## 8. Not verified

- That an agent can draft a good non-code map unaided (never tried).
- That graph-rag extraction works on a non-code corpus (its own docs call this unproven; its MCP server was not
  reachable in this session and `graph.db` was four months old).
- That anyone will pay. The wedge is a reasoned guess from the competition, not from a conversation with a user.
- macOS and Linux for `mapo image` (already open in the roadmap).
- Whether "Mapo" is free to use as a brand in other markets.
