## ADDED Requirements

### Requirement: One Settings panel in the header
The viewer SHALL show a Settings button in the header which opens a panel with the reader's options in sections (Layout, Reading,
Graph style, Keyboard) and a reset, SHALL close it on Esc or a click outside and return the focus to the button, and SHALL keep
it above the graph in every graph style.

#### Scenario: Opening and closing
- **WHEN** the reader presses the Settings button and then Esc
- **THEN** the panel opens, then closes, and the Settings button has focus

#### Scenario: Over a layered graph
- **WHEN** the spectacular style is on and the reader opens Settings
- **THEN** the panel is fully visible and every control in it can be clicked

### Requirement: The graph style options are a section of Settings
The viewer SHALL show the graph style picker as a section of Settings instead of a separate button in the graph toolbar, SHALL
omit that section (and only that section) when the theme sets `graph.picker` to false or only one style can be drawn, and SHALL
keep its behaviour, remembered choice and "use the map's own settings" reset.

#### Scenario: The picker switched off
- **WHEN** `graph.picker` is false
- **THEN** Settings is still available with Layout, Reading and Keyboard, and has no Graph style section

### Requirement: Wrap lines is a setting
The viewer SHALL offer "wrap long lines in code and diffs" in Settings and on the `W` key, SHALL remember it, SHALL NOT show a
wrap button with every selection, and SHALL show a short note in code and history views when lines overflow and wrapping is off.

#### Scenario: Toggle with the key
- **WHEN** a component's Code tab is open and the reader presses W
- **THEN** long lines wrap, the Settings option is on, and the choice is restored on the next visit

#### Scenario: Nothing overflows
- **WHEN** no line is wider than its box
- **THEN** no note is shown

### Requirement: The key legend exists and cannot drift
The viewer SHALL list every key it handles, with what it does and when, in the Keyboard section of Settings, SHALL open Settings
at that section on `?`, and SHALL build the legend from the same table that the key handler uses.

#### Scenario: Asking for the keys
- **WHEN** the reader presses ? with nothing being typed
- **THEN** Settings opens at the Keyboard section

#### Scenario: A key without a legend entry
- **WHEN** a test finds a key the handler acts on that is not in the table
- **THEN** the test fails

### Requirement: Reset
The viewer SHALL offer a reset for layout and reading options that restores the defaults, without touching the graph style
choice, which has its own reset.

#### Scenario: Reset
- **WHEN** the reader has chosen rows, wrapped lines and presses Reset
- **THEN** the layout is three columns with default sizes and lines are not wrapped
