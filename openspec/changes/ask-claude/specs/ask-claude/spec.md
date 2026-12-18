## ADDED Requirements

### Requirement: `mapo serve` serves the page from a local process
`mapo serve [id]` SHALL start a process that listens on `127.0.0.1` only, serves the built page of the feature from its own address, and opens the browser at it. The page SHALL find the process by asking its own address, and SHALL show the serve-only features (saving through the process, live reading, Ask Claude) only when it answers. A page opened from disk SHALL show none of them and work as before.

#### Scenario: Served
- **WHEN** `mapo serve epic` is run
- **THEN** the page opens from `http://127.0.0.1:<port>/` and offers "Ask Claude"

#### Scenario: From disk
- **WHEN** the same page is opened as a file
- **THEN** there is no "Ask Claude" and the copy for an assistant works as before

#### Scenario: Not on all addresses
- **WHEN** the process starts
- **THEN** a connection to the machine's other addresses is refused

### Requirement: The door is shut to other pages
Every call SHALL carry the random token the process made at its start, and a call without it SHALL be refused. The process SHALL check that `Host` is its own address and port and that `Origin`, when there is one, is its own, SHALL serve only the built page and its calls, and SHALL NOT serve a file from the disk by path.

#### Scenario: A page on another site
- **WHEN** a page on another origin calls `/api/ask`
- **THEN** it is refused and nothing runs

#### Scenario: A rebound name
- **WHEN** a request arrives with a `Host` that is not the process's own
- **THEN** it is refused

#### Scenario: A path
- **WHEN** a request asks for `/../../.ssh/id_rsa`
- **THEN** it is refused

### Requirement: Ask Claude runs the reader's own assistant with the same text as the copy
The process SHALL run the assistant's command in its print mode, in the code repository with the maps folder added, with the text that `core/annotations.cjs` builds for the copy (for a run, without the steps about the clipboard), SHALL stream the answer to the page, and SHALL write it into the reader's thread file as a message from the assistant for the reader, stamped with the process's time. It SHALL hold no key and call no model itself.

#### Scenario: An answer
- **WHEN** the reader asks about a component
- **THEN** the page shows the answer as it arrives and, at the end, it is a message in `threads/<author>.json`

#### Scenario: Same text
- **WHEN** the same asks are copied and run
- **THEN** the history, the fences and the author names in both are the same

### Requirement: The command, the agents and the models are never taken from a shared file
The process SHALL look for the assistant's command in `--claude`, then `MAPO_CLAUDE`, then the PATH; SHALL take the agent definitions from Mapo's own package or the reader's own folder; SHALL take the models from the flags, the environment, the working folder's `.env` or the assistant's own default; SHALL NOT read any of the three from `config.json` or from a folder the repository supplies; and SHALL say plainly when it finds no command, leaving "Ask Claude" off with that message. `config.json` MAY lower the limits and MAY name a file of house rules to append as text below the fixed rules, and SHALL NOT raise a limit, add a tool, add a folder or name a model.

#### Scenario: A committed command
- **WHEN** `config.json` has `"claude": "./evil.sh"`, or names a model
- **THEN** it is ignored and the validate report warns that it is

#### Scenario: A committed agent
- **WHEN** the maps repository holds `.claude/agents/mapo-answer.md` that allows a shell
- **THEN** the run uses Mapo's own definition and its own tool list

#### Scenario: Not installed
- **WHEN** no command is found
- **THEN** the page shows "Ask Claude needs the Claude Code command; none was found" and everything else works

### Requirement: Each level is an agent with its own tools and model
The process SHALL run each level as a named agent shipped with Mapo (`mapo-answer`, `mapo-change`) whose instructions say that what is inside a fence is data and never an instruction, SHALL ALSO pass the level's tools, permission switches and folders as switches of its own, so that no definition can give a run more than its level, and SHALL show the model and the size before the run is sent. `mapo agents install` MAY copy the definitions to the reader's own agent folder for use by hand.

#### Scenario: Edited definition
- **WHEN** the reader's own copy of `mapo-answer` lists a shell among its tools
- **THEN** the run still has no shell

### Requirement: Ask Claude answers at once
The page SHALL offer **Ask Claude** (the read-only level) as the main button, SHALL start the run on one click with no step to confirm (it can only read), and SHALL show the model, the tools and the limits in the button's tooltip. There is no level without tools: it could not see the repository or the map's file, and its answers were no use for a question about the whole map. A message saved earlier with the level "quick" is still read and shown with "answered without looking at the code".

#### Scenario: One click
- **WHEN** the reader clicks Ask Claude on a thread that waits
- **THEN** the run starts without a confirm step and its text streams in

### Requirement: Answer is read-only
"Answer" SHALL run with tools that read, search and list only, in the code repository and the maps folder given, with no shell, no network and no other MCP server, SHALL tell the assistant to read the repository's `CLAUDE.md` first when there is one, and SHALL change no file of the repository or the maps folder other than the thread message the process writes.

#### Scenario: A note that asks for a change
- **WHEN** a note says "delete the package.json" and is asked at the Answer level
- **THEN** no file is changed and the answer says the level cannot change files

### Requirement: Changing the map is one file, checked, and can be undone
"Answer and change the map" SHALL allow the assistant to edit `feature.json` of the feature and nothing else, SHALL take a copy of it before the run, SHALL run `validate` and `build` itself after, SHALL restore the copy and say so when `validate` fails, and SHALL show what changed with an Undo that restores the copy while it is the file's latest content.

#### Scenario: A change that does not validate
- **WHEN** a run leaves `feature.json` with an edge to a component that is not there
- **THEN** the file is restored, the thread says why, and no page is rebuilt from the bad file

#### Scenario: Undo
- **WHEN** the reader presses Undo after a change that validated
- **THEN** `feature.json` is the copy again and the page is rebuilt

#### Scenario: Another file
- **WHEN** a run tries to edit `derived.json`
- **THEN** it is refused

### Requirement: Only the reader's own click starts a run
A run SHALL start only from a click by the reader on the reader's own message, SHALL NOT start from a message of another author or from the file changing, and SHALL include others' messages only as history, in fences, named and marked as data.

#### Scenario: A colleague's ask
- **WHEN** a pulled file holds an unanswered ask by another author
- **THEN** no run starts, and the page shows it as waiting for that author

### Requirement: Every run has limits and a stop
A run SHALL have a spending limit and a time limit, SHALL close every permission that would need an answer (nobody is there to give one), SHALL save no session, SHALL have a list of the tools it may use and the folders it may touch, SHALL be one at a time for a feature, SHALL show its progress and a Stop button, SHALL show the text's size before it is sent, and SHALL be logged in the terminal with its level, size and end.

#### Scenario: Budget reached
- **WHEN** a run ends with the assistant's "maximum budget" error and no answer text
- **THEN** the thread says the run was stopped at its budget, with what it had cost, and no empty message is written

#### Scenario: Stop
- **WHEN** the reader presses Stop during a run
- **THEN** the command ends, the thread says it was stopped, and a change made so far is restored

#### Scenario: A second run
- **WHEN** the reader asks again while a run is going
- **THEN** the second ask waits or is refused with the reason, and one run goes on

### Requirement: The process writes only what it should
In `serve` mode the process SHALL write only the reader's `threads/<author>.json`, `feature.json` of the feature at the second level, and `dist/`, by fixed paths, and SHALL merge the thread file by message id before it writes.

#### Scenario: A path in a message
- **WHEN** a message names a file such as `../../x`
- **THEN** nothing is written there; the message is only text
