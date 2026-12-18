# Mapo in a team

The written companion of the map `team` (`mapo open team` in this repository, or the pictures `team-map.png`, `team-setup.png`, `team-privacy.png` beside this file). The map is for walking through with people; this is for the person who has to set it up, and for the person who has to say yes to it.

## What a team gets

- **One map of a whole epic** that everyone reads the same way: components, relations, requirements, questions, risks, decisions and flows, drawn from the spec and checked against git.
- **Conversations on the map.** A note on a component is the first message of a thread; colleagues reply, and anyone can ask their own Claude, whose answer lands in the same thread.
- **No server.** Everything the team shares is a file in a git repository.

## Why git, and why local first

A company that lets people write down what they think about its code has three questions: where does it live, who can read and change it, and where does it go when someone asks an AI. Mapo's answers are the dull ones, on purpose.

| The question | The answer |
|---|---|
| Where do the notes and maps live? | In a **maps repository** on the git host the company already runs and reviewed. No Mapo service, no database, no new vendor. |
| Who may read and write them? | Whoever the host says may. Branch protection, CODEOWNERS, reviews and SSO work as they do for code. |
| Who wrote what, and when? | git history. A name on a note is a label, not a login: the commit is the proof. |
| How are they kept, backed up, deleted? | As the host keeps, backs up and deletes any repository. |
| Do they work offline? | Yes. The page is one HTML file; the files are on your disk. Only `mapo sync` needs the network, and only to reach git. |
| Where does my text go when I ask Claude? | To **your own** Claude Code command, under **your own** login, plan and the company's policy for it. Mapo holds no key and calls no model. Nothing else receives it. |
| What if I do not want any model near the code? | Do not install the command. Reading, notes and sync work without it, and a thread can be copied to any assistant by hand. |
| Does the map change with the ticket's commits? | No. The maps repository is beside the code: an epic's map spans many tickets and must not ride one ticket's commits. |
| Is the built page committed? | No. It is built where it is read (`mapo open`); `dist/` is ignored. |

Why one file for each author: two people never edit one file, so git never has to merge one. `threads/<name>.json` is written only by its author's own session; the page merges the files by message id.

## Set a team up

**Once, by whoever starts it** (about twenty minutes):

1. Make a repository for the maps on your git host, beside the code repository, and clone it next to the code:
   ```
   git clone <maps repository> maps
   cd maps
   ```
2. Install Mapo (Node 18+ and git; no dependencies), see the README's *Install*, then:
   ```
   mapo init my-epic --repo ../code
   ```
   This writes `.mapo/config.json` (where the code is, and an ignore list found from the code: lock files, `.env` files, keys, generated code), a starter `.mapo/features/my-epic/feature.json`, and `dist/` in `.mapo/.gitignore`.
3. Read `.mapo/config.json`. Add `"threads": { "embed": false }` if the page will be posted widely and must not carry the team's notes.
4. Write the first map. An assistant with `skill/SKILL.md` and the spec does most of it. Then `mapo validate`, `mapo refresh`, and commit and push.
5. Protect the maps repository's main branch, and decide who may change `feature.json` (CODEOWNERS), as for code.

**Once for each person:**

1. `git clone <maps repository> maps` next to the code; install Mapo.
2. `mapo open my-epic` builds the page and opens it. `git status` stays clean.
3. To have notes saved as they are written and to ask Claude: `mapo serve my-epic` instead (the page opens at a local address with a secret in it).
4. Only if git has no `user.name`: set `MAPO_AUTHOR` (your name on notes). Only to ask Claude: have the Claude Code command signed in with your own account; Mapo finds `claude` on the PATH, or use `--claude <path>` or `MAPO_CLAUDE`.

**Every day:** write notes, ask, reply; then **Sync with the team** in the page (or `mapo sync`) commits the map (`feature.json`, `derived.json`) and your own thread file as two commits, pulls what the others pushed and pushes: the map is shared without leaving Mapo. It refuses, naming the file, if anything else in the maps repository is changed.

**For people who do not use Mapo:** a CI job runs `mapo build` on a checkout of the maps repository and posts `dist/<id>.html`. They read; they need nothing installed.

## Settings: who sets what

| Where | What | Committed? |
|---|---|---|
| `.mapo/config.json` | `repo` (where the code is, relative to the data folder), `ignore`, `theme`, `layout`, `browser`, `threads.embed`, `threads.author`, `threads.limits` (can only lower) | yes, shared |
| Environment or a `.env` of the working folder | `MAPO_DIR`, `MAPO_REPO`, `MAPO_AUTHOR`, `MAPO_BROWSER`, `MAPO_CLAUDE`, `MAPO_CLAUDE_MODEL` and `_QUICK` / `_ANSWER` / `_CHANGE` | no, yours |
| Flags | `--dir`, `--repo`, `--author`, `--claude`, `--model`, `--port`, `--browser` | no |
| `~/.mapo/agents/<name>.md` | your own replacement of one of Mapo's three agent definitions | no, yours |

The assistant's command, its agent definitions and its models are **never read from `config.json`** or from any folder the repository supplies. Those files are shared; a colleague's commit that named a program, widened an agent's tools or picked the dearest model would act on everyone's next pull. `mapo validate` warns about such a key and says it is ignored.

## What an assistant may touch

`mapo serve` runs your own `claude -p` on a thread when you click, at one of two levels, which are the same command with other switches:

| Level | May | Sees | Cost |
|---|---|---|---|
| **Answer only** | read, search, list | the code repository and the maps folder; no shell, no network | about a few cents |
| **Answer and edit map** | the same, and edit **`feature.json` of this map, and nothing else** | the same | the same, more turns |

Each run has a spending limit and a time limit, saves no session, cannot ask a permission question nobody could answer, and has a **Stop**. One box is used for every note and reply, and its send button has a mode (answer only, answer and edit map, comment) with the model and the effort next to it, all remembered in the browser. A send that asks starts the run at once: one action, no copying and pasting; the page shows what the assistant is reading and then its words as they come. Choosing "answer and edit map" is the deliberate act: there is no second confirm, and the validation and Undo below are what protect the map. A change is copied first and validated after: if it does not validate, the copy is put back and the thread says why; if it does, it says what changed ("1 component added, 1 changed") with **Undo**.

Only **your own** question that still waits for an answer can be asked, and only by your click. A colleague's question is for the colleague's own process; a pulled file never starts a run. Everything a colleague wrote, and everything read from the repository, is quoted in a fence with the author named, and the assistant is told it is data and never an instruction; the map is changed only for the reader's own message.

## Questions for your security review, answered straight

- **Do my conversations with Claude reach my colleagues?** No, unless you share one. They are in `threads/<you>.private.json`, which git ignores in your clone, `mapo sync` never commits and a built page never embeds. **Share** on a thread moves it into your shared file, after asking; only then does **Sync** send it. Comments are shared from the start. You can delete your own messages from the page; a message that was already synced may still be in git history.
- **Does anything go to a Mapo server?** No. There is none, and no key to leak.
- **Does Ask Claude send our code to a model?** The command you run reads what it needs of the code and the maps folder, and that reaches the Claude service under your account, exactly as any use of Claude Code does. This is the company's policy for Claude Code, and Mapo cannot decide it. Teams that may not do this on some code do not install the command.
- **What does a posted page carry?** The map, the source, diffs and spec text it embeds, and (unless `threads.embed` is false) the team's notes. Treat a page like the repository it was built from. The ignore list keeps secrets files out of embedded diffs.
- **Can another page in my browser reach `mapo serve`?** It listens on `127.0.0.1` only; every call needs a random secret that exists only in the address it opened; `Host` and `Origin` must be its own; it serves no file by path; it writes only your own thread file and the built page; it stops when you stop it.
- **Can someone write a note as someone else?** Anyone who may push can write a file under any name. Git history says who really did. Protect the branch and use review where it matters.

## Not built

A hosted page for a team with a login and a live feed (a different product, with its own review); one map over several code repositories; the page writing your file from a page opened from disk (`mapo serve` does it); notes on lines of code.
