# Change: A workspace the reader arranges - layout, a trail of what was open, one settings panel, and a key legend

> **Status:** the trail of what was open, the Settings panel and the key legend are built and stay as written. The layout part (docking the panels to any edge, the splitters, the layout selectors) was replaced by `overlay-layout`: there are no panels any more, so nothing is docked; the cards are moved and sized by the reader (`viewer-redesign`).

## Why

The viewer has three areas: the left panel (questions, risks, spec, flows, commits, drift), the graph, and the right panel
(the details of whatever is selected). Four things were found by using real maps:

1. **The arrangement is fixed.** Left, graph, right, side by side. On a wide, short screen the graph is squeezed in both directions; on a tall screen the details would read better under the graph. Readers want to decide where each area goes.
2. **There is no way back.** Selecting a component, question or flow replaces the right panel's content, and the previous one is gone. The page only rewrites the address (`history.replaceState`), so the browser's Back button does nothing useful, and the page has no back or forward control of its own. Only the arrow keys inside a flow move anywhere.
3. **Settings are scattered.** The graph-style gear sits in the graph's toolbar, the light/dark toggle in the header, and "Wrap lines" is a button repeated at the top of every selection's details, although it matters only for code and diffs.
4. **The keys are not written down anywhere.** Esc deselects, the arrows step through a flow, Enter and Space open a node, the splitters take arrows, Shift, Home and End; nothing tells the reader.

## What Changes

- **Layout.** Each of the two side panels (the left one is renamed **Browse**, the right one **Details**, because "left" and "right" stop being true) docks to any edge of the window; the graph takes what remains. Six ready-made arrangements are one click each (columns, mirrored columns, details below, details above, rows, browse on top with details beside), and two selectors reach all sixteen combinations. Panels keep a separate width and height. The choice is remembered in the browser.
- **A trail of what was open.** Every distinct thing the reader opens (component, question, risk, requirement, decision, flow, commit, "nothing selected") becomes an entry in the browser's history, so Back and Forward, the mouse's side buttons and Alt+Left/Right work. The Details panel gets its own back and forward buttons and a list of recent items. Reload restores the position, including the Details tab (overview, code, history).
- **One Settings panel, in the top bar.** The graph-style gear moves from the graph's toolbar to the header and becomes the master panel: Layout, Reading (wrap lines), Graph style (what the gear holds today), Keyboard (the legend), and a reset. The per-selection "Wrap lines" button is removed.
- **Keys.** One table of keys drives both the handler and the legend, so the two cannot drift: Esc, Backspace and the arrows for history, the arrows for flow steps, `W` for wrap, `/` for search, `?` for the legend. The arrow keys are no longer flow-only.

## Impact

- Affected specs: `workspace-layout`, `panel-history`, `settings-panel` (new capabilities); amends `graph-styles` (the picker moves into Settings and is only a section of it; `graph.picker: false` hides that section, not the panel) and `sidebar-fit` (the splitter and the "keep the graph usable" rules are generalised from two widths to widths and heights).
- Affected code: `viewer/layout.cjs` (docking, two axes), new `viewer/nav.cjs` (the trail, pure) and `viewer/keys.cjs` (the key table and its resolver, pure), `viewer/viewer.js` (selection to history, splitters, Settings host, key handler, header buttons), `viewer/styles.js` (the picker becomes a section; the gear is removed from the toolbar), `viewer/viewer.css`, `viewer/viewer.html`, `lib/build.mjs` (inlines the two new scripts), tests, README, ROADMAP.
- No change to the data model, to `derived.json`, to themes, or to the CLI.
