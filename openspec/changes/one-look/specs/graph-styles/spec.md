## REMOVED Requirements

### Requirement: The immersive style draws orbs and nothing moves when the reader interacts
**Reason**: the orbs were a second renderer with its own layout, hit-testing, limit and options, and the least used part of the viewer. The cards are the one drawing.
**Migration**: `immersive` in a theme or in a stored choice is read as `modern`; `mapo validate` warns and says to choose a look.

### Requirement: Orb appearance is configurable
**Reason**: there are no orbs. `graph.orbs` is accepted, ignored and warned about.

### Requirement: The immersive style has a size limit
**Reason**: the limit (200 components) belonged to the orbs, which were repositioned in the browser every frame.

## ADDED Requirements

### Requirement: The modern style has looks
Mapo SHALL draw the chart in one style, `modern`, in one of four looks: `soft` (the default), `crisp`, `bold` and `band`. A look SHALL differ from another only in the values of custom properties (the radius, border, shadow and fill of the cards and lanes, the size of the status stripe, the width of the connections), SHALL NOT change the position or size of anything, SHALL NOT change which effects are on, and SHALL follow the colours of the theme and the palette. The look comes from the reader's choice, else the theme's `graph.look`, else `soft`; a value that is not a look is ignored.

#### Scenario: A look is chosen
- **WHEN** the reader chooses `crisp` under Settings, "Graph look"
- **THEN** the page's `<body>` has the class `l-crisp` and no other look's, the cards are drawn with small radii and no shadow, and the choice is there after a reload

#### Scenario: Nothing moves
- **WHEN** the look changes from `soft` to `bold`
- **THEN** every box is in the same place and the same size, and the same effects are on

#### Scenario: No look
- **WHEN** neither the theme nor the reader names a look
- **THEN** the cards are drawn as `soft`, as they were before looks existed

#### Scenario: A look that is not one
- **WHEN** a theme says `"look": "neon"`
- **THEN** `mapo validate` reports an error, `mapo build` ignores the value and `soft` is used

#### Scenario: The look and the cards effect
- **WHEN** the `cards` effect is off
- **THEN** the chart is the plain one, and Settings says to switch Cards on to see the look

### Requirement: The measures of the cards are custom properties
Mapo SHALL set every measure a look changes as a custom property on `body.fx-cards` (`--lane-*`, `--card-*`, `--stripe-*`, `--edge-*`) with the values of `soft` as the defaults, and each look SHALL set all of them, so that a theme's `theme.css` can change one measure without a look.

#### Scenario: One measure
- **WHEN** a `theme.css` says `body { --card-r: 2px }`
- **THEN** the cards have a radius of 2px in every look (the built-in values weigh nothing, so a rule of the theme wins over them)

## MODIFIED Requirements

### Requirement: The graph style is a parameter
`modern` SHALL be the only style. `flat`, `spectacular` and `immersive` SHALL stay valid names in a theme and in a reader's stored choice and mean `modern` (`flat`: with every effect off); `mapo validate` SHALL say what each means now. A style a newer version of Mapo can draw SHALL be accepted and `modern` used, with a warning.

#### Scenario: The orbs' name
- **WHEN** a theme says `"style": "immersive"`
- **THEN** the page is drawn as `modern` in the `soft` look and `validate` warns that the orbs are gone

#### Scenario: Options of the orbs
- **WHEN** a theme has `"orbs": { "caption": "below" }`
- **THEN** `validate` warns that the options are ignored, and nothing else changes
