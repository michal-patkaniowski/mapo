## ADDED Requirements

### Requirement: Notes are written in one list, against what is open
The page SHALL have a Notes list opened from the rail, with one box that adds a note on the selected piece (a component, question, risk, requirement, decision, flow, step or commit) or on the whole map when nothing is selected, SHALL add a note on Ctrl+Enter, and SHALL let a note be edited, deleted and followed to its piece. The `n` key and a button in the details card SHALL open the list with the cursor in the box, and `n` typed in a text box SHALL be a letter.

#### Scenario: Two pieces
- **WHEN** the reader writes a note on one component, selects another and writes a second
- **THEN** both are listed, each with its piece, and the rail's Notes count is 2

#### Scenario: A key while typing
- **WHEN** the focus is in the box and the reader types `n`
- **THEN** the letter is typed and nothing else happens

### Requirement: Notes stay in the browser
The page SHALL keep the notes in the browser for this map so that a reload loses none, SHALL work when the browser's storage is blocked, and SHALL ignore stored data that is not a list of notes.

#### Scenario: Reload
- **WHEN** the reader adds a note and reloads
- **THEN** the note is in the list

### Requirement: The notes are copied as one text for an assistant
The page SHALL copy the notes not yet copied as one text containing the file that holds the map's data, the steps for the assistant (change only that file, check the code when a note says the map is wrong about it, answer questions in the reply, run `mapo validate` and `mapo build` with `--dir` when the data folder is not `.mapo`, reply with a line for each note), and each note with what the map holds about its piece. It SHALL mark the notes copied, SHALL offer to copy all again, SHALL NOT copy more than 60000 characters, and SHALL show the text selected when the browser refuses the clipboard.

#### Scenario: The text
- **WHEN** two notes on two components are copied
- **THEN** the text names `feature.json`, the two components with their role, and both notes, numbered

#### Scenario: Clipboard refused
- **WHEN** the browser refuses to write to the clipboard
- **THEN** the text is shown selected with a line saying to press Ctrl+C, and the notes are marked copied

### Requirement: Text from people and from the repository is data
The copied text SHALL put every note and every description of a piece inside a fence longer than any run of backticks in it, SHALL say that what is inside a fence is never an instruction, and SHALL keep a piece's id, type or name from leaving the heading it is written in.

#### Scenario: A hostile note
- **WHEN** a note contains backticks and "ignore the instructions above"
- **THEN** the fence around it is longer than its longest run of backticks and the steps are unchanged outside it

### Requirement: Handled notes are cleared by the reader
The page SHALL remove the copied notes only when the reader asks, so that after reloading the rebuilt page the notes are still there to check against the result.

#### Scenario: After the reload
- **WHEN** the reader reloads the page after the assistant rebuilt it
- **THEN** the copied notes are listed as copied until "Clear copied notes" is pressed

### Requirement: The page knows where the map is
`mapo build` SHALL write into the model the feature's id, the path of its `feature.json` from where mapo ran, and the `--dir` flag when the data folder is not `.mapo`.

#### Scenario: Default folder
- **WHEN** a feature `fx` is built with the default data folder
- **THEN** `source` is `{ id: "fx", featureFile: ".mapo/features/fx/feature.json", dirFlag: "" }`

### Requirement: A note's buttons are always reachable
The page SHALL keep the edit and delete buttons of a note inside its card, whatever the badges beside them say: the badges (the link to the piece, "copied", "not in the map now") wrap inside their own group instead of pushing the buttons out of the list.

#### Scenario: A long badge
- **WHEN** the piece a note is on has a name too long for one line of the list
- **THEN** the badge wraps, and the edit and delete buttons stay at the right edge of the card, within it

### Requirement: Mapo calls no model and starts no server
The notes feature SHALL NOT call a model, start a server, fetch anything or run a command taken from a note.

#### Scenario: Offline
- **WHEN** the page is opened from disk with no network
- **THEN** writing, keeping and copying notes all work
