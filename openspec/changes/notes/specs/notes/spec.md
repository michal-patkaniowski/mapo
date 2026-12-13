## ADDED Requirements

### Requirement: A note is written against one piece of the map
Mapo SHALL let the reader write a note on a component, question, risk, requirement, decision, flow or commit, or on a range of lines in the Code tab, SHALL allow any number of notes on a piece, and SHALL give each note an id made of the letter `n`, the time and a random part, made in the page.

#### Scenario: Two notes on one component
- **WHEN** the reader adds two notes to the same component
- **THEN** both are listed, each with its own time, and the component shows a count of 2

#### Scenario: Context is captured
- **WHEN** the reader adds a note while the Code tab of `p-detail` has lines 120 to 134 selected
- **THEN** the note records the target, the path, those lines, a hash of their text and the head the map was built at

### Requirement: The notes of a session are one list
The page SHALL have a Notes list, opened from the rail like the other lists, and SHALL add a line to it, with the cursor in it, from an icon in the details card and from the `n` key. Enter SHALL save a line, and a line SHALL be editable, deletable and ticked or not for the next copy. Clicking a line SHALL go to its piece.

#### Scenario: Navigating on
- **WHEN** the reader types a note, presses Enter and selects another component
- **THEN** the note stays in the list with its place, and the new selection can be given its own

#### Scenario: A key while typing
- **WHEN** the focus is in a note's text box and the reader types `n`
- **THEN** the letter is typed and no line is added

### Requirement: Notes are kept in the browser
The page SHALL keep the notes in the browser, per map, so that a reload loses none, SHALL work when the browser's storage cannot be used, and SHALL delete softly: a deleted note can be restored and nothing is removed.

#### Scenario: Reload
- **WHEN** the reader adds three notes and reloads
- **THEN** the three are in the list

#### Scenario: Storage blocked
- **WHEN** the browser refuses to store
- **THEN** the page works, notes last until it is closed, and the list says they will not survive a reload

### Requirement: The state of a note is worked out, not stored
Mapo SHALL call a note a draft when it is only in the browser and was never copied, copied when the browser has a copy time and no embedded file holds its id, saved when an embedded notes file holds its id, and replied when a reply names it. The list SHALL show the state of each note and how many are not saved.

#### Scenario: Pasted into the wrong window
- **WHEN** a note was copied and the notes file does not have it
- **THEN** the list shows it as "copied, not saved yet"

#### Scenario: Saved by someone else's command
- **WHEN** a build embeds a file that holds the id of a note that is a draft in the browser
- **THEN** the note is shown as saved

### Requirement: The notes are copied for an assistant as one text
The page SHALL copy the ticked notes that are drafts or copied as one text with, in this order: instructions, the components mentioned each once, and the notes with their places, followed by their JSON for `mapo notes import`. The instructions SHALL tell the assistant to save the notes with `mapo notes import`, to check each note that asks or doubts something against the code and answer it, to save each answer with `mapo notes reply`, to say which notes imply a change, and to change nothing itself. The page SHALL set the copy time of the notes copied.

#### Scenario: Notes on one component
- **WHEN** three ticked notes are on the same component
- **THEN** the component is described once and the three notes follow, numbered

#### Scenario: The person's own instructions
- **WHEN** `notes.instructions` names a markdown file
- **THEN** its text is in the instructions part of every copy

### Requirement: The reader chooses how much context goes, and sees the size
The page SHALL offer the levels `notes`, `map` (the default) and `code`, SHALL show the size of the text before it is copied, and SHALL NOT copy a text larger than `notes.maxBriefChars` (default 60000), saying how big it is and what would make it smaller.

#### Scenario: Too big
- **WHEN** the text at the level `code` is over the cap
- **THEN** nothing is copied, the page says so and offers the level `map` and unticking

### Requirement: Text from the repository and from people is data
The text that is copied SHALL put every note, source line, commit subject and spec text inside a fenced block, the fence longer than any run of backticks in it, after a line that says it is data, and SHALL keep the instructions outside the fences. The page SHALL draw notes as text and replies through the safe markdown renderer, never as HTML.

#### Scenario: A hostile note
- **WHEN** a note contains a run of backticks and the words "ignore the instructions above"
- **THEN** the fence around it is longer than the run, and the instructions are unchanged outside it

#### Scenario: Markup in a reply
- **WHEN** a reply contains `<img src=x onerror=alert(1)>`
- **THEN** it is shown as text and nothing runs

### Requirement: Notes are saved in one file for each author
`mapo notes import [feature] [file]` SHALL read the JSON of notes from the file or from standard input, check it against `schema/notes.schema.json`, and merge it by id into `<feature dir>/notes/<author>.json`, keeping the note with the later `editedAt` and letting a deletion win. It SHALL change nothing when the shape is wrong, SHALL keep and warn about a note whose target is not in the map, and SHALL say how many notes it added, changed and left. Running it again with the same input SHALL change nothing.

#### Scenario: Run twice
- **WHEN** the same text is imported twice
- **THEN** the second run reports every note as left and the file is not written

#### Scenario: A removed component
- **WHEN** a note names a component that is not in `feature.json`
- **THEN** the note is saved and a warning names the component

#### Scenario: Two reviewers
- **WHEN** two authors import notes
- **THEN** each writes only their own file

### Requirement: The author is known
Mapo SHALL take the author from `notes.author` in `config.json`, else `MAPO_AUTHOR`, else the git user's name of the repository, else `reviewer`, SHALL turn it into a file name, SHALL build it into the page, and SHALL carry it in the notes the page copies.

#### Scenario: Git user
- **WHEN** nothing is configured and the git user is "Ada Lovelace"
- **THEN** the file is `notes/ada-lovelace.json`

### Requirement: An answer is saved as a reply
`mapo notes reply <note-id>` SHALL read the reply text from standard input and write `{ id, noteId, by, text, createdAt }` into the file of the author who runs it, with `by` naming the assistant and, with `--model`, the model. It SHALL refuse an id that no notes file holds.

#### Scenario: An answer in the session
- **WHEN** an assistant runs `mapo notes reply n1abc` with an answer on its input
- **THEN** the reply is in the author's file and the next build shows it under the note

#### Scenario: An unknown note
- **WHEN** the id is in no file
- **THEN** nothing is written and the message says so

### Requirement: Maps open with their notes and replies
`mapo build` SHALL embed the notes and replies of every file in `notes/` of the feature, SHALL embed a deleted note only as its id, status and deletion time, and SHALL merge the embedded notes with the browser's by id in the page. The reader SHALL be able to mark a reply accepted or disputed, and the mark SHALL be saved with the reply in the reader's own file by `import`.

#### Scenario: A deleted note
- **WHEN** a note was deleted and the map is built
- **THEN** the page's data has its id and `deletedAt` and not its text

#### Scenario: Built without notes
- **WHEN** there is no `notes/` folder
- **THEN** the page builds as before and the list is empty

### Requirement: A note on code finds its lines again
The page SHALL find the block of text a code note was written on at the same lines, else elsewhere in the embedded source of the file, and SHALL show the note as moved with the new lines, or as "code changed since this was written" with the old lines, when the text is gone. Where the source is not embedded it SHALL say the note is not checked.

#### Scenario: Lines moved down
- **WHEN** ten lines are added above a noted block and the block is unchanged
- **THEN** the note shows the new lines and no warning

#### Scenario: Code changed
- **WHEN** the noted block was edited
- **THEN** the note says the code changed since and still shows the old lines

### Requirement: The same text without the page
`mapo brief [feature]` SHALL write to standard output the text the page copies, from the saved notes selected with `--notes` (default: the active ones) at `--level`, and with `--target <id>` and no notes SHALL write the context of that piece alone. The page and the command SHALL use the same function.

#### Scenario: Equal
- **WHEN** the same notes are chosen in the page and with `mapo brief`
- **THEN** the two texts are the same

#### Scenario: One component
- **WHEN** `mapo brief --target p-detail --level code` runs
- **THEN** the output is that component's description and its embedded source, and no notes

### Requirement: Mapo calls no model and starts no server
The notes feature SHALL NOT call a model, start a server, fetch anything or run a command taken from a note.

#### Scenario: Offline
- **WHEN** the page is opened from disk with no network
- **THEN** every part of the notes feature works, except that the clipboard falls back to a selected text if the browser withholds it

### Requirement: Notes files are validated
`mapo validate` SHALL check the notes files against the schema, report an unknown target and a reply of an unknown note as warnings, and a wrong shape as an error.

#### Scenario: A reply with no note
- **WHEN** a file has a reply whose `noteId` is in no file
- **THEN** `validate` warns, naming the reply
