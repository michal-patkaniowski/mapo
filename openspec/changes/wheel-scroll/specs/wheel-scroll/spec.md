## ADDED Requirements

### Requirement: The wheel scrolls the chart
The plain mouse wheel (and a trackpad swipe) over the chart SHALL scroll it, without changing its zoom, and SHALL NOT scroll the page behind it. The chart
SHALL show no scrollbars. Ctrl + wheel (and a pinch) SHALL zoom the chart about the pointer.

#### Scenario: The wheel moves, it does not zoom
- **GIVEN** a chart bigger than its window
- **WHEN** the reader turns the wheel over it
- **THEN** the chart moves under the pointer and its size does not change

#### Scenario: Ctrl + wheel zooms
- **WHEN** the reader turns the wheel with Ctrl held
- **THEN** the chart's size changes about the pointer and the page is not zoomed

### Requirement: The reader may make the wheel zoom
The page SHALL offer a button beside the zoom buttons and a row in Settings that make the plain wheel zoom the chart instead of scrolling it. The choice
SHALL be remembered in the browser and SHALL be the same in both places. Dragging the chart SHALL pan it in either mode.

#### Scenario: The toggle
- **WHEN** the reader presses the button and turns the wheel
- **THEN** the chart zooms; after a reload the button is still pressed, and Settings shows the row ticked

### Requirement: Fit reads rows downwards
In rows (`vertical`), Fit SHALL fit the chart to the width of the window (never below the least size at which text is readable) and show it from the top;
in columns it fits both ways, as before.

#### Scenario: Fit in rows
- **WHEN** the reader presses Fit on a vertical chart in a window lower than the chart
- **THEN** the chart is as wide as the window or narrower, and it is shown from the top
