## ADDED Requirements

### Requirement: Every distinct thing opened is a stop in the history
The viewer SHALL add an entry to the browser's history whenever the reader opens a different component, question, risk,
requirement, decision, flow or commit, and whenever the reader clears the selection, so that the browser's Back and Forward
return to it.

#### Scenario: Back to the previous component
- **WHEN** the reader opens component A, then component B, then presses Back
- **THEN** the graph and the Details panel show A, and Forward shows B again

#### Scenario: The same thing again
- **WHEN** the reader opens a component that is already open
- **THEN** no entry is added

#### Scenario: Undoing a deselect
- **WHEN** the reader presses Esc to clear the selection and then goes Back
- **THEN** the previous selection is restored

### Requirement: Moving inside a thing does not add stops
The viewer SHALL NOT add an entry for stepping between the steps of the same flow or for switching the Details tab
(overview, code, history); these update the current entry instead.

#### Scenario: Stepping through a flow
- **WHEN** the reader opens a flow, steps through eight steps and presses Back once
- **THEN** the view before the flow was opened is shown

#### Scenario: Reload keeps the view
- **WHEN** the reader is on the Code tab of a component and reloads the page
- **THEN** the same component and the Code tab are shown

### Requirement: The address stays readable and old links work
The viewer SHALL write the current thing and Details tab into the address fragment, SHALL still open addresses of the earlier
form (`#component:id`), and SHALL treat unknown or missing ids in an address as "nothing selected".

#### Scenario: An old link
- **WHEN** the page is opened at `#component:parser`
- **THEN** the component `parser` is selected on its overview tab

### Requirement: Buttons and a list of recent items
The viewer SHALL show Back and Forward buttons in the Details panel, disabled when there is nowhere to go, and a list of the most
recent items that jumps to the one chosen.

#### Scenario: At the start of the trail
- **WHEN** the reader has just opened the page
- **THEN** Back is disabled

#### Scenario: Jumping from the list
- **WHEN** the reader chooses an earlier item from the recent list
- **THEN** that item is shown, and Forward leads to the item they were on

### Requirement: The trail survives a reload and stays bounded
The viewer SHALL keep the trail across a reload of the same tab, SHALL start a new trail when it cannot be restored, and SHALL
keep at most 100 entries.

#### Scenario: Reload
- **WHEN** the reader opens five items, reloads, and presses Back
- **THEN** the fourth item is shown

#### Scenario: History cannot be written
- **WHEN** the browser refuses to write history entries
- **THEN** the in-page Back and Forward buttons still work, and nothing else fails

### Requirement: Keys for the trail
The viewer SHALL go back on Backspace and Alt+Left, SHALL go forward on Shift+Backspace and Alt+Right, and SHALL use the plain
Left and Right arrows for the trail when no flow is open (and for flow steps when one is), except while the focus is in a
text box, a select, a slider, a splitter or an open dialog.

#### Scenario: Backspace
- **WHEN** nothing is being typed and the reader presses Backspace
- **THEN** the previous item is shown

#### Scenario: Typing in the search box
- **WHEN** the search box has focus and the reader presses Backspace
- **THEN** a character is deleted and the trail does not move

#### Scenario: A focused splitter
- **WHEN** a splitter has focus and a flow is open and the reader presses Right
- **THEN** the panel is resized and the flow does not step
