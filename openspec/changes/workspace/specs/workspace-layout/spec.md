## ADDED Requirements

### Requirement: Each side panel docks to an edge
The viewer SHALL let the reader dock the Browse panel and the Details panel each to the left, right, top or bottom edge of the
window, SHALL give the graph the remaining area, and SHALL place Browse outside Details when both are docked.

#### Scenario: Details below the graph
- **WHEN** the reader docks Browse to the left and Details to the bottom
- **THEN** Browse takes the full height on the left, and Details sits under the graph only

#### Scenario: Three rows
- **WHEN** the reader docks Browse to the top and Details to the bottom
- **THEN** the three areas are stacked, Browse above the graph and Details below it

#### Scenario: Both on one side
- **WHEN** both panels are docked to the left
- **THEN** Browse is outermost, Details is next to it, and the graph is on the right

### Requirement: Ready-made arrangements and a complete choice
The viewer SHALL offer the six most common arrangements as one click each, SHALL offer a selector for each panel's edge that
reaches every one of the sixteen combinations, and SHALL keep the two in agreement.

#### Scenario: A diagram sets both selectors
- **WHEN** the reader picks the "details below" diagram
- **THEN** the Browse selector shows left and the Details selector shows bottom

#### Scenario: A selector change that matches no diagram
- **WHEN** the reader sets Browse to the right and Details to the bottom
- **THEN** no diagram is marked, and the layout is applied

### Requirement: The layout is remembered
The viewer SHALL remember the edges and the size of each panel on each axis in the browser, and SHALL fall back to three columns
with today's sizes when nothing is saved or storage is blocked.

#### Scenario: Reload
- **WHEN** the reader reloads the page after choosing a layout and resizing a panel
- **THEN** the same layout and sizes are restored

#### Scenario: A panel is moved and moved back
- **WHEN** the reader moves Details from the right to the bottom and then back to the right
- **THEN** its width on the right is what it was before

### Requirement: Panels resize on both axes
The viewer SHALL let the reader resize a panel by dragging its handle, horizontally for a panel docked left or right and
vertically for one docked top or bottom, SHALL support the keyboard on a focused handle (Left and Right, or Up and Down; Shift
for larger steps; Home and End), and SHALL expose the handle's orientation and value to assistive technology.

#### Scenario: Dragging the bottom panel
- **WHEN** Details is docked to the bottom and the reader drags its handle upward
- **THEN** Details grows taller and the graph shrinks by the same amount

#### Scenario: Keyboard
- **WHEN** a horizontal handle has focus and the reader presses the up arrow
- **THEN** the panel it belongs to changes by one step (larger with Shift) in the direction that matches the arrow

### Requirement: The graph keeps a usable size on both axes
The viewer SHALL keep the graph at least a minimum width and a minimum height however the panels are arranged and dragged, and
SHALL reduce panel sizes before it lets the graph shrink below them, also when the window is resized.

#### Scenario: Short window, rows layout
- **WHEN** the window is too short for the saved heights of Browse and Details around the minimum graph height
- **THEN** the panels are reduced and the graph keeps its minimum height

### Requirement: Panels adapt to their shape
The viewer SHALL lay out the content of a panel that is wide and short (docked top or bottom) so that it is not stretched across
the whole width: lists of cards in columns, detail fields side by side.

#### Scenario: Browse on top
- **WHEN** Browse is docked to the top of a wide window
- **THEN** its cards are shown in several columns and no tab is cut off

### Requirement: Narrow windows keep the responsive layout
The viewer SHALL apply the existing narrow layouts (Details floating under 1100 px wide, one column under 720 px) regardless of
the chosen layout, SHALL keep the choice, and SHALL say in Settings that it is not in effect.

#### Scenario: A narrow window
- **WHEN** the window is 900 px wide and the chosen layout has Details at the bottom
- **THEN** Details floats over the graph as today, Settings says the layout applies to wider windows, and widening the window restores the chosen layout
