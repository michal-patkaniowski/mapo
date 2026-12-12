# Change: No panels - a rail, floating cards over the chart, and a help dialog

## Why

The page is three columns: a Browse panel, the chart, a Details panel, each docked, resizable and movable (`viewer/layout.cjs`, the splitters,
a Layout section in Settings). The chart gets what is left, and the two panels compete with it for the same screen. They also looked like
two different programs: lists on the left, a long document on the right, and "How to read this" shown in the Details panel when nothing
was selected, so the first thing a reader met was a wall of text where the chosen thing should go.

## What Changes

Done in two steps (two pull requests):

**Step 1 (this change's first half)**
- The Browse panel becomes a **rail**: a slim bar on the left with an icon and a count for Questions, Risks, Spec, Flows, Commits and Drift. It can be expanded to show the names (remembered in the browser). Clicking an entry opens that list as a **flyout card** over the chart, next to the rail; clicking it again, the card's close button or Esc closes it. The chart stays visible and usable behind it; choosing an item in the list opens it in the detail card.
- The Details panel becomes a **floating card** over the right of the chart. It is shown only while something is selected, and closes with its X, with Esc, or by selecting nothing. Nothing is docked any more: the splitters, the dock choices (`mapo-layout`, sizes) and the Layout section of Settings go, and `viewer/layout.cjs` with them. The chart always has the whole window.
- "How to read this" moves into a **dialog** (the only modal), opened from a `?` button next to the title or by clicking the title; it opens by itself once, on the first visit (remembered in the browser). The key `?` still opens the key list in Settings.
- Selecting a component scrolls the chart so that it is centred in the part of the window that no card covers.
- On a narrow window (720 px and less) the rail is a bar along the bottom and the cards are sheets across the width.

**Step 2 (done in the second pull request)**
- A component's card is placed beside the box it is about (right, left, below or above, whichever has room) and follows it when the chart is moved; the other kinds of card keep to the side with fewer highlighted components.
- The card's header is the chart's box made large: the status stripe, the name, a larger description and the marks; the file and line (with the GitHub link) move into the Code and History tabs.

## Impact

- Affected specs: `workspace` (the panels and their layout) is replaced by this change.
- Affected code: `viewer/viewer.html`, `viewer/viewer.css`, `viewer/styles.css`, `viewer/views/tabs.js` (the rail and the flyout), `viewer/views/help.js` (new), `viewer/views/layout.js` (becomes `reading.js`: the wrap switch only), `viewer/views/detail.js`, `viewer/views/settings.js`, `viewer/events.js`, `viewer/boot.js`, `viewer/state.cjs`; `viewer/layout.cjs` and its tests are removed.
- **Behaviour changes**: the Browse and Details panels cannot be docked or resized any more; the stored `mapo-layout`, `mapo-side-*` and `mapo-detail-*` values are ignored. The Details card is not shown until something is selected.
