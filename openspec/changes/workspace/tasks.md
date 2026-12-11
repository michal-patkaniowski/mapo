## 1. Step A - the trail and the keys
- [x] 1.1 `viewer/nav.cjs`: the trail as a pure model (push, replace, go, canBack, canForward, recent, cap) with unit tests
- [x] 1.2 `viewer/keys.cjs`: the key table and `resolve(event, ctx)` with unit tests (typing guard, flow, splitter, dialog, modifiers; every row resolves, every action exists)
- [x] 1.3 `select()` writes entries (push and replace rules), `popstate` restores without pushing; the fragment carries the Details tab and the commit's component; old fragments still open
- [x] 1.4 The trail saved in `sessionStorage`, restored when consistent with `history.state`; scroll position per entry
- [x] 1.5 The Details header row: back, forward, recent list, title, wrap toggle, close (the wrap chip moves into it and is removed in step B)
- [x] 1.6 One `keydown` listener driven by the table; the splitter guard; `?` shows the legend (a small dialog until step B)

## 2. Step B - Settings
- [x] 2.1 The header gear and the Settings popover with sections and the section interface (Layout joins in step C)
- [x] 2.2 `styles.js` registers the picker as a section; the toolbar gear and its own panel removed; `graph.picker: false` hides the section only
- [x] 2.3 Reading section: wrap lines (setting, `W`, the overflow note); the per-selection chip deleted
- [x] 2.4 Keyboard section generated from the key table; `?` opens it
- [x] 2.5 Reset (reading options for now; layout joins in step C); focus handling, Esc, click outside, above every graph style
- [x] 2.6 Amend the `graph-styles` and `theming` specs and `docs/theming.md` for the picker's new place

## 3. Step C - layout
- [x] 3.1 `layout.cjs`: edges, `grid(layout, sizes)`, per-axis limits and fitting; tests for all 16 pairs and for the existing horizontal rules
- [x] 3.2 `#app` grid from the built template; handles placed between a panel and what it wraps
- [x] 3.3 Splitters on both axes (pointer, keys, double-click, aria); sizes per axis remembered
- [x] 3.4 The Layout section: six diagrams, two selectors, the narrow-window note
- [x] 3.5 Container layouts for wide, short panels
- [x] 3.6 Responsive layouts under 1100 and 720 px unchanged; graph styles re-measure after a layout change

## 4. Quality
- [x] 4.1 Checked in a real browser (headless Chrome on `file://`): steps A and B as before; step C: all 16 layouts at three window sizes in the spectacular, flat and immersive styles (no overlap, the graph keeps its minimum, no page scroll, handle orientation), drag, keys, double-click, reload, narrow window, reset, a live layout change with motion on and with the immersive renderer. Not tried: the mouse side buttons (they are the browser history's own), a touch device
- [x] 4.2 README (keys, settings, layout) and ROADMAP updated

## 5. Later (not in this change)
- [ ] 5.1 An owner-set default layout in the theme
- [ ] 5.2 Details spanning the full width when docked at the bottom
- [ ] 5.3 Collapse a panel to a thin strip (also open in `sidebar-fit`)
