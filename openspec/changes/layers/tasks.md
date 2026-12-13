## 1. Design
- [x] 1.1 Proposal (this change)
- [ ] 1.2 Design and spec: the shape of `layers` in `config.json`, how a path is matched (first glob wins? most specific?), what `group` does when both are given

## 2. Rules
- [ ] 2.1 `layers` in `config.json` and its schema; a pure function that gives the layer of a path (`core/`), tested
- [ ] 2.2 `group` derived from `path`; `validate` flags a component whose `group` and `path` disagree, and accepts a `group` where there is no path
- [ ] 2.3 The footprint: the unmapped files of `refresh` sorted into layers, in `derived.json`

## 3. Page
- [ ] 3.1 The lanes a feature touches in the repo's order, the others as ghost lanes; the "files touched" count and the unmapped note
- [ ] 3.2 Browser test: the same band order in two maps

## 4. Tools and docs
- [ ] 4.1 `mapo init` proposes `layers` (top-level folders, or an architecture file) and never overwrites
- [ ] 4.2 `skill/SKILL.md`: no "Later" lane, planned work in its layer; custom `groups` only for a flow-ordered view
- [ ] 4.3 README, ROADMAP, Mapo's own map

## 5. Later (not in this change)
- [ ] A layer that is a cross-cut; a layer's health shown on its ghost lane
