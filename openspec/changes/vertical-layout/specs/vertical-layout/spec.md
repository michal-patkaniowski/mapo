## ADDED Requirements

### Requirement: The chart has two directions
The viewer SHALL draw the chart in one of two directions. In `horizontal` the lanes stand left to right and the boxes of a lane top to bottom. In
`vertical` the lanes stand top to bottom and the boxes of a lane left to right, in the order `lane-order` gives. The same map SHALL have the same
boxes, lanes and connections in both; only their places differ.

#### Scenario: Horizontal is as before
- **GIVEN** a map with no `layout.direction`
- **WHEN** it is opened
- **THEN** the lanes are columns, drawn at the places they were drawn before this change

#### Scenario: Vertical
- **GIVEN** a map whose layout direction is `vertical`
- **WHEN** it is opened
- **THEN** the first lane is the top row, every lane is below the one before, and the boxes of a lane are left to right with the first of the lane's order at the left

#### Scenario: Every row is as wide as the widest
- **WHEN** a vertical chart has a row of 3 boxes and a row of 6
- **THEN** both rows' backgrounds are as wide as the 6-box row

### Requirement: Connections follow the direction
In `vertical`, a connection to a box in a lane below SHALL leave the bottom of the box and enter the top of the target; to a lane above, leave the top and
enter the bottom; within a lane, leave the bottom and return to the bottom of the other box.

#### Scenario: Forward and backward
- **WHEN** `a` is in an upper row and `b` in a lower one, with `a calls b` and `b returns_to a`
- **THEN** the first connection starts at the bottom of `a` and ends at the top of `b`, the second starts at the top of `b` and ends at the bottom of `a`

### Requirement: The map chooses the direction, the reader may override it
`layout.direction` (`"horizontal"` or `"vertical"`, `"horizontal"` when absent) SHALL be read from `config.json` for every map of the folder and from
`feature.json` for one map, the map's value winning, and SHALL be in the model. The page SHALL offer a row "Chart direction" in Settings
(the map's own, Horizontal, Vertical); the reader's choice SHALL be remembered in the browser and SHALL win over the map's.

#### Scenario: The map's own
- **WHEN** `config.json` has `"layout": { "direction": "vertical" }`
- **THEN** the maps of the folder open vertical, and the model has `layout.direction` `vertical`

#### Scenario: A map overrides the folder
- **WHEN** the folder says `vertical` and one `feature.json` says `horizontal`
- **THEN** that map opens horizontal

#### Scenario: The reader overrides the map
- **GIVEN** a map that is horizontal
- **WHEN** the reader chooses Vertical in Settings
- **THEN** the chart is drawn vertical, the selected component stays selected, and after a reload it is still vertical; choosing "the map's own" returns to horizontal

#### Scenario: A value that is not understood
- **WHEN** `layout.direction` is anything else
- **THEN** `mapo validate` warns (an error with `--strict`), `mapo build` prints the warning, and `horizontal` is used

### Requirement: The picture follows the chart
Export (PNG, SVG, copy) SHALL draw the chart as it is drawn, so a vertical chart gives a vertical picture. `mapo image` SHALL use the map's `layout.direction`.

#### Scenario: A vertical picture
- **WHEN** a vertical chart is exported
- **THEN** the picture's connections run top to bottom and its rows are one under the other

### Requirement: The help names the direction
"How to read this" SHALL say that callers stand above what they call in `horizontal` and to the left of it in `vertical`.
