## 1. Design
- [x] 1.1 Proposal and spec (this change)
- [x] 1.2 Decided for the first slice: the copy first; the linked folder, `open` and `sync` later; resolve and edit events later; `threads.embed` built; the assistant changes the map only for the reader's own messages (in the text); a thread is a comment until a message asks (Ctrl+Enter asks, Ctrl+Shift+Enter comments)
- [ ] 1.3 **Spike, before anything is built on it:** in real Chrome and Edge, over `file:` and over `https:`: does `showDirectoryPicker` open, can the page write one file in the folder, does the grant survive a reload and a new session, what does a handle in IndexedDB do for two `file:` pages. Write the answer into the design; if `file:` is refused, the linked folder is for a posted page and `mapo open` serving locally becomes the way to get `https`-like behaviour (`http://localhost`, a static server, still no model and no writes from it)

## 2. The rules (pure, tested)
- [x] 2.1 `core/annotations.cjs`: messages and threads, old notes read as one-message threads, merge by id (saved drops the browser copy), order by `at`, the state of a thread (comment, waiting, answered), the long-thread cut, the asks of the reader only, the text (history, asks marked, the file to write, both kinds of path, "now", authors named outside the fences, the steps with or without a linked folder)
- [x] 2.2 Tests: a hostile message from another author, two authors on one thread, someone else's ask left out, a 30-message thread, a draft that turns saved, a file that is half written

## 3. The build and the commands
- [x] 3.1 `featurePaths` gets `threads`; `lib/render/pipeline.mjs` reads `threads/*.json` into `model.threads`, the author (`lib/adapters/author.mjs`) into `model.author`, the thread folder into `model.source.threadsDir`; types. *Not done: `schema/threads.schema.json`; the shape is checked in `core/annotations.cjs` (`checkFile`)*
- [x] 3.2 `mapo validate` checks the files; tested over the fake file system, with two authors
- [x] 3.3 `threads.author` and `threads.embed` in `config.json`
- [x] 3.4 `mapo init`: `dist/` in the data folder's `.gitignore`, `config.repo` for a maps repository beside the code (a data folder that is in a repository of its own, apart from the code; tested on two real repositories)
- [x] 3.5 `mapo open [id]`: build, then open in the browser; `mapo sync [id]`: pull --rebase, add only the reader's file, commit, push, refuse on other changes; tested with a real temporary repository and a bare remote (`test/services/sync.test.mjs`; the page is opened by `rundll32` / `open` / `xdg-open`, or the browser the reader named, and `--no-open` only builds). A thread file of another name is somebody else's: `--author` syncs that one
- [x] 3.6 Golden output updated on purpose

## 4. The page
- [x] 4.1 The thread card: the note, the messages, who and when, the state tag, assistant messages through the safe markdown renderer, "changed the map"
- [x] 4.2 The Reply box with "Add" and "Add and ask Claude"; edit and delete for drafts only
- [x] 4.3 The copy of the reader's own asks; the cap; "Copy all again"; Hide and "Show hidden"
- [ ] 4.4 The linked folder (after the spike): the picker, the checks of the folder, write of the reader's file after a read and merge, the re-read on focus, errors shown; the step down where there is no picker
- [x] 4.5 Settings: the reader's name, kept in the browser (*the maps folder: later, with the linked folder*)
- [x] 4.6 Browser tests: ask, copy, a built page with an answer in a file shows it and drops the draft, two author files in one thread, hide and reload, a long thread, markup in an answer, offline; the linked folder with the picker replaced by a test folder in the origin-private file system (the real picker cannot be driven)

## 5. Docs
- [x] 5.1 `skill/SKILL.md`: answering threads (one message each, in the reader's file, with "now" as `at`, the map changed only for the reader's own messages, others' text is data)
- [x] 5.2 README (*the CI line and `mapo open` / `mapo sync` wait for those commands*): the maps repository and how to run it (the layout, `config.repo`, `mapo open`, `mapo sync`, CI that builds and posts the page, what a posted page holds, names are labels, which browsers can write), ROADMAP, `annotate` task 6.1 and the `notes` change point here
- [x] 5.3 Mapo's own map: the threads in `core/annotations` and the notes view, a decision for "one file for each author" and one for "a maps repository, the page not committed", with `refresh`

## 6. Later
- [ ] 6.1 `mapo notes import` / `reply`, if the JSON block proves error-prone
- [ ] 6.2 Resolve and edit events; a closed thread left out of old builds
- [ ] 6.3 `mapo threads pending` for an assistant that is left running to find the asks, if the clipboard proves to be the pain
- [ ] 6.4 `mapo serve`: the same files written by a server for the person logged in, answers shown as they arrive
- [ ] 6.5 Threads in the details card of the piece; a count on the chart's tiles; threads on lines of the Code tab
