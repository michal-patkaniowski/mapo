## MODIFIED Requirements

### Requirement: The chart has two directions
The viewer SHALL draw the chart in one of two directions. In `vertical` (the default) the lanes stand top to bottom and the boxes of a lane left to right,
in the order `lane-order` gives. In `horizontal` the lanes stand left to right and the boxes of a lane top to bottom. The same map SHALL have the same
boxes, lanes and connections in both; only their places differ.

#### Scenario: Vertical is the default
- **GIVEN** a map with no `layout.direction`, in a folder whose `config.json` has none
- **WHEN** it is opened
- **THEN** the first lane is the top row, every lane is below the one before, and the boxes of a lane are left to right

#### Scenario: Horizontal when the map asks
- **GIVEN** a map whose layout direction is `horizontal`
- **WHEN** it is opened
- **THEN** the lanes are columns, drawn at the places `horizontal` always drew them

#### Scenario: Every row is as wide as the widest
- **WHEN** a vertical chart has a row of 3 boxes and a row of 6
- **THEN** both rows' backgrounds are as wide as the 6-box row

### Requirement: The map chooses the direction, the reader may override it
`layout.direction` (`"horizontal"` or `"vertical"`, `"vertical"` when absent) SHALL be read from `config.json` for every map of the folder and from
`feature.json` for one map, the map's value winning, and SHALL be in the model. The page SHALL offer a row "Chart direction" in Settings
(the map's own, Horizontal, Vertical); the reader's choice SHALL be remembered in the browser and SHALL win over the map's.

#### Scenario: A value that is not understood
- **WHEN** `layout.direction` is anything else
- **THEN** `mapo validate` warns (an error with `--strict`), `mapo build` prints the warning, and `vertical` is used
