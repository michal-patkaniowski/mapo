## 1. One click
- [ ] 1.1 `viewer/views/annotations.js`: after a save that asked (note box, reply, Ctrl+Enter), start the read-only run when served and available; when a run is going, say so and leave the thread waiting
- [ ] 1.2 e2e: Add and ask Claude starts a run; a second while one runs is saved and says so
## 2. The stream
- [ ] 2.1 Reproduce: timestamps of the command's deltas, of the events, of the box; write down where the words stop
- [ ] 2.2 `lib/adapters/claude.mjs`: send what the assistant does (tool name and path) as a `step` event from the same stream; `lib/services/ask.mjs` passes it on
- [ ] 2.3 The page shows the last step and the growing text, and keeps both across redraws
## 3. No copy when not needed
- [ ] 3.1 Hide Copy and its text when served and available; keep otherwise
## 4. Ids are links
- [ ] 4.1 Assistant messages: backticked ids that `kindOf` knows become chips that select; tests for known, unknown and a person's message
- [ ] 4.2 `agents/mapo-answer.md` and `mapo-change.md`: write each id alone in backticks, exactly as the map has it
## 5. Side panel width
- [ ] 5.1 A handle on the flyout's inner edge, width kept with the layout, double click resets, limits 280 px / 70%
## 6. Close
- [ ] 6.1 README and `docs/team.md`, the maps (`mapo`, `team`) refreshed
