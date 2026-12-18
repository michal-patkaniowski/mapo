## ADDED Requirements

### Requirement: A reader's private conversations are in a file git never holds
The process SHALL keep the reader's private messages in `threads/<name>.private.json`, SHALL make git ignore such files in this repository without changing a tracked file, SHALL NOT commit it in `mapo sync`, and the build SHALL NOT embed it in a page.

#### Scenario: Asking Claude
- **WHEN** the reader asks Claude about a note
- **THEN** the question and the answer are in `<name>.private.json` and `mapo sync` does not commit them

#### Scenario: A comment
- **WHEN** the reader leaves a comment on a thread that is not private
- **THEN** it is in `<name>.json`

#### Scenario: A comment on a private conversation
- **WHEN** the reader comments in a thread whose first message is private
- **THEN** the comment is private too

### Requirement: Sharing a thread is the reader's act
The page SHALL offer **Share** on a thread that has private messages, SHALL say what it does, and on confirmation SHALL move the thread's private messages into the shared file. No other call SHALL do it.

#### Scenario: Share
- **WHEN** the reader confirms Share on a private conversation
- **THEN** its messages, Claude's answers included, are in `<name>.json` and no longer in the private file

### Requirement: The reader can delete their own messages
The page SHALL let the reader delete a message of their own, or a thread's messages in their files, after one confirmation in the page; SHALL say, for shared messages, that git may hold a copy; and SHALL refuse while a run is going on that thread. A message of another reader SHALL NOT be touched.

#### Scenario: Delete a private conversation
- **WHEN** the reader deletes it
- **THEN** it is not in either of their files and not on the page

#### Scenario: A run is going
- **WHEN** the reader deletes the thread that a run is working on
- **THEN** the call is refused

### Requirement: Sync from the page
When the page is served and the maps folder is in a git repository, the page SHALL offer **Sync**, which SHALL do what `mapo sync` does for this map and reader, only on the reader's click, SHALL show the lines it says or the reason it refused, and SHALL show when the reader has something to share.

#### Scenario: Sync
- **WHEN** the reader has a shared comment that is not committed and clicks Sync
- **THEN** it is committed, pulled and pushed, and the page says so

#### Scenario: Not in git
- **WHEN** the maps folder is not in a git repository
- **THEN** there is no Sync button
