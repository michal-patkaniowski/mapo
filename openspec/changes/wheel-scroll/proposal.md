# Change: The mouse wheel scrolls the chart

## Why

The chart took the plain wheel to zoom it, the way a map tool does, and had no scrollbars, so the only way to move was to drag. With the
chart drawn in rows by default (`vertical-default`) it is read downwards, and a reader expects the wheel to move down the page, as on
every other page; zooming by accident while reading is the more annoying of the two mistakes. Zooming is rarer and has its own gesture
everywhere (Ctrl + wheel, a pinch).

## What Changes

- **The plain wheel scrolls the chart** (a swipe on a trackpad moves it both ways, Shift + wheel sideways). The browser does the scrolling, so inertia and smooth scrolling are the reader's own. The canvas still shows no scrollbars and does not hand the scroll on to the page when it reaches an end.
- **Ctrl + wheel and a pinch zoom** about the pointer, as the plain wheel did.
- **A toggle for the old way**: a button beside the zoom buttons (and a "Chart mouse" row in Settings) makes the plain wheel zoom again. It is a choice of the reader's device, so it is kept in the browser (`mapo-wheel`), not in the map.
- **Dragging still pans**, in both modes; it gives a mouse with no sideways wheel a way to move across, and a click that wobbles under 4 px is still a click.
- **Fit in rows fits the width** and starts at the top, so the chart is read downwards by scrolling; in columns it fits both ways as before. Fit also puts the view back at the start.

## Impact

- Affected specs: `wheel-scroll` (new capability).
- Affected code: `viewer/views/graph.js` (the wheel, the toggle, fit), `viewer/viewer.html` and `viewer.css` (the button; the canvas scrolls with hidden scrollbars), `viewer/views/settings.js` / `boot.js` (the row), `types/viewer.d.ts`, browser specs, README, ROADMAP, Mapo's own map.
- **A change of habit**: a reader used to zooming with the plain wheel now zooms with Ctrl + wheel, or turns the toggle on.
- The saved view (zoom and place) is kept as before.

## Not in this change

A key for the toggle; touch scrolling (a finger still drags the chart, and a pinch zooms); visible scrollbars.
