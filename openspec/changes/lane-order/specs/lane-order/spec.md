## ADDED Requirements

### Requirement: Boxes in a lane are ordered by who uses whom
The viewer SHALL order the boxes of each lane by call structure, unless `layout.orderByFlow` is false: a box that is above another in the
edges that say so SHALL be above it in the lane, and the order SHALL be the same every time for the same map.

#### Scenario: A master above its subordinates
- **GIVEN** a lane whose components are written leaf first, then a middle one, then a master, with `master calls middle` and `middle calls leaf`
- **WHEN** the map is opened
- **THEN** the lane shows the master, the middle one, then the leaf, top to bottom

#### Scenario: A chain counts, not the number of callers
- **GIVEN** `top calls a`, `top calls b`, `a calls b`
- **WHEN** the lane is ordered
- **THEN** `top` is first, `a` second and `b` last

#### Scenario: Ties
- **WHEN** two boxes are at the same depth
- **THEN** the one with more edges going out than coming in is first, and then the one written first

#### Scenario: Cycles
- **WHEN** components call each other in a cycle
- **THEN** the cycle counts as one step and the order is still defined

#### Scenario: Boxes with no structure
- **WHEN** a component has no edge that orders (or only such edges to things that are not components)
- **THEN** it stays in the written order, after the connected ones

### Requirement: The vocabulary says which edges order
An edge type SHALL order boxes only if the vocabulary gives it `orders`: `down` puts the edge's `from` above its `to`, `up` the reverse.
The shipped vocabulary SHALL give `down` to `calls`, `dispatches_to`, `imports`, `depends_on` and `inherits`, and `up` to `returns_to`.

#### Scenario: A reversed edge
- **WHEN** `a returns_to b`
- **THEN** `b` is above `a`

#### Scenario: A type with no say
- **WHEN** the only edges between two components are `reads` edges
- **THEN** their order is the written order

#### Scenario: A repository's own type
- **WHEN** a repository's `vocabulary.json` gives its edge type `invokes` the property `orders: "down"`
- **THEN** `invokes` edges order boxes like `calls`

### Requirement: The order can be switched off in JSON, not in the page
The setting `layout.orderByFlow` (a boolean, true when absent) SHALL be read from `config.json` for every map of the folder and from
`feature.json` for one map, the map's value winning. The page SHALL NOT offer a control for it. The resolved value SHALL be in the model.

#### Scenario: Off for a folder
- **WHEN** `config.json` has `"layout": { "orderByFlow": false }`
- **THEN** the lanes show the components in the order of `feature.json`, and the model has `layout.orderByFlow` false

#### Scenario: A map overrides the folder
- **WHEN** the folder says false and the map's `feature.json` says true
- **THEN** that map is ordered by who uses whom

#### Scenario: A value that is not understood
- **WHEN** `layout.orderByFlow` is not a boolean, or `layout` has another key, or is not an object
- **THEN** `mapo validate` warns (an error with `--strict`), `mapo build` prints the warning, and the default (on) is used

### Requirement: The opening panel says what the order means
"How to read this" SHALL say, while the order is on, that callers stand above what they call and which way a line runs, and SHALL say nothing about it while `layout.orderByFlow` is false.

#### Scenario: On
- **WHEN** a map is opened with the order on
- **THEN** the opening panel has the sentence about the order

#### Scenario: Off
- **WHEN** a map is opened with `layout.orderByFlow` false
- **THEN** the opening panel does not mention it

### Requirement: The dimensions that control flow implies are named for what they add
The shipped vocabulary SHALL label the `dependency` dimension "Passive dependency" and the `data_flow` dimension "Passive data flow", and keep their ids.

#### Scenario: Existing maps
- **WHEN** a map or a vocabulary file uses the dimension id `dependency` or `data_flow`
- **THEN** it works as before, and the legend and the tooltips say "Passive dependency" and "Passive data flow"
