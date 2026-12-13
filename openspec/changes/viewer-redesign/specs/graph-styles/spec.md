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

### Requirement: The reader sets the size of the details card and the place of both cards
The details card SHALL be resizable by its right, left and bottom edges and its bottom corners, within 300 by 160 px at the least and the chart at the most; the list a rail button opens SHALL be movable by its header; and the places of both and the size of the details card SHALL be remembered in the browser and applied after a reload, until the reader double-clicks the header of the card.

#### Scenario: A smaller card
- **WHEN** the reader pulls the right edge of the card 80 px inward
- **THEN** the card is 80 px narrower and stays where it was

#### Scenario: A reload
- **GIVEN** the reader has moved and resized the card
- **WHEN** the page is reloaded and the same item is open
- **THEN** the card is in the same place and of the same size

#### Scenario: Limits
- **WHEN** the reader pulls a corner far inward, or far outward
- **THEN** the card is 300 by 160 px, or fills the chart less its margin, and not otherwise

#### Scenario: The list out of the way
- **WHEN** the reader takes the list by its header and puts it elsewhere, and reloads and opens the same list
- **THEN** it is where it was left; a double click on its header puts it back beside the rail

### Requirement: A flow is walked from the details card
The controls of a flow (previous step, the place in the walk, next step) SHALL be in the header of the details card, above the list of its steps, and SHALL NOT be a bar outside the card. The list SHALL mark the step the walk is at, and a step in it SHALL be a place to go to.

#### Scenario: Not begun
- **WHEN** a flow is opened
- **THEN** the controls say how many steps it has, and no step is marked

#### Scenario: Walking
- **WHEN** the reader presses the next-step button, the right arrow, or a step in the list
- **THEN** the controls say "Step n of N" and the list marks step n

#### Scenario: Closing
- **WHEN** the reader closes the card
- **THEN** the flow is left, and a reload does not bring it back
