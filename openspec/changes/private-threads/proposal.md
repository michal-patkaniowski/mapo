# Change: Private threads, delete, and Sync from the page

> **Status:** refined (18 Dec 2026), built the same day. Builds on `threads`, `ask-claude` and `ask-claude-flow`.

## Why
1. **Every thread was shared.** All of `threads/` is meant for the team: `mapo sync` commits the whole of the reader's file, and a built page embeds it. A reader's conversation with their own Claude ("what should I start with?") went out with the comments, and there was no way to keep it back.
2. **Nothing could be deleted once saved.** The page deletes drafts only; a saved message is in the file, and the process had no call to remove one. The ✕ on a thread only hides it in the browser.
3. **Sharing needed a terminal.** `mapo sync` is a command; a reader who works in the page had to leave it.

## What changes
1. **Two files per reader.** `threads/<you>.json` is shared as before. **`threads/<you>.private.json`** is the reader's own: it is kept out of git (a line in the repository's `.git/info/exclude`, written by the process: local, so it creates no change for `mapo sync` to refuse), `mapo sync` never commits it, the build never embeds it, and a colleague never has it. The page reads both and draws them as one thread.
2. **Which file a message goes to** (decided by the page, kept by the process):
   - a message that **asks Claude** is private, and so is every answer Claude writes;
   - a **comment** is shared;
   - a message in a thread whose first message is private is private (so a comment on one's own private conversation cannot leave a reply without its first message in the team's files).
   A private message in a thread that a colleague started shows only to its writer.
3. **Share this thread.** An action on a thread that has private messages: moves the thread's private messages (Claude's answers included) into the shared file, after saying so. Nothing is shared by any other path, and nothing is made private again once shared and synced (git keeps it).
4. **Delete.** A message of the reader's own, or a whole thread of their own messages, can be deleted from the page after one inline confirmation (no browser dialog). It is removed from the reader's file or files. For a message that was shared the page says that a copy may be in git already and in colleagues' clones. A thread with a run going cannot be deleted.
5. **Sync from the page.** A **Sync** button, shown when served and the data folder is in a git repository, runs what `mapo sync` runs, for this map and this reader: commit the reader's shared thread file, pull, push. It says what was done, or why it refused (the same refusals: anything else changed in the maps repository). It marks when there is something to share. It runs only on the reader's click.
6. **Defaults are visible.** The mode dropdown says which is which: "Answer only (private)", "Answer and edit map (private)", "Comment (shared)".

## Not changed
`mapo sync` on the command line, the shared file's format, the rules for who may ask (only the reader's own waiting question), the locks of `mapo serve`. The process now also runs git on the reader's click; it still writes nothing but the reader's own thread files, the exclude line, and the built page.

## Risks
- A reader on an older Mapo pulling a file next to a `.private.json` sees a file that is not theirs to open: it is not in git, so they never do.
- A colleague's old shared file with `ask: true` still waits for **their** assistant; a pull never starts a run.
