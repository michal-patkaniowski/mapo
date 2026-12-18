## 1. One click
- [x] 1.1 `viewer/views/annotations.js`: after a save that asked (note box, reply, Ctrl+Enter), start the read-only run when served and available; when a run is going, say so and leave the thread waiting
- [x] 1.2 e2e: Add and ask Claude starts a run; a second while one runs is saved and says so
## 2. The stream
- [x] 2.1 Reproduce (18 Dec 2026): timestamps of the command's deltas, of the events, of the box; the real command (2.1.350, Windows) streams 58 deltas over 2 s with its steps; the process and the page, tried with a fake that sends words 700 ms apart, show them as they come. What was not shown was the 3-4 s of reading before the first word (an empty box): the step line fills it. The change-level confirm path also dropped words that came before its own answer; fixed
- [x] 2.2 `lib/adapters/claude.mjs`: send what the assistant does (tool name and path) as a `step` event from the same stream; `lib/services/ask.mjs` passes it on
- [x] 2.3 The page shows the last step and the growing text, and keeps both across redraws
## 3. No copy when not needed
- [x] 3.1 Hide Copy and its text when served and available; keep otherwise
## 4. Ids are links
- [x] 4.1 Assistant messages: backticked ids that `kindOf` knows become chips that select; tests for known, unknown and a person's message
- [x] 4.2 `agents/mapo-answer.md` and `mapo-change.md`: write each id alone in backticks, exactly as the map has it
## 5. Side panel width
- [x] 5.1 A handle on the flyout's inner edge, width kept with the layout, double click resets, limits 280 px / 70%
## 6. Close
- [x] 6.1 README and `docs/team.md`
- [ ] 6.2 The maps (`mapo`, `team`) refreshed: not done in this session
