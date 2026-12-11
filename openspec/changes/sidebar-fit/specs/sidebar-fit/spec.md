## ADDED Requirements

### Requirement: The left panel is resizable by dragging
The viewer SHALL let the reader resize the left panel by dragging its right edge, SHALL remember the width, and SHALL
support the keyboard when the edge has focus.

#### Scenario: Reader drags the edge
- **WHEN** the reader drags the edge between the left panel and the graph
- **THEN** the panel changes width, the graph takes the difference, and the width is restored on the next visit

#### Scenario: Keyboard
- **WHEN** the edge has focus and the reader presses the left or right arrow key
- **THEN** the width changes in steps (larger with Shift)

### Requirement: The tab bar never scrolls sideways
The viewer SHALL show every tab of the left panel without horizontal scrolling at any panel width.

#### Scenario: Narrow panel
- **WHEN** the panel is too narrow for all tabs in one row
- **THEN** the tabs wrap onto further rows and all of them stay visible and reachable

#### Scenario: Wide panel
- **WHEN** the panel is wide enough for all tabs
- **THEN** the tabs are in a single row

### Requirement: Fit the tabs on request and at first load
The viewer SHALL widen the panel to fit the tabs in one row when the reader double-clicks its edge, and SHALL start at that
width, within limits, when no width has been saved.

#### Scenario: Double-click
- **WHEN** the reader double-clicks the left panel's edge
- **THEN** the panel takes the width at which all tabs fit in one row, or the largest allowed width if that is smaller

### Requirement: The graph area keeps a usable size
<!-- Generalised by the `workspace` change (workspace-layout): the same rule holds on both axes, with a minimum graph height as well as width. -->
The viewer SHALL keep the graph at least a minimum width however the two panels are dragged, and SHALL shrink a panel
before it lets the graph disappear.

#### Scenario: Both panels dragged wide
- **WHEN** the reader drags both panels to their largest widths
- **THEN** the graph area is still at least its minimum width

#### Scenario: Window shrinks
- **WHEN** the browser window becomes narrower than the panels' saved widths allow
- **THEN** the panels are reduced so that the graph keeps its minimum width
