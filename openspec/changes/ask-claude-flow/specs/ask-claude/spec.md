## MODIFIED Requirements

### Requirement: Ask Claude answers at once
The page SHALL offer **Ask Claude** (the read-only level), SHALL start the run on one click with no step to confirm, and SHALL show the model, the tools and the limits in the button's tooltip. When the page is served and Ask Claude is available, **Add and ask Claude** (the note box, a reply, and Ctrl+Enter) SHALL save the message and then start that run on its thread, so that asking is one action. When a run is already going, the message SHALL be saved as waiting and the page SHALL say so; no second run starts.

#### Scenario: Add and ask
- **WHEN** the reader writes a note and presses Add and ask Claude on a served page
- **THEN** the note is saved and the run starts without another click

#### Scenario: A run is going
- **WHEN** the reader presses Add and ask Claude while a run is going
- **THEN** the note is saved as waiting and the page says another run is going

#### Scenario: Not served
- **WHEN** the page is opened from disk
- **THEN** Add and ask Claude only adds the message, and the copy for an assistant works as before

## ADDED Requirements

### Requirement: The run is seen as it happens
While a run goes, the page SHALL show what the assistant is doing (the tool and the path or pattern, from the run's own stream) and SHALL show its answer word by word as it is written, and SHALL keep both across a redraw of the list.

#### Scenario: Reading, then writing
- **WHEN** a run reads a file and then answers
- **THEN** the page shows "Reading <path>" and then the answer growing

### Requirement: No copy where the page can ask
When the page is served and the assistant's command was found, the page SHALL NOT offer *Copy for Claude*. It SHALL offer it on a page opened from disk, a posted page, and a served page where no command was found.

#### Scenario: Served with the command
- **WHEN** the reader opens the Notes list on a served page with the command found
- **THEN** there is no Copy button and no text about pasting

### Requirement: Ids in an answer lead to the map
In a message written by an assistant, an id in backticks that names a component, requirement, question, risk, decision or flow of the open map SHALL be a control that selects it and shows it in the details panel; an unknown id SHALL stay code. A message written by a person SHALL NOT be linked.

#### Scenario: A component named in an answer
- **WHEN** an answer names `m-levels` and the reader clicks it
- **THEN** the component is selected and its details are shown

#### Scenario: An id the map does not have
- **WHEN** an answer has `x-nothing` in backticks
- **THEN** it is shown as code and is not clickable

### Requirement: The list beside the chart can be resized
The list a rail button opens SHALL have a handle on its inner edge that changes its width (at least 280 px, at most 70% of the chart), SHALL remember the width in the browser, and SHALL put it back on a double click.

#### Scenario: Wider notes
- **WHEN** the reader drags the handle
- **THEN** the list is as wide as the pointer, and is so after a reload

### Requirement: One box for every message, with the mode, the model and the effort in it
The page SHALL write a new note and a reply in the same box, shown in every thread that is not hidden, with a send button and a choice of mode: answer only, answer and edit the map, comment. The mode that edits the map SHALL start its run without a second confirmation. For the modes that run, the box SHALL offer the model and the effort, SHALL send them with the run, and SHALL remember the mode, the model and the effort in the browser. The process SHALL refuse a model that is not a plausible name and an effort that is not low, medium, high, xhigh or max, and SHALL otherwise use the configured ones.

#### Scenario: Edit the map in one action
- **WHEN** the mode is "answer and edit map" and the reader sends a note
- **THEN** the run that may edit the map starts at once

#### Scenario: A model that is a switch
- **WHEN** a call carries the model `--dangerously-skip-permissions`
- **THEN** it is refused and nothing starts
