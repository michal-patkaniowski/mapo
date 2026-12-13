# Change: The same lanes in the whole repo and in every map (design only)

> **Status:** designed on 12 Dec, not built. Nothing in this change is in the code yet; `tasks.md` is the list to build from.

## Why

Each map declares its own lanes in `groups`, and `skill/SKILL.md` tells its author to pick them "in data-flow order". The maps that existed when this was
designed did not share a band: Mapo's whole-repo map used the layers (Commands, Services, Adapters, Core, Render, Viewer, Tests, Schema, Docs, Roadmap) and each
feature map used names its author made up (Rules, Trail, Keys, Settings, Layout... Collect, Viewer... Theme, Scene and viewer, Build and CLI), most with a "Later" or
"Phase 2" lane of their own. A reader who opens several maps learns nothing from where a lane stands, and a feature does not show where it sits in the repo.

## What Changes

1. **The lanes are defined once for the repo.** A `layers` list in `.mapo/config.json`, in order, each with an id, a label and path globs. `mapo init` proposes it (from the repository's top-level folders, or from an architecture file such as `test/architecture.json` when there is one) and the user confirms it. A component's lane is worked out from its `path`, so `group` is no longer typed by the author; `mapo validate` flags a component whose `group` and `path` disagree. A component with no real path yet (a planned idea) may still say its lane.
2. **A feature map shows only the lanes it touches**, always in the same order. (The scene already leaves out empty lanes.) "The viewer is always third" becomes something readers learn.
3. **The other layers are ghost lanes**: a narrow strip (about 28 px) with a vertical label and no boxes, the feature's lanes lit and the rest dim, so the whole repo is in sight and the feature's place in it is too. Hovering a ghost lane may list the repo's files in it.
4. **The footprint is counted from git as well as from components.** `refresh` already finds the files the feature changed that no component claims; sorting them into layers by path gives each lane a "files touched" count. A ghost lane that says "3 files, unmapped" says the feature reaches that layer and the map does not cover it yet.
5. **Planned work has a status, not a lane.** A planned component sits in its real layer as a dashed box (`planned: new` and "not built" already mean this), instead of a "Later" or "Phase 2" lane.
6. **The flow is shown by edges, not lanes.** Layers say where something is. The data-flow order the skill asks for today (entry, gating, write path, persistence) is carried by the edges (and by the order of the boxes in a lane); a feature map that really needs a flow-ordered view keeps a custom `groups` that overrides `layers`.

## Where "the same bands" breaks

- A repo with no layering (a flat folder, a monorepo of packages) has no obvious list. `init` proposes one from the top-level folders and the user decides.
- A cross-cutting feature (logging, a rename) lights every lane. The map is accurate then, but it stops being a focused picture.
- Changing `layers` moves the lanes of every map, so it needs a golden-test update and a note in the pull request.

## Impact

- Affected specs: new `layers`; `model-map` (the limit of 7 tiles is counted in the repo's lanes).
- Affected code (when built): `core/` (deriving `group` from `path`, the footprint), `lib/services/init.mjs`, `lib/services/refresh.mjs`, `viewer/scene.cjs` (ghost lanes), `viewer/views/graph.js`, `schema/`, `skill/SKILL.md`, `README.md`.
- Migration is small: the maps of the earlier features were removed, and Mapo's own map already uses its layers as lanes.

## Not in this change

Per-language or per-package layer discovery beyond path globs; a layer that is a cross-cut (a tag, not a place); showing a layer's health (its size, its crowding) on the ghost lane.
