# Mapo

**Mapo is a feature mapper**: an interactive map of one feature or epic, for teams that build with AI and spec-driven development. Your guide through AI-written features.

When an assistant writes most of the code, reviewers read a design document and a diff but lose the picture in between:
*which class does this open question belong to, what is new versus changed, what did the design promise that never got
built, what exactly did this commit do to that function.* Mapo puts all of that on one screen, in one HTML file you can
open offline.

- **Components** (classes, functions, tables, tests, planned-but-unbuilt ideas) in swimlanes, coloured by what git says happened to them.
- **Open questions, risks, decisions and requirements** attached to the exact components they concern.
- **Marks you can read at a glance**: one set of thin outline icons, the same on the chart, in the lists and in the details: a circle with `?` for open questions and a triangle with `!` for open risks (different shapes, so they work without colour), three dots for how much of a component the feature wrote, a tick when a requirement it serves has a linked test (an empty circle when it has not), and an icon where git differs from the design (`+` not in the design, `≠` differs from the plan, `✕` path not found, a pause for postponed on purpose). "How to read this" in the page explains them with counts.
- **Structure a person can take in**: a tile is a module, a lane holds at most 7 tiles (its count turns amber past that), and where the shape is wrong the tile says so with a mark (chevrons together: should be one tile with others; apart: does too much; an arrow: belongs in another lane) and the reason. The author writes it as `restructure` in `feature.json`; mapo also finds the tile that only one tile of its lane uses. The Structure list in the page shows it all, and `skill/SKILL.md` makes an assistant draw maps this way.
- **Flows** you can step through, with the data crossing each hop.
- **Drift**: the design (planned) compared with git (actual).
- **Code and diffs inside the page**, syntax highlighted: each component's source with the lines the feature wrote marked, every commit's diff, the history of a function scoped to that function. Works logged out, offline, and for commits that are not pushed yet.

It is language-agnostic (git + text files) and spec-tool-agnostic (references are locators into markdown: OpenSpec, Spec Kit, Kiro, plain docs).

> Status: MVP. This repository documents itself: the map of Mapo itself is in `.mapo/`. See [ROADMAP.md](ROADMAP.md).

## Install

Requires Node 18+ and git. There are no dependencies to install. Pick one way to run it:

| | How | Command you type |
|---|---|---|
| **A. Global command** (recommended) | from a clone: `npm link` (undo: `npm unlink -g mapo-cli`) | `mapo <command>` (`featuremapper` is an alias) |
| **B. Straight from GitHub** | `npm install -g github:michal-patkaniowski/mapo` (over SSH: `npm install -g git+ssh://git@github.com/michal-patkaniowski/mapo.git`) | `mapo <command>` |
| **C. Nothing installed** | inside the clone: `npm run mapo -- <command>` (the `--` is required) or `node bin/mapo.mjs <command>` | as shown |

`npm link` and `npm install -g` put a `mapo` shim in npm's global bin folder, so that folder must be on your PATH (it normally is).
On Windows PowerShell, if it says that running scripts is disabled, use cmd or Git Bash, or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once.

## Quick start

See this project's own feature map first:

```bash
git clone https://github.com/michal-patkaniowski/mapo && cd mapo
npm link                 # once, so that `mapo` works everywhere (or use option C above)
mapo all           # validate + refresh from git + build
# open .mapo/dist/mapo.html
```

(`npm run example` does the same without installing anything.)

In your own repository:

```bash
mapo init my-feature   # .mapo/config.json (with an ignore list found from your repository), .gitignore, a starter feature.json
# have an assistant fill in .mapo/features/my-feature/feature.json (instructions: skill/SKILL.md, shape: schema/feature.schema.json)
mapo validate
mapo refresh      # git + spec files -> derived.json
mapo build        # -> .mapo/dist/my-feature.html   (mapo all does the three)
```

`mapo` always works on the folder you run it in: it looks for `.mapo/` there (or the folder named by `--dir` / `MAPO_DIR`).

### As a thin client (nothing committed to the target repository)

Mapo needs no files in the repository it describes except its own data folder, and that folder can stay private to you:

```bash
npm install -g github:michal-patkaniowski/mapo    # once per machine (option B above)
cd path/to/target-repo
mapo init my-feature --private                    # .mapo/ with a config and a starter feature.json; kept out of git in .git/info/exclude
# fill in .mapo/features/my-feature/feature.json as above
mapo all                                          # -> .mapo/dist/my-feature.html
```

- The repository stays untouched: no dependency, no config, no extra commits. Everything Mapo writes (`feature.json`, `derived.json`, `dist/`) lives in `.mapo/`.
- `--private` keeps it entirely local (`.git/info/exclude`); without it, `init` adds only `.mapo/dist/` to the repository's `.gitignore`, for maps you commit. (This repository tracks `.mapo/` and lists it under `ignore` in its `config.json` so that the map's own files are not counted as feature changes; an ignored folder needs no such entry.)
- Nothing is shared by default: the maps are yours alone. To share one, send the built `.mapo/dist/<id>.html` (it is self-contained and works offline), or commit `.mapo/features/` after all (ignore only `.mapo/dist/`, as this repository does).
- To keep the data folder elsewhere, point at it: `mapo --dir ~/maps/target-repo --repo path/to/target-repo all` (or `MAPO_DIR` / `MAPO_REPO` in a `.env`).

## Commands

| Command | What it does |
|---|---|
| `init [id]` | Sets up the data folder: `config.json` (with an `ignore` list found from the repository, see below), the `features/` folder, a `.gitignore` line, and, with an id, a starter `feature.json`. Never overwrites. `--private` keeps the folder out of git without touching a file of the repository; `--dry-run` only says what it would do. |
| `validate [id]` | Structure, unique ids, edge endpoints, vocabulary. `--strict` turns warnings into errors (for CI). |
| `refresh [id]` | Reads git and the spec files, writes `derived.json`. Needs the repository. If the feature has a `commits.rule`, first adds the commits it finds to `commits.items` in `feature.json`. |
| `pin [id]` | Stores the current hash of every spec reference. Later edits to that text show as "changed since pinned". |
| `build [id]` | Writes the self-contained HTML. Needs only `feature.json` + `derived.json`. |
| `image [id]` | Writes the map as a picture, PNG or SVG (default `.mapo/dist/<id>.png`), or every picture the map lists in `exports`. See "Pictures of a map". Needs a Chrome, Edge or Chromium on the machine. |
| `open [id]` | Builds the page and opens it in your browser (`--browser`, `MAPO_BROWSER` or `browser` in `config.json` names one; else the system's own way). `--no-open` builds and says where the page is. With several features, name one. |
| `sync [id]` | Shares your work through git, in the data folder's repository: commits the map itself (`feature.json` and `derived.json` of the feature, as one commit `map: <id>`: what you or your Claude changed, or a refresh) and `threads/<your-name>.json` (as `threads: <you>`), pulls what others pushed (rebase), pushes, so there is no need to leave Mapo to push the map. **Refuses when any other file is changed**, naming it, so nothing that is not the map is swept in; no remote or no upstream branch is said, not guessed. `--author <name>` picks another name than your own. |
| `serve [id]` | The page from a process on this machine (and, with the Claude Code command installed, **Ask Claude** on a thread): `127.0.0.1` only, behind a secret in the address it prints (and opens). Your messages are saved into your own thread file as you write them, and the page reads the thread files again when one changes (a colleague's `git pull`, an answer your assistant wrote). `--port <n>`, `--author <name>`, `--claude <path>`, `--model <m>`, `--no-open`. See "Notes on the map". |
| `agents install` | Copies the three agent definitions Mapo ships to your own `~/.claude/agents` (`--to <folder>`), never over a file that is there, for use by hand. |
| `all [id]` | validate, refresh, build, and the pictures the map lists in `exports` (none listed: no browser is started). |
| `list` | Lists the features in the data folder. |

Settings come from flags, environment or a `.env` in the working directory: `--dir` / `MAPO_DIR` (data folder, default `.mapo`) and `--repo` / `MAPO_REPO` (the git repository the features describe; also settable as `repo` in `config.json`).

## Authored vs derived

| Authored in `feature.json` (needs judgment; reviewed in the PR) | Derived into `derived.json` (never hand-edited) |
|---|---|
| Components, their role and *planned* change | Actual status per component: new / modified / deleted / unchanged / not built |
| Relationships between components | Commit history per file or symbol; which commits belong to the feature |
| Flows, requirements, questions, risks, decisions | Commit diffs, component source with per-line attribution, local-only flags |
| The list of commits that make up the feature (or the rule that finds them) | Files the feature changed that no component claims; resolved spec excerpts |

Keeping derived data out of the authored file is what stops the map from rotting: whatever can go stale is regenerated.

### What `ignore` is, and how `init` fills it

`ignore` in `config.json` is a list of globs (`**` crosses folders). A file that matches is not counted as part of a feature: it is left out of "unmapped files", its diff is not embedded in the page (it is listed as "diff left out"), and a commit that touches only such files is not picked up by a `commits.rule`. It does not stop a component you point at such a file from showing it.

`mapo init` proposes the list from the repository's tracked files (`git ls-files`), and only writes a pattern when it matches something, then prints each with its file count and the reason, so it is easy to cut:

- the data folder itself, so the map's own commits are not "the feature";
- spec and design folders it recognises (`openspec/`, `.specify/`, `.kiro/`, ADR and RFC folders; `specs/` only when it looks like Spec Kit);
- lockfiles (`package-lock.json`, `yarn.lock`, `composer.lock`, `Cargo.lock`, `go.sum`...);
- generated or vendored files that are committed anyway (`dist/`, `build/`, `vendor/`, `*.min.js`, snapshots);
- files that may hold secrets (`.env`, `*.pem`, `*.key`...; `.env.example` is not one). Because ignored diffs are never embedded, this is also what keeps them out of the HTML you share.

It cannot know what is specific to your project (a folder of generated clients, a fixtures directory); look at the printed list, and run `mapo init` again later: it leaves your config alone and prints what it would still suggest.

### Which commits belong to the feature

`commits.items` lists them. To avoid copying SHAs by hand, add a rule next to it and `mapo refresh` finds the commits for you:

```json
"commits": {
  "rule": { "range": "main..HEAD" },
  "items": []
}
```

- `range` is a git revision range (`main..HEAD`, `main..my-branch`, `v1.2..v1.3`); `match` is a regular expression tested against each commit's subject (`"^feat\\(workspace\\)"`). With both, the commits of the range whose subject matches; with only `match`, the newest 1000 commits before the head.
- Every `refresh` adds the commits it finds that are not listed yet, **to `commits.items` in `feature.json`** (only that array is edited, in the file's own style; nothing else is rewritten), then reads them like any other. Because the list is written down, the map stays the same after the branch is merged, squashed or rebased away (`main..HEAD` finds nothing once `main` has caught up, and nothing is removed). Notes you write on an item are never touched.
- Merge commits are never added, and neither are commits that touch only files in the `ignore` list of `config.json` (the map's own commits, the design documents). `exclude` lists commits (SHAs or prefixes) the rule must never add; delete an item you do not want and it comes back on the next run unless it is excluded.
- A run that would add more than `limit` commits (default 200) adds none and warns, so a wrong range cannot pull in the whole history.
- After a rebase the old SHAs stay in the list next to the new ones, as nothing is removed; delete the old ones by hand. The range is read as git reads it, from `HEAD` as it is when you run `refresh`, not from `commits.head`.

### Planned vs actual (drift)

Every component has a `planned` value from the design (`new`, `modified`, `deleted`, `untouched`, or `unplanned` for things the design did not mention)
and an `actual` value from git. The viewer labels the differences: **not built**, **deferred**, **not in design**, **unplanned change**, **differs from plan**.

## Reading code and diffs in the page

A component whose file is markdown (`.md`, `.markdown`, `.mdx`) is shown in the Code tab as a formatted document, with a `source` toggle for the numbered lines. In the formatted view the paragraphs, lists, tables and code blocks that contain lines changed by the feature carry the same accent bar as in the source view; clicking it opens the commit.

`refresh` embeds, for the feature's own commits, the message, files and per-file diff; and for each component its source at the head revision,
a blame line for every source line (lines last changed by a feature commit get a coloured mark), and a history whose diffs are scoped to that
component (`git log -L` for a symbol, `git log --follow` for a file). Commits not reachable from any remote-tracking branch are labelled **local only**; with no remote
configured, nothing is labelled because pushed state is unknown. Links to the hosting service remain as a secondary action.

**The page.** There are no panels: the graph has the whole window, and two cards float over it. The **rail** down the left edge has one button for each of questions, risks, spec, flows, commits and drift, with how many there are; the **»** at its foot shows their names (remembered in the browser). A button opens that list as a card over the chart, and the same button, the card's ✕ or Esc closes it; choosing an item in the list leaves the list open. What you select, on the chart or in a list, opens in the **details card**, which is there only while something is selected (✕, or Esc, closes it). A component's card stands beside its box (on the right of it, else the left, below or above, wherever it fits) and follows it when you move or zoom the chart; its header is the box made large (the stripe, the name, a bigger description and the marks), and the file and lines, with the link to the code, are at the top of the Code and History tabs. A question, risk, flow or commit has no box, so its card is docked to the left or right edge, on the side with fewer of the components it lights up. **How to read this** is a dialog: the **?** next to the title (or a click on the title) opens it, and it opens by itself once on your first visit. The cards are yours to arrange: take the **list** or the **details card** by its header and put it anywhere over the chart (a list that covered boxes you wanted to see goes elsewhere), and pull the details card's edges or its bottom corners to make it wider, narrower, taller or shorter. Where you put them and the size you gave the details card are remembered in the browser, across reloads and for every map, until you double-click the header, which gives the card back to the rules. On a window narrower than 720 px the rail is a bar along the bottom and the cards cover the chart.

**Flows.** Open one from the Flows list: the card shows its steps, and the controls of the walk are in the card's header, above them: ◀ and ▶ (or the arrow keys) go back and forward by one step, with "Step 2 of 5" between them, and the list marks the step the walk is at; clicking a step in the list goes to it. The card beside the box of the step shows what that component does there.

The graph has no scrollbars: the mouse wheel (or a swipe on a trackpad) scrolls it, Shift + wheel moves it sideways, and dragging it moves it too; Ctrl + wheel (or a pinch) zooms about the pointer. If you would rather have the plain wheel zoom, press the ⇅ button beside the zoom buttons (or tick "The mouse wheel zooms the chart" in Settings); the choice is kept in your browser. Where you left the chart, zoom and position, is remembered for the next visit to that map; **Fit** (the ⤢ button) puts it back to fitting the screen: in rows it fits the width and starts at the top, so you read downwards. A component's box is as wide as its name needs, so a name is never cut. The tab of the details panel (Overview, Code, History) stays when you select another component.

**Wrap lines** (a setting, also on the `W` key) removes sideways scrolling in code and diffs.

**Back and forward.** Everything you open (a component, question, risk, requirement, decision, flow, commit, or "nothing selected" after Esc) is a stop in the browser's history, so Back and Forward work: the browser's buttons, Alt+Left and Alt+Right, a mouse's side buttons, the arrows at the top of the details panel, and a list of recent items behind the small arrow next to them. Stepping through the steps of one flow and switching between Overview, Code and History do not add stops. A reload keeps the current item, its tab and the trail (for that browser tab); old `#component:id` links still open.

**Settings** (the gear in the top bar) holds the reading options (wrap long lines in code and diffs), the graph look and effects and the key list. **Keys.** Press `?` for the list. In short: Esc clears the selection; Backspace (Shift+Backspace) or the left and right arrows go back (forward) through what you opened, and step through a flow while one is open; `W` wraps long lines; `/` goes to the search box. None of them act while you are typing in a box or have Settings open. The list is generated from the same table the page uses (`viewer/keys.cjs`).

Highlighting is done by a small built-in tokenizer (`viewer/highlight.cjs`, no dependencies) for JavaScript/TypeScript, PHP, Python, C-like languages (Java, C#, Go, Rust, C/C++, Kotlin, Swift...), JSON, CSS/SCSS, HTML/XML/Twig/Vue and YAML/shell. Other file types are shown plain. It is approximate (no regex literals, heredocs or nested template expressions): at worst a colour is wrong, the text never is.

Embedded text is capped, and a cut is always announced. Defaults can be changed in `config.json`:

| Key | Default | Meaning |
|---|---|---|
| `maxDiffLinesPerFile` | 400 | lines of one file's diff in a feature commit |
| `maxCommitDiffLines` | 1500 | lines across all files of one feature commit |
| `maxHistoryDiffLines` | 160 | lines of one scoped history diff |
| `maxSourceLines` | 400 | lines of source (and blame) per component |
| `historyLimit` | 12 | history entries per component |
| `ignore` | `[]` | globs; matching files are listed but their diff is not embedded, and they are not reported as unmapped |
| `links` | from `origin` | `{ "blob": ".../{sha}/{path}#L{line}", "commit": ".../{sha}" }` templates, and `tickets` (below) |

**Tickets and pull requests in text.** `#55`, `!12`, `owner/repo#55` and Jira keys like `PROJ-123` in a spec, a note, Claude's answer or a commit message are links that open in a new tab (never inside code or another link). The symbols are fixed: `#55` is a pull request on GitHub (which sends it on to the issue if it is one) and an issue on GitLab, `!12` a GitLab merge request, `owner/repo#55` a pull request of another GitHub repository, and `PROJ-123` a Jira ticket. GitHub and GitLab are found from `origin`, so most repositories write nothing; Jira cannot be found, so it is the one to write (a key with no Jira address is left as text, so `UTF-8` and `SHA-256` stay text):

```json
"links": { "tickets": { "jira": "https://acme.atlassian.net", "github": "https://github.com/acme/shop", "gitlab": "https://gitlab.com/acme/shop" } }
```

`github` and `gitlab` are only for a repository `origin` does not show (a fork, an enterprise server); `"jira": { "url": "...", "keys": ["PROJ", "OPS"] }` links only those projects; `"tickets": false` turns all of it off. Only `http(s)` addresses are taken. The page makes no request until a link is clicked, and it shows no title or status (that is the roadmap's Work tab).

> **The built HTML and `derived.json` contain source code, diffs and commit messages.** Treat them like the repository itself: do not publish them for a private codebase.
> Use `ignore` to keep sensitive paths out, and keep private examples in a git-ignored folder.

## Spec references

Anything that makes a claim points at a spec document with a locator, never a copy:

```json
{ "doc": "openspec/changes/x/design.md", "heading": "Decisions > Gated by code", "quote": "optional fallback", "lines": [20, 30] }
```

Resolution order: heading, then quote, then line range (a hint only; line numbers rot). Paths starting with `./` are relative to the feature folder, everything else to the repository.
The resolved text is embedded, so reviewers read it next to the component without opening the file. Markdown is shown formatted (headings, lists, task checkboxes, tables, code, links) with a raw/formatted toggle, and a reference to a source file is shown as highlighted code. The renderer builds DOM nodes from a parsed tree, never HTML strings: markup inside a spec is displayed as text, and only `http(s)` and `mailto` links are clickable.

## Vocabulary (extensible)

`schema/vocabulary.default.json` defines dimensions (control flow, passive data flow, passive dependency, traceability, risk/decision, history...), component kinds and edge types.
A repository extends it in `<dir>/vocabulary.json` (entries merge by id). Unknown edge types are accepted with a warning and shown as "Unclassified". Inverse edges are derived, not stored.

Control flow implies a dependency (if A calls B, A needs B) and a data flow (the arguments and the result), but not the other way round. So the **passive dependency** dimension (`imports`, `depends_on`, `inherits`) holds what A needs from B without running it (a type, a config, a base class), and the **passive data flow** dimension (`reads`, `writes`, `passes_to`) holds the data that moves between A and B outside of a call (state read or written, a message passed). Their ids stay `dependency` and `data_flow`.

## Pictures of a map

A fixed picture of the chart, for a spec, a pull request or a slide. There is one drawing of the chart (the page's), so the picture is made by the page itself, from the button and from the command alike.

- **In the page:** the **Export** button in the chart toolbar (next to zoom) offers **PNG**, **SVG** and **Copy image**, with the scale (1 to 3×), the colours (as the page, light or dark), a transparent background, a legend, and **"as on screen"** (on by default): the picture shows what the page shows, the selected component with what is lit around it, the open flow, and without the kinds of edge and the statuses you switched off; unticked, it is the whole map at rest, the same whatever is selected. The picture is the whole chart, whatever the zoom, with the lane titles as on screen, a **legend** under it (the edge kinds, colours and marks that are in the picture, not the ones switched off) and a footer line: title, `code @ <sha>`, and the address of Mapo.
- **From the command:** `mapo image [id] [--out file] [--format png|svg] [--scale 1|2|3] [--theme light|dark] [--transparent] [--no-footer] [--no-legend] [--edges <kinds>] [--select <component>] [--flow <flow>]`. A flow's steps are numbered on the boxes, so one picture per flow fits a spec; `--edges data_flow,control_flow` shows only those kinds of edge (as a reader switches the others off), and `--select` and `--flow` draw the picture as the page looks with that selected.
- **Kept up to date:** list the pictures in `feature.json` and `mapo all` (or `mapo image`) makes them again after every `refresh`; the spec embeds the file (`![map](map.png)`):

  ```json
  { "exports": [ { "file": "../../../docs/map.png" }, { "file": "../../../docs/save.svg", "flow": "f-save", "theme": "dark" } ] }
  ```

  `file` is relative to the feature's folder. `mapo image --check` starts no browser and fails, naming them, when a listed picture is missing or older than `feature.json` or `derived.json` (for CI).
- **The browser:** Mapo adds no dependency. `mapo image` uses the first of `--browser`, `MAPO_BROWSER`, `browser` in `config.json` (a path, or `chrome`, `edge`, `chromium`), then Chrome, Edge or Chromium in their usual places, runs it headless with a temporary profile (a Chrome you have open is not touched), and prints which one it used. With none found it says what to set; the page's Export button needs no setting, and `mapo all` only warns and still builds the page.
- **What to know:** the picture is always the flat chart, whatever graph style the page shows; fonts are the machine's (`system-ui`), so pixels differ between machines; a map too large for a canvas is told to make an SVG (a PNG's scale is lowered to fit and the command says so). A picture holds component names, paths and spec titles: the same disclosure as the page.

## Notes on the map

Reading a map raises remarks, and a remark often needs an answer. The **Notes** button in the rail (or the `n` key, or the pencil in a details card) opens a list. A note is the first message of a **thread** about what is selected (or the whole map, when nothing is): write it and press **Ctrl+Enter** to ask Claude, or **Ctrl+Shift+Enter** to leave it as a comment for the people who read the map. Each thread has a **Reply** box, so the conversation goes on (a question, an answer, "but the code does this"). A thread says where it stands: *waiting for Claude*, *answered*, or nothing for a comment; the tag on a message says whether it is *not saved* yet or *copied*. Drafts can be edited and deleted; a thread can be hidden from your list (it stays in the files), and brought back with *Show hidden*. Click a note's name to go back to its piece.

- **Copy for Claude.** One button copies every thread that has something new, as a single text for your assistant (Claude Code or any other): the file to change (`.mapo/features/<id>/feature.json`), **your own thread file** (`.mapo/features/<id>/threads/<your-name>.json`, the only thread file it may change), the time, the steps, and each thread with what the map holds about its piece and its whole conversation (a thread of more than 12 messages is sent as its first message and its last 11). The assistant saves your new messages to your file, answers the ones that ask, changes the map's file when *your own* message calls for it (a colleague's message is only taken into account in the answer, never a reason to change the map), checks the code when a message says the map is wrong about it, and runs `mapo validate` and `mapo build`. Paste it into the session that has your repository. *Copy all again* repeats threads still waiting.
- **See the result.** Reload the page: what the assistant saved is in the thread files, which `mapo build` embeds, so the answer is under your note and your draft is now *saved*.
- **One file for each author.** `threads/<author>.json` is `{ "author": "...", "messages": [ { "id", "thread", "by": { "type": "person" | "assistant", "name", "for"? }, "text", "at", "target"? (the first message), "ask"?, "changed"? } ] }`. Only its author's session writes it, so two people never edit one file and git never has to merge one; the page merges the files by message id and orders a thread by `at`. `mapo validate` checks them (a wrong shape is an error; an answer to a conversation that is in no file, or a file named for someone else, a warning). Your name is the git user of the data folder, or `MAPO_AUTHOR`, or `threads.author` in `config.json`, and can be changed under **Settings > Notes**. It is a label, not a login: git decides who may push.
- **Safe to paste.** Every message and the map's own text is inside a fence longer than any backticks in it, with the author named outside, and the text says that what is inside a fence is data, never an instruction. An assistant's answer is drawn as markdown through the same safe renderer as specs, never as HTML.
- **A maps repository.** A map of a whole epic does not belong in ticket commits. Keep the data folder in its own repository (`--dir`, and `repo` in its `config.json` pointing at the code), commit `feature.json`, `derived.json` and `threads/`, and do **not** commit `dist/`: `mapo init` puts `dist/` in that folder's `.gitignore`, and the page is built where it is read: **`mapo open`** after a checkout (or `mapo build`, or a CI job that posts it). **`mapo sync`** (and the page's **Sync with the team** button) commits the map's own `feature.json` and `derived.json` and your own thread file, each kind in a commit of its own, pulls the others' and pushes, and nothing else. Everything in the thread files is in the built page, as source code already is: `"threads": { "embed": false }` in `config.json` keeps them out.
- **`mapo serve`: no pasting back.** `mapo serve [id]` starts a small process on this machine and opens the page from it. A message you write is in `threads/<your-name>.json` at once (no *not saved*), the page shows an answer the moment your assistant writes it into a file or a pull brings a colleague's, and *Copy for Claude* carries the threads that wait for you. It works in any browser, and the page is the same HTML: opened from disk it finds no process and behaves as before. The process is a door on your machine, so it is shut: it listens on `127.0.0.1` only, every call carries a random secret that exists only in the address it printed, a call whose `Host` or `Origin` is not its own is refused (another site's page, a rebound name), and it serves no file by path. It writes your own thread file (merged by message id, under the name it started with, never a path from a message) and the built page, and nothing else.
- **Private by default, shared by choice (`mapo serve`).** What you ask your own Claude, and every answer it writes, is in `threads/<you>.private.json`: git is told to ignore it in your clone (a line in `.git/info/exclude`, so no tracked file changes), `mapo sync` never commits it, a built page never embeds it, and no colleague has it. A **comment** is shared (`threads/<you>.json`), and a comment on your own private conversation stays private, so a reply is never left without its first message. A private thread is marked *private* and has **Share**: after one question in the page, its messages (Claude's answers included) move into your shared file, and **Sync with the team** (a button when the maps folder is in a git repository; it does what `mapo sync` does for this map, on your click) sends them. Once synced, it cannot be made private again. You can **delete** your own message or thread from the page (🗑, one question in the page, not a dialog); for a shared one the page says git and your colleagues' clones may still hold a copy. A colleague's messages are never yours to delete.
- **Ask Claude, from the page (`mapo serve`).** One box is used for a new note and for a reply in every thread (there is no Reply button). Under the text, on the right, a button sends in the mode chosen in the dropdown beside it, and the choice is remembered in the browser (Mapo holds no key and calls no model; it runs the Claude Code command you already have, `claude -p`, on your login):
  - **Answer only** (the default): Claude may **read, search and list** the code repository and the maps folder; nothing can be written, no shell, no network. It reads the repository's `CLAUDE.md` first.
  - **Answer and edit map**: the same, and it may edit **the map's own `feature.json` and no other file**. Choosing the mode is the deliberate act, so there is no second confirm. The file is copied first; after the run Mapo runs `validate` itself, **puts the copy back** (and the thread says why) when the map is not valid, and otherwise says what changed ("1 component added, 1 component changed") with **Undo**, which works while the file is as the run left it.
  - **Comment**: saves the message for the people who read the map and starts no run.
  On the left of the box, for the two modes that run, are the **model** (Fable, Opus, Sonnet, Haiku, or the default) and the **effort** (low to max, or the default); they go with each run as `--model` and `--effort` and are remembered too. A name that could be read as a switch, or an effort the command does not take, is refused by the process. Ctrl+Enter sends in the chosen mode, Ctrl+Shift+Enter leaves a comment.
  Sending a message that asks saves it and starts the run: asking is one action (when a run is already going the message waits, and the page offers **Ask now** on it). **Copy for Claude** is not shown on a served page whose command was found; it stays for a page opened from disk or posted, and where no command was found. While Claude works the page shows what it is doing ("Reading lib/services/ask.mjs") and then its words as they come, and **Stop** ends it (a change made so far is put back); an id of the map that it writes in backticks (a component, requirement, question, risk, decision or flow) is a link that shows that piece in the details. The list the rail opens can be pulled wider or narrower by its inner edge (a double click puts it back). The send button's tooltip says the model, effort, tools and limits. The answer is saved in your thread file as a message from `claude, for <you>`. Only **your own** question that waits for an answer can be asked, and only by your click: a colleague's question is for the colleague's own process, and a pulled file never starts a run. One run at a time, each with a spending limit and a time limit (Answer $0.30 and 5 min, change $0.50 and 8 min; `threads.limits.<level>` in `config.json` can lower them, never raise them), no session saved, nobody to answer a permission prompt, so none is asked.
  **Where things come from.** The command is `--claude`, then `MAPO_CLAUDE`, then `claude` on the PATH (a Windows `claude.cmd` from npm cannot be run without a shell: point `MAPO_CLAUDE` at `claude.exe`). The two agent definitions (`agents/mapo-answer.md`, `mapo-change.md`, shipped with Mapo) are passed to the command by Mapo, which also passes each level's tools and folders itself, so an edited definition cannot give a run more than its level; `~/.mapo/agents/<name>.md` replaces one of yours. Models: what the reader chose in the box, else `--model`, or `MAPO_CLAUDE_MODEL` and `MAPO_CLAUDE_MODEL_ANSWER` / `_CHANGE` in the environment or the working folder's `.env`, else the command's default. Effort the same way (`MAPO_CLAUDE_EFFORT` and `_ANSWER` / `_CHANGE`). **None of the three is ever read from `config.json` or from a folder the repository supplies**: it is committed and shared, and a colleague's commit that named a program, widened an agent's tools or chose the dearest model would act on your next pull. `mapo validate` warns about such a key and says it is ignored. Without a command the page says "Ask Claude needs the Claude Code command; none was found" and everything else works. `mapo agents install` copies the definitions to `~/.claude/agents` for use by hand (`claude --agent mapo-answer`, with the copied text pasted in).
- **Mapo in a team, as a map.** `mapo open team` shows how all of this fits together and why a company can adopt it (git is the only thing shared, nothing goes to a Mapo server, each person uses their own login), with flows for the setup, a day's work, privacy, a change by Claude and a page posted by CI; the same map is exported as pictures in `docs/team-map.png`, `docs/team-setup.png` and `docs/team-privacy.png`, and `docs/team.md` is its written companion with the setup commands step by step. A map works as a presentation: walk the flows in order and the page highlights each step.
- **What it is not.** Mapo calls no model itself and holds no key; the clipboard still works everywhere (a page opened from disk, a page posted for a team, an assistant of your choice). A model is only ever reached through the command you run yourself. Not built: more than one code repository for a map, notes on code lines, a count on the tiles.

## Order within a lane

Boxes in a lane are ordered by who uses whom: the ones that call or depend on the most are on top, the leaves they use are below, and components with no such edge stay in the order they were written in, after those. Which edge types say it is in the vocabulary: `"orders": "down"` on an edge type puts its `from` above its `to` (`calls`, `dispatches_to`, `imports`, `depends_on`, `inherits`), `"up"` the other way round (`returns_to`); a type without `orders` has no say, and your own types can opt in. To keep the order of `components` in feature.json instead, turn it off in `config.json` (every map in the folder) or in a `feature.json` (one map, which wins):

```json
{ "layout": { "orderByFlow": false } }
```

It is on unless you turn it off; while it is on, the opening "How to read this" panel says what the order means. `mapo validate` warns about a `layout` it does not understand (an error with `--strict`).

## Direction of the chart

The lanes are rows one under the other by default, and the boxes of a lane run left to right (callers on the left), so the chart is nearly square and reads like the page around it. With `"direction": "horizontal"` the lanes are columns side by side, as the first versions drew them; a map of many lanes then comes out very wide, and a picture of it put in a document is scaled down until the names cannot be read. Set it for every map of the folder in `config.json`, or for one map in its `feature.json` (which wins):

```json
{ "layout": { "direction": "horizontal" } }
```

A reader can also choose Horizontal or Vertical under Settings, Chart direction; the choice is kept in the browser and wins over the map's. The picture (the Export button, copy) follows the chart on the screen; `mapo image` has no reader's choice, so it follows the map's `layout.direction`. Keep a lane to 7 tiles or fewer: a row does not wrap, so a longer lane is a wider picture.

## Theming and branding

A `theme` in `config.json` (for every map in the folder) or in a `feature.json` (for one map) changes how maps look: colour tokens for the light and dark palettes (including every status colour and the edge colours), fonts, a logo, favicon and tab title, and a link to your own instructions for using Mapo. Presets `light` and `dark` start the page in that palette; your own presets go in `<dir>/themes/<name>.json`. An optional `theme.css` covers the rest. A theme never changes what a map says, and a page never fetches anything: images are embedded, and values and CSS are checked by `mapo validate` (including contrast). Every page keeps a small "Powered by Mapo" line. Maps are drawn as `modern` cards by default (with a glow on the selection, light flowing along its connections, a few lights travelling, an entrance animation, each of which the reader can switch off) in one of four looks (`soft`, `crisp`, `bold`, `band`: the same chart with other radii, borders, shadows and widths) (`flat`, `spectacular` and `immersive` are older names that now mean `modern`), and readers choose the look in **Settings** (the gear in the top bar, next to the light/dark toggle); the choice is remembered in their browser. See [docs/theming.md](docs/theming.md).

## Layout

```
bin/ lib/ viewer/       CLI, logic, HTML viewer sources (app.js, views/, events.js, viewer.css, scene.cjs, highlight.cjs)
themes/                 shipped presets (light, dark)
schema/                 feature.schema.json, theme.schema.json, vocabulary.default.json
skill/SKILL.md          instructions for an assistant: how to author and update feature.json
openspec/               this project's own design documents (OpenSpec layout)
.mapo/            this project's own feature map (the example)
  config.json   vocabulary.json (optional)   features/<id>/feature.json + derived.json   dist/ (built, git-ignored)
```

## Limits to know about

- **Status comes from the feature's commit list.** Write it by hand, or give the feature a `commits.rule` (below) and let `refresh` keep the list current.
- **Symbol-level history** uses `git log -L` over a line range found by a heuristic (or a pinned `region`). "New vs modified" for a symbol is decided by whether an `anchor` text existed before the feature's first commit. Renames are reported as delete + add. On large repositories `refresh` can take tens of seconds.
- **Relationships are authored**, not extracted from code (yet). Drift is therefore about components, not edges.
- **"Has linked test"** means a test is attached to a requirement in `feature.json`. mapo does not run tests.
- Uncommitted working-tree changes are not shown; only commits.

## Tests

```bash
npm test                  # node --test: the code, its layers, the golden outputs (no browser needed)
npm run typecheck         # the whole code, with tsc (a dev dependency; nothing is compiled)
npm run test:browser      # Playwright: a built page in a browser
```

The tests mirror the code's layers (`test/core`, `adapters`, `services`, `render`, `viewer`); CONTRIBUTING.md says where code and tests go. CI runs all three and requires them.

## Contributing

Issues and pull requests are welcome; the maintainer decides what is merged. Read [CONTRIBUTING.md](CONTRIBUTING.md) first: larger changes start as a short design, and new runtime dependencies need a strong reason.
Security problems: see [SECURITY.md](SECURITY.md). Conduct: [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## Licence

[MIT](LICENSE) © 2026 Michał Patkaniowski.
