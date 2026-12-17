## 1. Design
- [x] 1.1 Proposal and spec (this change)
- [x] 1.2 The switches exist in Claude Code 2.1.350 (`--agents`, `--agent`, `--tools`, `--allowedTools`, `--permission-mode dontAsk`, `--permission-prompts none`, `--max-budget-usd`, `--add-dir`, `--model`, `--output-format stream-json`, `--strict-mcp-config`, `--disable-slash-commands`, `--no-session-persistence`); there is **no turn limit**, and `--bare` takes no login (read from `--help`)
- [x] 1.3 **Spike: how they behave together** (17 Dec 2026, Claude Code 2.1.350, Windows, the bundled binary on the reader's login, run from inside another Claude Code session; fixtures in a throwaway folder, `haiku`, a budget of $0.05-0.10 a run). Results:
  - **Quick**: `--tools "" --model haiku --strict-mcp-config --disable-slash-commands --permission-mode dontAsk --permission-prompts none`, working folder empty: `init.tools` is `[]`, no MCP servers, no skills or slash commands, 1 turn, 3-4 s, about $0.001, about 4k tokens of context. The same with the default tools: about 35k tokens and $0.007.
  - **Answer**: `--tools "Read,Grep,Glob" --add-dir <maps>`: it read the maps folder and the code, **a read of a file outside the added folders was denied** ("don't ask mode"), and a write was impossible ("Write is disabled for this session"). 6 turns, 8 s, about $0.002.
  - **Change**: `--tools "Read,Grep,Glob,Edit" --allowedTools Read Grep Glob "Edit(C:/abs/maps/feature.json)"`: the edit of that file went through, the edits of `derived.json` and of the code were **denied**, and the files were unchanged. The rule takes an absolute path with forward slashes on Windows.
  - **Agents**: `--agents <file>` (JSON) and a markdown file in `<cwd>/.claude/agents` both work with `--agent <name>` in print mode; the agent's `tools` became the session's tools and its prompt replaced the default system prompt (context fell from about 3.6k to about 1k); **an agent given with `--agents` beat a repository agent of the same name** (the repository's wider tools were not used); **`--setting-sources user` leaves the repository's agents out** (`--agent` of one of them failed with "not found"); `--setting-sources ""` is accepted.
  - **Stream**: `--output-format stream-json --verbose` gives `system:init` (tools, model, agents, mcp servers), `assistant`, `user` (tool results), `system:permission_denied`, and a final `result` with the subtype, turns, cost and token counts; **`--include-partial-messages` adds `stream_event` lines with `text_delta`s**. The prompt can be sent on standard input, so no quoting through a shell.
  - **Budget**: soft. A run with `--max-budget-usd 0.0005` stopped after 3 turns at $0.0012: exit code 1, `result.subtype` `error_max_budget_usd`, no answer text.
  - **Stop**: `child.kill()` ended the process on Windows (SIGTERM, gone from the task list). There was no child process to leave behind, because no tool was running; a run with a tool that starts one is not covered (there is no shell tool in any level).
  - **`CLAUDE.md`** in the working folder was **not loaded** by the command in any of these runs, so the Answer agents read it themselves.
  - **Not covered:** macOS and Linux path syntax; an edit rule when the maps folder is not an added folder; the `mapo-change` flow itself (copy, validate, restore) which is Mapo's own code; `--bare`; a plain terminal rather than a nested session; a long run's behaviour at the time limit.
- [x] 1.4 Decided (17 Dec 2026): Quick is the offered first level and the default order; the folder picker of `threads` is not built (`mapo serve` writes the file). Decide: Quick as the default (the spike supports it), the folder picker of `threads` kept or dropped
- [~] 1.4b The adapter's own switches, with `--setting-sources user`, were run against the real command on Windows (17 Dec 2026, Claude Code 2.1.350, from inside another Claude Code session): **Quick** 1 turn, 32 streamed deltas, $0.0005, answered from the text only; **Answer** 6 turns, $0.033, read the map file and the repository's `CLAUDE.md` and `a.js`, deleted nothing; **Change** 6 turns, $0.033, edited `feature.json` only and refused the `derived.json` and `a.js` edits, saying so. **Still open:** a plain terminal, macOS and Linux (path syntax of the edit rule); a script in the repository that skips when no `claude` is found
- [ ] 1.5 Order: `threads` with the copy first; then `serve` with saving and live reading; then Ask Claude

## 2. The process
- [x] 2.1 `lib/services/serve.mjs`: routes, the token, the `Host` and `Origin` checks, the fixed paths (one run at a time comes with the runs); the rules are plain data in and out, tried without a network, and again over real sockets in `lib/adapters/server.mjs`: no token, a wrong one, a rebound host, another origin, a path, a body too large, a good call, only this machine's own address
- [x] 2.2 `lib/commands/serve.mjs`: the port, the address with the token, opening the browser (the system's way, or the one named, as `open` does), a clean exit on Ctrl+C
- [x] 2.3 Saving a message through the process into `threads/<author>.json`, merged by id (the name is the one the process started with; an assistant's message is refused); `/api/threads`, and `/api/events` (server-sent events, from a snapshot of the thread files once a second while a page listens: no watcher that differs between systems)

## 3. The assistant
- [x] 3.1 `lib/adapters/claude.mjs`: find (`--claude`, `MAPO_CLAUDE`, PATH; never `config.json`), the switches of each level, run, stream, stop, the time and spending limits; a fake command in the tests that echoes, runs long, fails and writes a bad `feature.json`
- [x] 3.2 ("a test that no repository file can replace them" is the `--setting-sources user` switch and the definitions given with `--agents`; checked by the spike) `agents/mapo-quick.md`, `mapo-answer.md`, `mapo-change.md`: the shared rules (data in fences, is the reader right and why, name what you relied on, short, say what you could not check) and each level's tools and model; read from Mapo's package or the reader's own folder only; a test that no repository file can replace them
- [x] 3.3 `core/annotations.cjs` (`run: { level }`): the text for a run (same history and fences, no clipboard steps, the answer as the final text; for Quick, the source the page embeds for the piece); tested against the copy's text
- [x] 3.4 `lib/services/ask.mjs`: The levels: Quick (no tools, empty folder), Answer (read-only), Change (one file, the copy, validate and build after, restore on failure, undo)
- [x] 3.5 Models: `--model`, `MAPO_CLAUDE_MODEL` and `_QUICK` / `_ANSWER` / `_CHANGE`; `validate` warns about a `claude`, an agent or a model in `config.json`
- [x] 3.6 `mapo agents install`: copy the definitions to the reader's own agent folder, never over a file that is there without saying so

## 4. The page
- [x] 4.1 (found: the page asks `/api/hello`, saves through `/api/message`, reads again on an event; **not built:** the buttons, the model and size, the stream, Stop, Undo) Find the process; the buttons (Quick, Answer, Answer and change the map); the model and size before the send; the stream into the thread; Stop; the change summary with Undo; "answered without looking at the code" on a Quick message
- [x] 4.2 (`e2e/serve.spec.mjs`: Quick with the model and size shown first, the streamed answer, change and Undo, a change that does not validate, Stop; a colleague's ask and the budget stop are in `test/services/ask.test.mjs`) Browser tests against a real `serve` with the fake assistant: each level, stream, a bad change restored, undo, stop, a colleague's ask does not run, the page from disk has none of it

## 5. Docs
- [x] 5.1 README: `mapo serve`, the three levels and what each can touch, why the command, the agents and the models do not come from `config.json`, using the agents by hand, how to start it for a posted page
- [x] 5.2 `skill/SKILL.md`; ROADMAP; the `threads` change points here
- [ ] 5.3 Mapo's own map: the serve process, the assistant adapter and the agent definitions; decisions for "a local process, not an app", "the command never from a shared file" and "levels are the same command with other switches, no API client"; with `refresh`

## 6. Later
- [ ] 6.1 More than one code repository for a map
- [ ] 6.2 A hosted service for a team: login, a key, limits per person
- [ ] 6.3 A desktop shell around `serve`, if a double-click is wanted
- [ ] 6.4 `--bare` for readers who have an API key (`MAPO_CLAUDE_BARE=1`), for the shortest context
