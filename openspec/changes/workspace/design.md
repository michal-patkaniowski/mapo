## Context

`#app` is a CSS grid with five fixed columns (`--side-w`, a 7 px handle, the graph, a 7 px handle, `--detail-w`) under a header row.
`viewer/layout.cjs` decides the two widths as pure functions; `makeSplitter` in `viewer.js` drags them. `select(type, id)` sets
`S.sel` and calls `history.replaceState` with `#type:id`; boot reads the hash back, so a reload keeps the last item, but nothing
else (the Details tab, the left tab) and no earlier item. The key handler is one `keydown` listener: Esc deselects, left and
right step a flow. The graph-style picker (`styles.js`) owns a gear in the graph toolbar and a popover in `#stage`. "Wrap lines"
is a chip rebuilt into the top of the Details panel on every selection.

## Goals / Non-Goals

- Goals: the reader chooses where Browse, the graph and Details sit; every item opened can be returned to; one place for settings; every key written down once.
- Non-Goals: free-form docking (dragging a panel by its title onto a drop zone, tabbed or floating panels); more than three areas; collapsing a panel to a strip (still open, see `sidebar-fit`); an owner-set default layout in the theme (the reader's choice only; see Open Questions); changing the phone layout (one column) or the overlay layout under 1100 px.

## Decisions

### Names: Browse, Graph, Details
"Left panel" and "right panel" describe today's arrangement, not the panels. In the interface and the docs they are **Browse** (the
tabs: questions, risks, spec, flows, commits, drift), **Graph** and **Details**. Code keeps `side` and `detail`.

### The layout is two dock edges, not a catalogue of arrangements
Free arrangement of three areas has 36 distinct layouts; a menu of them is unusable and a docking UI is far more than this needs.
The model is two values: the window edge Browse docks to and the edge Details docks to (`left`, `right`, `top`, `bottom`). The
graph fills what is left. 4 x 4 = 16 layouts.

Panels are wrapped around the graph in a fixed order: Details first (it hugs the graph), then Browse around the result (it
spans the whole height or width, outside Details). So:

| Browse | Details | Result |
|---|---|---|
| left | right | three columns (today) |
| right | left | three columns, mirrored |
| left | bottom | Browse full height; Details under the graph only |
| left | top | Browse full height; Details above the graph only |
| top | bottom | three rows |
| top | right | Browse as a bar across the top; the graph and Details side by side under it |
| left | left | Browse, Details, then the graph (both on one side) |

Why Browse is the outer one: it is the stable one (the list you choose from); Details is the one that changes with every click,
and sitting next to the graph keeps the eye short. This also gives exactly what was asked for: "the left panel stays where it is
and the right panel goes below or above the chart".
Rejected: a third setting "Details spans the full width" (an IDE-style bottom panel). It doubles the layouts for a small gain;
the grid builder can add it later without changing the stored values.
Rejected: only fixed presets (cannot reach "Browse on the right, Details below").

### Settings UI for it: six pictures and two selectors
In Settings, Layout shows six small diagrams (the rows of the table above that people pick most) as a radio group, and below
them two selectors, "Browse: left / right / top / bottom" and "Details: left / right / top / bottom". Picking a diagram sets both
selectors; changing a selector selects a diagram if one matches and none otherwise. The diagrams are the easy path, the
selectors are the complete one. The stored value is the pair (`"left,right"`), not a name, so adding a diagram later changes nothing stored.

### The grid is built, not hand-written
`layout.cjs` gets `grid(layout, sizes)` returning `{ columns, rows, areas, handles }` for the CSS grid. Algorithm: start with a
1 x 1 grid holding the graph; wrap it with Details on its edge (a new track of the panel's size, and a 7 px handle track between
them); wrap the result with Browse the same way. A panel on `left` or `right` adds a column and spans every row so far; on `top`
or `bottom` it adds a row and spans every column so far. The result is applied to `#app` as `grid-template-*` (as custom
properties, so the media queries below still win). Pure, tested for all 16 pairs: every cell named, every area one rectangle,
handles always between a panel and what it wraps.

### Two axes, one rule
Today's rule: both widths plus the handles plus a minimum graph width must fit the window. It generalises per axis: on each
axis (horizontal, vertical), the panels docked on that axis plus their handles plus the minimum graph size must fit the window
(the height budget is the window minus the header). A panel keeps one size per axis (`mapo-side-w`, `mapo-side-h`,
`mapo-detail-w`, `mapo-detail-h`) so moving it from `left` to `bottom` and back loses nothing. Defaults: width as today
(Browse fitted to its tabs, Details 380); height about 220 for Browse and 300 for Details, clamped to the window. `layout.cjs`
keeps `limits`, `clamp*`, `fitToViewport`, now with an axis argument, and the existing tests keep passing unchanged for the
horizontal case.

### Splitters work on both axes
`makeSplitter` takes an axis: the pointer coordinate used is x or y, the cursor is `col-resize` or `row-resize`, `aria-orientation`
follows, and the keys are Left/Right or Up/Down. Double-click: on a vertical Browse it fits the tabs (as now); on a horizontal
one the tabs always fit, so it resets to the default size. A handle is placed in the grid track between a panel and the thing it
wraps; for a panel on the `right` or `bottom` the drag direction is inverted.

### A panel adapts to its shape
A Browse panel docked to the top is wide and short; the cards that fill a tall column would stretch to full width. The panels
become CSS containers (`container-type: size`) and, when wider than about 640 px, lay their cards out in columns
(`grid-template-columns: repeat(auto-fill, minmax(260px, 1fr))`); Details at the bottom shows the overview's key-value block and
its chips side by side. This is CSS only; nothing in the data changes.

### Narrow windows keep winning
Under 1100 px the existing responsive layout (Details floats over the right edge) and under 720 px the one-column layout apply
as today, whatever is chosen; the choice is kept, not forgotten, and Settings says "The layout applies to windows wider than
1100 px" when it is overridden.

### The trail is the browser's history, mirrored by a small model
A selection is **a thing**: component, question, risk, requirement, decision, flow, commit (with the component it was opened
from), or nothing. An entry is `{ type, id, dtab, comp }`: the thing, which Details tab it was on (overview, code, history), and
the commit's component. It is not the left panel's tab, the zoom or the filters: those are the way of looking, not where you were.

What makes a new entry:
- Opening a different thing **pushes** an entry (`history.pushState`).
- Opening the same thing again does nothing.
- Stepping between the steps of the same flow, switching the Details tab, and the first selection after load **replace** the current entry. Eight steps are one stop, not eight; "Overview -> Code" is a different view of the same stop.
- Deselecting (Esc, the close button) pushes a "nothing selected" entry, so an accidental Esc can be undone. Deselecting when nothing is selected does nothing.
- Going back or forward restores without pushing.

Entries are only worth anything if the buttons know whether there is somewhere to go, and `history.length` cannot tell that. So
`viewer/nav.cjs` holds a small pure model of the trail (entries, current index, `push`, `replace`, `go(delta)`, `canBack`,
`canForward`, `recent(n)`, capped at 100) and is the truth; the browser's history is its mirror. Each pushed entry carries its
index in `history.state`. The `popstate` handler reads the index and moves the model there, which is how the browser's Back,
Forward, Alt+Left/Right and a mouse's side buttons all work with no extra code. The in-page buttons call `history.go(+-1)`, so the
two stay aligned. The model is saved in `sessionStorage` (per tab, per map) so that a reload keeps the whole trail, not only the
current item; if that is gone or inconsistent with `history.state` the trail starts again from the current hash.
If `pushState` is refused (some `file://` setups), the buttons act on the model directly and Back in the browser simply leaves the page.

The address keeps being readable and old links keep working: `#component:parser`, now optionally `#component:parser&tab=code` and
`#commit:3f2a9c1&comp=parser`. Ids are encoded, so `&` inside one cannot be mistaken for a separator.

Each entry also remembers the Details panel's scroll position when you leave it and gets it back on return.
Rejected: our own in-memory stack only (the browser's Back would leave the page, and a reload would lose the trail); recording
every state change (the trail fills with tab switches and steps and becomes useless); a separate "history" list the reader has to
open (the buttons and the browser already are one).

### Where the buttons are
The Details panel gets a sticky header row at its top, replacing the floating close and wrap chips: back, forward, a small menu
of the last ten items (type and name, click to jump), the title of what is shown, and close. It stays on screen while the
panel scrolls and moves with the panel wherever it is docked. Back and forward are disabled, not hidden, when there is nowhere
to go. In the overlay and phone layouts the same row is used.

### One table for the keys
`viewer/keys.cjs` holds the keys as data: `{ keys, action, label, when }`, and a pure `resolve(event, ctx)` returning an action name or
nothing, where `ctx` says whether the focus is in a control, whether a flow is active, whether Settings is open. The `keydown`
listener only calls `resolve` and runs the action; the legend in Settings is generated from the same table. A key that is not
in the table does nothing and is not in the legend, and a test checks every table row resolves and every action exists.

| Keys | What it does | When |
|---|---|---|
| Esc | closes the open menu or Settings first; otherwise clears the selection | anywhere outside a text box |
| Left / Right | previous / next step | a flow is open |
| Left / Right | back / forward in the trail | no flow is open |
| Backspace, Alt+Left | back | outside a text box |
| Shift+Backspace, Alt+Right | forward | outside a text box |
| W | wrap or unwrap long lines | outside a text box |
| / | focus the search box | outside a text box |
| ? | open the key legend | outside a text box |
| Enter, Space | open the focused component | a graph node has focus |
| Tab, Shift+Tab | move between nodes, panels and controls | always |
| arrows, Shift+arrows, Home, End | resize the panel | a splitter has focus |

The plain arrow keys do two jobs now (steps in a flow, the trail otherwise), so the handler ignores them, and every other key
too, when the focus is in a text box, a select, a slider or a splitter, when a dialog is open, or when a modifier other than
the listed ones is held. The existing handler did not check for a splitter, so an arrow press on a focused splitter also stepped
the flow; that is fixed by the same guard. Whether plain arrows should also be ignored while a code block that scrolls
sideways has focus is to be settled in the browser (recent Chromium makes scrollers focusable); if it is a problem, plain arrows
go back to flow-only and Backspace and Alt+arrows remain the trail keys.
Rejected: Backspace as the only key (browsers dropped it as "back" years ago, and some keyboards have no obvious Backspace
habit); `[` and `]` (not discoverable).

### One Settings panel, in the header
A gear button moves to the header, next to the light/dark toggle, and opens a popover anchored to it (a dialog, closed by
Esc or a click outside, focus returned to the gear). It is built by the viewer from **sections**; the section list is
the extension point the graph styles use, so `styles.js` stops creating a gear and a panel of its own.

| Section | Holds |
|---|---|
| Layout | the six diagrams, the two selectors, the "overridden under 1100 px" note |
| Reading | wrap long lines in code and diffs |
| Graph style | what the picker has today: style, motion, details, "use the map's own settings". Absent when `graph.picker` is false or only one style can be drawn |
| Keyboard | the legend, from the key table |
| (footer) | "Reset layout and reading to defaults"; the graph section keeps its own reset |

The gear is therefore always there (layout and keys are not styled by the owner), and `graph.picker: false` removes one
section. The popover is a child of `#app`, not of the graph, so it stays above the layered graph of the spectacular style, which
`graph-styles` already requires of header controls. The light/dark toggle stays in the header: one click, used often. A palette
choice (light, dark, system) can move into Settings later (see the roadmap) without moving the toggle.
Rejected: a quick layout button in the header as well (two doors to one room; revisit if layout changes turn out to be frequent);
a settings drawer or page (the panel is short and the reader should keep seeing the map while changing it).

### Wrap lines becomes a setting
The per-selection chip is removed. The setting lives in Settings -> Reading and on the `W` key, is remembered (`mapo-wrap`, as now),
and applies to code, diffs, history, and the source view of markdown, exactly as the chip did. Because the chip was the only
visible hint, the Code and History views show a one-line note ("Long lines scroll sideways. Press W to wrap.") when the setting
is off and a line is wider than its box, and nothing when nothing overflows.
Rejected: keeping the chip inside the Code and History tabs as well (two controls for one setting; the note and the key are
enough).

## Risks / Trade-offs

- **A history entry per click can make Back feel sticky.** Mitigation: steps and tab switches replace; only a different thing pushes; the trail is capped; the menu shows what is in it. If it still annoys, "deselect" can stop pushing.
- **Two sources of truth for the trail.** Mitigation: the model is pure and tested, the browser history is written from it and read back only through `popstate`, one direction each.
- **A bottom or top Browse panel is a poor fit for long lists.** Mitigation: the container layout puts cards in columns; the default stays three columns.
- **More states to test.** Sixteen layouts times three window sizes. Mitigation: the grid and the limits are pure and tested for all of them; the browser check covers the six diagrams at three window sizes, in light and dark and in two graph styles.
- **A graph style that measures its container.** `spectacular` and `immersive` read the canvas size. Mitigation: the layout change fires the same resize path the splitters already use; checked in step C.
- **Tall and short windows.** A rows layout on a 700 px high window leaves the graph little room. The minimum graph height wins over the panels, as the minimum width does today.

## Delivery

Three steps, each shippable. **A. Trail and keys:** `nav.cjs`, `keys.cjs`, the history mirror, the Details header with back and
forward, the legend (shown first as a small dialog on `?`, moved into Settings in B). **B. Settings:** the header gear, the
sections, the picker as a section, wrap moved, reset. **C. Layout:** docking in `layout.cjs`, two-axis splitters, the Layout
section, container layouts. A is the most wanted and the least risky; B is a prerequisite for C; C is the largest.

## Open Questions

- Should the owner's theme be able to set a default layout (`theme.layout: { browse, details }`), the way it sets the graph style? It would let a map made for a talk open with Details under the graph. Leaning yes, later, with the reader's choice winning.
- Saved layout and sizes are one setting for all maps in this browser (as the widths are today), not per map. Per map would need a key per feature id.
- Should Details be able to span the full width when docked at the bottom (the IDE shape)? Deferred (see above).
- Should the trail also record the Browse tab (Questions, Risks...) as part of an entry? Left out: it is a way of looking, and it would turn a click on a tab into a stop.
- Does the key `/` conflict with a browser's quick-find on any common setup? Firefox's quick find uses `/` only when no input is focused, which is the same case; confirm in the browser check.
