## ADDED Requirements

### Requirement: A lane says how many tiles it holds
The page SHALL show, on every lane, how many tiles it has, and SHALL mark a lane as crowded when it has more than 7.

#### Scenario: A lane within the limit
- **GIVEN** a lane of 5 tiles
- **WHEN** the map is opened
- **THEN** the lane shows `5` in the colour of secondary text

#### Scenario: A crowded lane
- **GIVEN** a lane of 9 tiles
- **WHEN** the map is opened
- **THEN** the lane shows `crowded · 9` in the warning colour with the icon of merging, and its title says the limit is 7 and what to do (merge tiles, or split the lane)
- **AND** every tile is still drawn

#### Scenario: Components with no known lane
- **WHEN** a component's `group` is missing or not in `groups`
- **THEN** its tile is counted in a lane called Other

### Requirement: An author can advise on the shape of a tile
`feature.json` SHALL accept `restructure` on a component: `action` (`merge`, `split`, `move`, `keep`), `with` (the tiles to be merged with), `to` (the lane to move to) and `why`. The model SHALL carry it on the component as advice with `source: "authored"`.

#### Scenario: A tile that does too much
- **GIVEN** a component with `restructure: { "action": "split", "why": "It parses and renders" }`
- **WHEN** the map is opened
- **THEN** the tile shows the mark of splitting and the card's header has a chip with the same mark
- **AND** the card has a "Shape of the map" section with the reason and the words "said by the author of the map"

#### Scenario: Advice that nobody knows
- **WHEN** `action` is not one of the four
- **THEN** `mapo validate` reports an error and the model carries no advice from it

#### Scenario: Keep
- **WHEN** a component has `restructure: { "action": "keep", "why": "..." }`
- **THEN** the tile shows no mark, and no derived advice is made for it
- **AND** the card says that it is kept as it is, on purpose, with the reason

### Requirement: Mapo finds some structure advice itself, and says so
The model SHALL add advice with `source: "derived"` where the data says so, and only there.

#### Scenario: A helper
- **GIVEN** `a calls helper` and `a calls other`, `other calls a`, all in one lane, and `helper` has no other link
- **THEN** `helper` is advised to merge with `a`, and `a` and `other` are not

#### Scenario: Not a helper
- **WHEN** the caller is in another lane, or there are two callers, or the tile has a link of its own, or the tile is a test, a document or a plan
- **THEN** no advice is made

#### Scenario: Too long, too connected
- **WHEN** a function, class or module is more than 400 lines (when git has been read), or is linked to more than 8 other tiles
- **THEN** it is advised to split, with the number in the reason

#### Scenario: The author said something
- **WHEN** the author gave advice (of any action) on a tile
- **THEN** no derived advice is made for it

### Requirement: Validation keeps the advice honest
`mapo validate` SHALL report: an unknown `action` (error), `merge` without `with` (error), `move` without `to` or with a `to` that is not a lane (error), a component named in `with` that does not exist or is the component itself (error), and advice without `why` (warning).

#### Scenario: Merge with nothing
- **WHEN** a component says `merge` and no `with`
- **THEN** validation fails and names the component

### Requirement: The Structure list shows the shape of the whole map
The page SHALL have a Structure list, with the lanes and their tile counts and every piece of advice with its reason and where it came from, and "How to read this" SHALL count each mark.

#### Scenario: The list is empty
- **WHEN** no lane is crowded and there is no advice
- **THEN** the list says so, and its count is 0

### Requirement: The authoring skill draws maps a person can take in
`skill/SKILL.md` SHALL tell an assistant to make one tile for each module or class that has a job of its own, at most 7 in a lane, one tile for each kind of test, to leave what is not built out of the map (unless the design plans it), and to put `restructure` with a reason on a tile that is shaped wrongly instead of drawing a tidier slicing.

#### Scenario: The code is shaped wrongly
- **WHEN** a file does four jobs
- **THEN** the skill says to draw it as one tile and write `restructure: split` with the reason, and not to invent four tiles
