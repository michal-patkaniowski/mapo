## MODIFIED Requirements

### Requirement: The immersive style has a size limit
Mapo SHALL NOT offer the `immersive` style for a map with more than **200** components, SHALL say why in the picker, and SHALL use
the theme's other style (or `modern`) instead.

#### Scenario: Too many components
- **WHEN** the map has 250 components and the theme says `immersive`
- **THEN** the page is drawn in `modern`, validation warns, and the picker explains the limit

#### Scenario: A large map within the limit
- **WHEN** the map has 142 components and the theme says `immersive`
- **THEN** the orbs are drawn

### Requirement: The immersive style draws orbs and nothing moves when the reader interacts
Mapo SHALL provide an `immersive` style that draws each component as a quiet tinted disc with a ring in its status colour and the glyph of its kind,
with the name below it and the chart's marks for what is open on it, from the same data and lanes, and SHALL NOT change the position of any orb in
response to hovering, selecting or clearing. It SHALL NOT draw stars, a floor or gradients.

#### Scenario: The orb under the pointer
- **WHEN** the pointer is on an orb
- **THEN** that orb is drawn much larger than the others and a card shows the line under the name, how much the feature wrote, the tests, how it differs from the design and where its code is
- **AND** the others stay readable and the view does not move

#### Scenario: An older look
- **WHEN** a theme or a stored choice says `glossy` or `glass`
- **THEN** it is read as `quiet`; `flat` is read as `solid`; `floor` is ignored

## ADDED Requirements

### Requirement: Marks are drawn once
Mapo SHALL draw each mark (an open question, an open risk, a linked test, no linked test, how much was written, a difference from the design, and the advice on the shape of the map) from one table, and SHALL use the same icon on the chart, in the lists, in the details and in "How to read this".

#### Scenario: Two meanings that colour does not tell apart
- **WHEN** the page is seen without colour
- **THEN** an open question (a circle with `?`) and an open risk (a triangle with `!`) differ in shape

#### Scenario: A count
- **WHEN** a component has one open question
- **THEN** its mark has no number; with two, it shows 2

### Requirement: The chart is readable and held by the reader
The chart SHALL show every name whole, SHALL have no scrollbars, SHALL be panned by dragging and zoomed by the wheel about the pointer, and SHALL keep its zoom and position for each map.

#### Scenario: A long name
- **WHEN** a component's name is longer than the default box
- **THEN** its box and its lane are wider, and the name is not cut

#### Scenario: Selecting
- **WHEN** a box is selected
- **THEN** it is centred in the part of the window the cards leave free, and the zoom is not changed

### Requirement: The card for a box can be put aside and its chips go somewhere
The card of a component SHALL stand beside its box with a space between them, SHALL be movable by its header and be given back to the rules by a double click on it, and each chip in its header that counts something SHALL go to what it counts.

#### Scenario: Hover is not a click
- **WHEN** the pointer is on a box
- **THEN** the box and its connections are lit and the others recede, and no card opens; `Enter` opens it

#### Scenario: A chip with one thing
- **WHEN** a component has one open risk and the reader activates the chip that says so
- **THEN** that risk is opened

#### Scenario: A chip with several
- **WHEN** a component has two open questions and the reader activates their chip
- **THEN** the Overview tab scrolls to the section of the open questions and risks, and the section is lit for a moment
