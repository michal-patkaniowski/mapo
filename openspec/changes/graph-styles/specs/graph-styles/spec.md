## RENAMED Requirements
- FROM: `### Requirement: The spectacular style is immersive`
- TO: `### Requirement: The spectacular style adds depth and motion to the chart`

## MODIFIED Requirements

### Requirement: The look never changes the data
Mapo SHALL keep the embedded data model identical whatever the theme, and SHALL compute the geometry of the graph without reference
to the theme. The `flat`, `modern` and `spectacular` styles SHALL draw the same scene; the `immersive` style MAY lay its own
drawing out, but SHALL keep the lanes in the same order and SHALL NOT change what the map contains.

#### Scenario: Same map, different themes
- **WHEN** the same feature is built with three different themes
- **THEN** the data model embedded in the three pages is byte-identical

#### Scenario: Same geometry in the chart styles
- **WHEN** the same feature is drawn in `flat`, `modern` and `spectacular`
- **THEN** every node and lane has the same position and size at rest

#### Scenario: Immersive keeps the order and the content
- **WHEN** the same feature is drawn in `immersive`
- **THEN** it shows the same components in the same lanes in the same lane order, and every edge of the model

### Requirement: The graph style is a parameter
Mapo SHALL accept `theme.graph.style` (`flat`, `modern`, `spectacular`, `immersive`; default `flat`), `theme.graph.motion` (`auto`,
`off`), `theme.graph.depth` (0 to 100), `theme.graph.picker` (true, false), `theme.graph.effects` (switches, see below) and
`theme.graph.orbs` (options, see below), and SHALL keep the same keyboard, focus and screen-reader behaviour in every style.

#### Scenario: Reduced motion
- **WHEN** the reader's system asks for reduced motion
- **THEN** no style animates or moves the camera, whatever `motion` says

#### Scenario: A large map
- **WHEN** the map has more than 150 components and `motion` is `auto`
- **THEN** animation is off

#### Scenario: A setting that does not apply
- **WHEN** `depth` is set with the `flat` style, or `orbs` with a style that is not `immersive`
- **THEN** validation warns and the setting is ignored

#### Scenario: An unknown value
- **WHEN** `theme.graph.style` is `neon`
- **THEN** validation reports an error and the `flat` style is used

### Requirement: Readers can choose the graph style
Mapo SHALL show, when more than one graph style can be drawn, a picker (a section of the Settings panel in the header, see `settings-panel`) for the style, for motion and, under details, for every
effect and orb option; SHALL use the theme's settings as the defaults; SHALL remember the reader's choice in the browser and let it
win over the theme for each setting it covers; and SHALL NOT show the picker or apply a stored choice when `graph.picker` is false.

#### Scenario: A reader picks a style
- **WHEN** the reader chooses `modern` on a map whose theme says `flat`
- **THEN** the graph is redrawn as cards, the data and the layout are unchanged, and the choice is still in effect after a reload

#### Scenario: Back to the theme's defaults
- **WHEN** the reader chooses "map default"
- **THEN** the stored choice is removed and the theme's settings are used

#### Scenario: A stored value that is not valid
- **WHEN** the stored value names a style or an option that does not exist, or the stored text is not readable
- **THEN** it is ignored and the theme's value is used

#### Scenario: Storage is blocked
- **WHEN** the browser refuses to read or write its storage
- **THEN** the picker still works for the current visit and nothing fails

#### Scenario: The picker is switched off
- **WHEN** `graph.picker` is false
- **THEN** no picker section is shown in Settings (the panel itself stays) and a stored choice is not applied

## ADDED Requirements

### Requirement: The spectacular style adds depth and motion to the chart
Mapo SHALL provide a `spectacular` style that draws the same chart as `flat` with depth and motion, and SHALL ship the preset
`spectacular` with every effect switched on.

#### Scenario: Layering alone moves nothing
- **WHEN** the `spectacular` style is on and the camera's tilt is zero, however far apart the layers are
- **THEN** every node and lane is in the same place and the same size as in the `flat` style

#### Scenario: Depth appears with the tilt
- **WHEN** the camera is tilted (it rests at a tilt that follows `depth`, and the mouse turns it further when `parallax` is on)
- **THEN** the lanes and their boxes are seen at different depths and move relative to one another

#### Scenario: Clicking a tilted node
- **WHEN** the camera is tilted and the reader clicks a node with a real pointer
- **THEN** that node is selected

#### Scenario: Depth zero
- **WHEN** `depth` is 0
- **THEN** the chart is drawn without layering or tilt

### Requirement: The modern style draws cards
Mapo SHALL provide a `modern` style that draws components as cards with a soft shadow and the lanes quieter, with hover and focus
feedback, and SHALL ship the preset `modern`.

#### Scenario: Same positions as flat
- **WHEN** the `modern` style is on
- **THEN** every node and lane is in the same place and the same size as in the `flat` style

### Requirement: Every effect can be switched on its own
Mapo SHALL provide, under `theme.graph.effects`, the switches `cards`, `parallax`, `entrance`, `flow`, `lights`, `glow`, `floor`,
`fade`, `fly` and `panels`, and SHALL let a theme and the picker set each of them independently of the presets.

#### Scenario: Spectacular without the floor
- **WHEN** a theme starts from the `spectacular` preset and sets `floor` to false
- **THEN** every other effect stays on and the floor is not drawn

#### Scenario: An unknown switch
- **WHEN** the theme names a switch that does not exist
- **THEN** validation reports it

### Requirement: Animation is limited to what is being looked at
Mapo SHALL animate the flow of light only along the connections of the selected component, SHALL cap the travelling lights at 14
and spread them over the connections, and SHALL NOT animate all connections of a map continuously.

#### Scenario: Nothing selected
- **WHEN** no component is selected
- **THEN** no connection has a continuous dash animation

#### Scenario: Many connections
- **WHEN** the map has 41 connections and `lights` is on
- **THEN** at most 14 lights travel

### Requirement: The immersive style draws orbs and nothing moves when the reader interacts
Mapo SHALL provide an `immersive` style that draws components as orbs in a small 3D space, from the same data and lanes, SHALL
ship the preset `immersive`, and SHALL NOT change the position of any orb in response to hovering, selecting or clearing.

#### Scenario: Lanes stay visible
- **WHEN** the `immersive` style is on
- **THEN** each lane is drawn as a slab with its title, in the same order as in the chart styles, and a long lane wraps into several columns

#### Scenario: Hover
- **WHEN** the reader hovers an orb
- **THEN** that orb is enlarged, the orbs it is connected to keep their colour, every other orb is greyed, its connections are lit and named by their type, and no orb has changed position

#### Scenario: Select
- **WHEN** the reader clicks an orb
- **THEN** the real component is selected (the detail panel shows it) and the same emphasis stays after the pointer leaves, until the selection is cleared

#### Scenario: Hover while something is selected
- **WHEN** the reader hovers another orb while one is selected
- **THEN** that orb's neighbourhood is emphasised, and when the pointer leaves it the selection's emphasis returns

#### Scenario: Something other than a component is chosen
- **WHEN** the reader chooses a question, risk, flow or commit
- **THEN** the components it concerns are emphasised and the others greyed

#### Scenario: Clearing
- **WHEN** the reader presses Escape
- **THEN** no orb is greyed, all have the same size, and none has changed position

#### Scenario: Keyboard
- **WHEN** an orb has keyboard focus
- **THEN** it is emphasised exactly as when hovered, and Enter or Space selects it

### Requirement: Orb appearance is configurable
Mapo SHALL provide under `theme.graph.orbs` the options `caption` (`inside`, `below`, `beside`; default `inside`), `look` (`glossy`,
`glass`, `flat`; default `glossy`), `size` (`uniform`, `connections`; default `uniform`) and `orbit` (true, false), and SHALL
break a caption inside an orb into at most three short lines at camelCase boundaries, dots, dashes and spaces.

#### Scenario: A caption inside
- **WHEN** a component is called `detailComponent` and the caption is `inside`
- **THEN** it is shown as `detail` and `Component` on two lines inside the orb

#### Scenario: A long name
- **WHEN** a name does not fit in three lines
- **THEN** the last line ends with an ellipsis and the full name is in the orb's tooltip

#### Scenario: Changing an option
- **WHEN** the reader changes the caption in the picker
- **THEN** the orbs are redrawn with it and the choice is remembered

### Requirement: The immersive style has a size limit
Mapo SHALL NOT offer the `immersive` style for a map with more than 120 components, SHALL say why in the picker, and SHALL use
the theme's other style (or `flat`) instead.

#### Scenario: A big map
- **WHEN** the map has 200 components and the theme says `immersive`
- **THEN** the page is drawn in `flat`, validation warns, and the picker explains the limit

### Requirement: The side panels respond to a change of selection, not to every redraw
Mapo SHALL, when the `panels` effect is on and motion is allowed, animate the detail panel when a different item is chosen (in the
chart or in the left panel), and SHALL only fade it when the same item is redrawn, for example on a change of its own tab.

#### Scenario: Another item
- **WHEN** the reader chooses another component in the chart
- **THEN** the blocks of the detail panel arrive one after another with a light sweep

#### Scenario: Its own tab
- **WHEN** the reader switches the detail panel from Overview to Code
- **THEN** the content fades in and there is no sweep and no stagger

#### Scenario: An item in the left panel
- **WHEN** the reader chooses a card in the left panel
- **THEN** the detail panel animates as for another item

### Requirement: Controls stay usable over animation
Mapo SHALL keep the close and "Wrap lines" controls of the detail panel above its animated content so that they always receive
clicks.

#### Scenario: Every style
- **WHEN** a component is selected in `flat`, `modern`, `spectacular` or `immersive`
- **THEN** clicking "Wrap lines" toggles wrapping and clicking the close control clears the selection

### Requirement: Legend items carry the colour of what they switch
Mapo SHALL draw each legend item for an edge kind with that kind's colour, in every style, and SHALL give its checkbox the same
colour, so that no item takes the browser's default colour.

#### Scenario: Different colours
- **WHEN** the legend lists five edge kinds
- **THEN** the five items have five different colours

#### Scenario: Switching a kind off
- **WHEN** the reader unchecks an edge kind
- **THEN** its connections are hidden in every style, including `immersive`, and the item is greyed

### Requirement: Styles use an interface, not the page
Mapo SHALL give the graph styles an explicit interface to the viewer (the scene, the model's components and edges, the real
elements, the current highlight, a way to select, a way to be told of changes), and styles SHALL NOT read the page's structure to
find them.

#### Scenario: A style replaces the drawing
- **WHEN** the `immersive` style hides the chart's own drawing
- **THEN** selection, filters and keyboard use still go through the chart's real nodes
