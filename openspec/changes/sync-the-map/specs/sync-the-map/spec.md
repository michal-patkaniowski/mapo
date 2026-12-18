## MODIFIED Requirements

### Requirement: Sync from the page
When the page is served and the maps folder is in a git repository, the page SHALL offer **Sync**, which SHALL do what `mapo sync` does for this map and reader, only on the reader's click: commit the map's own `feature.json` and `derived.json` in a commit of their own, commit the reader's thread file, pull what others pushed and push. It SHALL show the lines it says or the reason it refused, SHALL show when the reader has something to share (a thread file or the map changed, or a commit not pushed), and SHALL refuse, naming the file, when any other file is changed.

#### Scenario: The map was edited
- **WHEN** the reader's Claude changed `feature.json` and the reader clicks Sync
- **THEN** a commit `map: <id>` with that file is pushed, and nothing has to be pushed by hand

#### Scenario: Only the map changed
- **WHEN** only `feature.json` is changed and the reader clicks Sync
- **THEN** it is committed and pushed

#### Scenario: Another file is changed
- **WHEN** a file that is not a thread file or the map's own is changed
- **THEN** Sync refuses, names it, and commits nothing
