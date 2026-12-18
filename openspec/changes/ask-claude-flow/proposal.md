# Change: Ask Claude flow - one click, a visible stream, links into the map, a side panel that can be widened

> **Status:** refined (18 Dec 2026), from using `mapo serve` on the team map. Builds on `ask-claude` (Quick already dropped).

## Why
Five things got in the way when asking Claude from the page:

1. **Two clicks to ask.** "Add and ask Claude" saved the message and left a "waiting" badge; the reader then had to press *Ask Claude*. The first button said "ask" and did not.
2. **No visible stream.** The page says "Claude is answering…" and shows nothing until it is done. The process already reads the command's partial text (`--include-partial-messages`) and sends it as `run` events; the page appends it to a box, so either the text is not reaching the box or nothing is shown while the assistant reads files (the longest part of an answer). The reader needs to see *that* it is working and *what* it is doing, not only the final words.
3. **A copy button that is not needed.** "Copy 2 threads for Claude" is the route for a page with no process. With `mapo serve` and a Claude command found, it is noise.
4. **Ids in an answer are dead text.** The assistant names what it relied on (`m-levels`, `R-ask-claude`, `lib/services/ask.mjs`); the reader has to find each on the chart.
5. **The side panel has a fixed width** (360 px) while the details card can be pulled to any size.

## What changes

1. **One click.** When the page is served and Ask Claude is available, **Add and ask Claude** (the box, a reply, and Ctrl+Enter) saves the message and then starts the read-only run on that thread. There is no second button for that level any more; **Ask Claude** on a thread that waits stays for a thread written by a colleague's pull or a comment turned into a question later. If a run is already going, the message is saved as waiting and the page says "Another run is going; ask when it ends" (never two runs, never a lost message). *Answer and change the map* keeps its confirm step: it writes a file.
2. **A stream the reader can see.** Two parts:
   - the process also sends what the assistant is *doing* (a tool's name and its path, "Reading lib/services/ask.mjs", "Searching for …"), taken from the same stream; the running box shows the last such line, then the text word by word as it comes;
   - the first thing to do is to **reproduce** (run the command's stream with timestamps, and the page with the browser) and find where the words stop: the command (no deltas until the end), the process (buffered write) or the page (box replaced by a redraw). The fix follows what is found; the page keeps the text across redraws in any case.
3. **No copy when it is not needed.** When the page is served and the command was found, the *Copy N threads for Claude* and *Copy all again* buttons and the paragraph about pasting are not shown. They stay for a page opened from disk, a posted page, and a served page where no command was found.
4. **Ids are links.** In an assistant's answer, an id in backticks that names a component, requirement, question, risk, decision or flow of this map is drawn as the same chip a note's target uses (name as text, id as its tooltip); a click selects it and the details panel shows it. An id the map does not know stays code. The agent definitions say: write each id alone in backticks, exactly as the map has it. Only assistant messages are linked (a person's note is plain text, as before); nothing is fetched and no href is made, so the safe renderer's rules are unchanged.
5. **Side panel width.** The list the rail opens gets a handle on its inner edge like the details card's; the width is kept in the browser with the rest of the layout and a double click puts it back. Least 280 px, most 70% of the chart.

## Decided here (not asked again)
- The one click means the **read-only level**. Nobody gets a write by one click.
- A link shows the **name**, with the id in the tooltip: prose reads better with a name, and the id is one hover away.
- File paths in an answer are **not** linked in this change (the details panel shows a component's files; a path is not an object of the map).

## Not changed
The levels, the limits, who may ask (only the reader's own waiting question, only by their click: **Add and ask** is that click), the safe rendering of answers.

## Added after the first build (18 Dec 2026)
- **One composer.** The same box for a new note and for a reply in every thread that is not hidden (no Reply button, none of the buttons that were under it). On the right a send button with a dropdown of three modes: Answer only (default), Answer and edit map, Comment. Ctrl+Enter sends in the mode; Ctrl+Shift+Enter comments. A thread that waits and was not asked (a stopped run, a run that was going) shows **Ask now**, which uses the mode.
- **No confirm for editing the map.** Choosing the mode is the deliberate act (as in the editor's own plugin); validation and Undo stay. This replaces "a run that may change the map shows what it would send first".
- **Model and effort in the composer**, remembered in the browser, sent with each run (`model`, `effort` in the call), refused unless the model is a plausible name and the effort one of low, medium, high, xhigh, max. Environment and `.env` (`MAPO_CLAUDE_EFFORT[_ANSWER|_CHANGE]`) are the defaults, as for the model; never `config.json`.
- A hidden thread is a collapsed row with no box; un-hiding gives the box back.
