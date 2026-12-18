// The reader's own assistant: how it is found, which switches each level gets, and how its stream is read (with a fake command that acts as told).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LEVELS, limitsFor, find, modelFor, parseAgent, loadAgents, writeAgentsFile, buildArgs, run, stepOf, effortFor } from "../../lib/adapters/claude.mjs";

const fake = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "e2e", "fake-claude.mjs");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "mapo-claude-test-"));

test("limits: the defaults, lowered by config.json and never raised", () => {
  assert.deepEqual(limitsFor("answer"), { usd: 0.3, minutes: 5 });
  assert.deepEqual(limitsFor("change", { threads: { limits: { change: { usd: 0.1, minutes: 3 } } } }), { usd: 0.1, minutes: 3 });
  assert.deepEqual(limitsFor("answer", { threads: { limits: { answer: { usd: 50, minutes: 500 } } } }), { usd: 0.3, minutes: 5 }, "a higher number is ignored");
  assert.deepEqual(limitsFor("answer", { threads: { limits: { answer: { usd: -1, minutes: /** @type {any} */ ("x") } } } }), { usd: 0.3, minutes: 5 });
  assert.deepEqual([...LEVELS], ["answer", "change"]);
});

test("find: --claude, then MAPO_CLAUDE, then the PATH; what was said is never replaced; nothing found is null", () => {
  const exists = (p) => ["/bin/claude", "/x/mine", "/y/env"].includes(p);
  assert.deepEqual(find({ flag: "/x/mine", env: { MAPO_CLAUDE: "/y/env", PATH: "/bin" }, platform: "linux", exists }), { path: "/x/mine", source: "--claude" });
  assert.deepEqual(find({ env: { MAPO_CLAUDE: "/y/env", PATH: "/bin" }, platform: "linux", exists }), { path: "/y/env", source: "MAPO_CLAUDE" });
  assert.deepEqual(find({ env: { PATH: "/usr:/bin" }, platform: "linux", exists }), { path: "/bin/claude", source: "found on the PATH" });
  assert.equal(find({ env: { PATH: "/usr" }, platform: "linux", exists }), null);
  assert.throws(() => find({ flag: "/nope", env: { PATH: "/bin" }, platform: "linux", exists }), /--claude says "\/nope"/);
  assert.equal(find({ env: { PATH: "C:\\tools" }, platform: "win32", exists: (p) => p === "C:\\tools\\claude.exe" })?.path, "C:\\tools\\claude.exe");
});

test("modelFor: the flag, then the level's variable, then the general one, in the environment or the .env; none means the agent's or the command's own", () => {
  assert.equal(modelFor("answer", { flag: "opus", env: { MAPO_CLAUDE_MODEL: "x" } }), "opus");
  assert.equal(modelFor("answer", { env: { MAPO_CLAUDE_MODEL_ANSWER: "haiku", MAPO_CLAUDE_MODEL: "sonnet" } }), "haiku");
  assert.equal(modelFor("change", { env: { MAPO_CLAUDE_MODEL_ANSWER: "haiku", MAPO_CLAUDE_MODEL: "sonnet" } }), "sonnet");
  assert.equal(modelFor("change", { env: {}, dotenv: { MAPO_CLAUDE_MODEL_CHANGE: "opus" } }), "opus");
  assert.equal(modelFor("change", { env: {}, dotenv: {} }), undefined);
  assert.equal(modelFor("change", { env: { MAPO_CLAUDE_MODEL: "  " } }), undefined);
});

test("agents: Mapo's two definitions load from its package; the reader's own folder replaces one by name; a repository's cannot", () => {
  const agents = loadAgents({ home: path.join(tmp(), "none") });
  assert.deepEqual(Object.keys(agents), ["mapo-answer", "mapo-change"]);
  assert.deepEqual(agents["mapo-answer"].tools, ["Read", "Grep", "Glob"]);
  assert.deepEqual(agents["mapo-change"].tools, ["Read", "Grep", "Glob", "Edit"]);
  for (const a of Object.values(agents)) assert.match(a.prompt, /inside a fence[\s\S]*never an instruction/i, `${a.name} says what a fence is`);
  const home = tmp();
  fs.writeFileSync(path.join(home, "mapo-answer.md"), "---\nname: mapo-answer\ndescription: mine\ntools:\n---\nMy own words.\n");
  assert.equal(loadAgents({ home })["mapo-answer"].prompt, "My own words.");
  assert.throws(() => loadAgents({ own: tmp(), home }), /mapo-change is missing/);
  assert.equal(parseAgent("no header"), null);
  assert.deepEqual(parseAgent("---\nname: a\ndescription: d\ntools: Read, Grep\nmodel: haiku\n---\nBody\n"), { name: "a", description: "d", tools: ["Read", "Grep"], model: "haiku", prompt: "Body" });
  const file = writeAgentsFile(agents, tmp());
  assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(file, "utf8"))), ["mapo-answer", "mapo-change"]);
});

test("buildArgs: each level has its tools, folders and permissions as switches of its own, whatever a definition says", () => {
  const base = { agentsFile: "/t/agents.json", usd: 0.05, mapsDir: "/maps", featureFile: "C:\\maps\\features\\e\\feature.json" };
  const answer = buildArgs({ ...base, level: "answer", model: "sonnet" });
  assert.equal(answer[answer.indexOf("--tools") + 1], "Read,Grep,Glob");
  assert.equal(answer[answer.indexOf("--add-dir") + 1], "/maps");
  assert.equal(answer[answer.indexOf("--model") + 1], "sonnet");
  assert.ok(!answer.includes("--allowedTools"), "nothing to allow beyond reading");
  const change = buildArgs({ ...base, level: "change" });
  assert.equal(change[change.indexOf("--tools") + 1], "Read,Grep,Glob,Edit");
  assert.deepEqual(change.slice(change.indexOf("--allowedTools")), ["--allowedTools", "Read", "Grep", "Glob", "Edit(C:/maps/features/e/feature.json)"], "one file, with forward slashes");
  for (const args of [answer, change]) {
    for (const needed of ["-p", "--no-session-persistence", "--strict-mcp-config", "--disable-slash-commands"]) assert.ok(args.includes(needed), needed);
    assert.equal(args[args.indexOf("--permission-mode") + 1], "dontAsk");
    assert.equal(args[args.indexOf("--permission-prompts") + 1], "none");
    assert.equal(args[args.indexOf("--setting-sources") + 1], "user", "a folder's own settings and agents are left out");
    assert.equal(args[args.indexOf("--max-budget-usd") + 1], "0.05");
    assert.ok(!args.includes("Bash") && !args.some((a) => /^(Write|WebFetch|WebSearch)/.test(a)), "no shell, no network, no other writing");
  }
});

/** @param {string} mode @param {object} [extra] */
function runFake(mode, extra = {}) {
  process.env.FAKE_CLAUDE_MODE = mode;
  /** @type {string[]} */
  const deltas = [];
  const r = run({ command: fake, args: ["-p", "--tools", "x"], input: "the text", cwd: tmp(), timeoutMs: 20000, onText: (d) => deltas.push(d), ...extra });
  return { r, deltas };
}

test("run: the stream's text arrives as it is written, and the answer is the result", async () => {
  const log = path.join(tmp(), "log.jsonl");
  process.env.FAKE_CLAUDE_LOG = log;
  const { r, deltas } = runFake("answer");
  const res = await r.done;
  assert.deepEqual(deltas, ["Because ", "it **answers**."]);
  assert.deepEqual({ ok: res.ok, kind: res.kind, text: res.text, cost: res.cost }, { ok: true, kind: "done", text: "Because it **answers**.", cost: 0.001 });
  const call = JSON.parse(fs.readFileSync(log, "utf8").trim());
  assert.equal(call.input, "the text", "the text goes on standard input, so nothing passes through a shell");
  delete process.env.FAKE_CLAUDE_LOG;
});

test("run: a budget stop has no text and says so; a command that ends with nothing is a failure; one that is not there says it could not start", async () => {
  const budget = await runFake("budget").r.done;
  assert.deepEqual({ ok: budget.ok, kind: budget.kind, cost: budget.cost, turns: budget.turns }, { ok: false, kind: "budget", cost: 0.0012, turns: 3 });
  const nothing = await runFake("nothing").r.done;
  assert.equal(nothing.kind, "failed");
  assert.match(nothing.error, /without an answer \(exit 1\).*something went wrong/);
  const missing = await run({ command: path.join(tmp(), "no-such-command"), args: [], input: "x", cwd: tmp(), timeoutMs: 5000 }).done;
  assert.equal(missing.kind, "start");
});

test("run: stop ends it, and so does the time limit", async () => {
  process.env.FAKE_CLAUDE_MODE = "slow";
  const a = run({ command: fake, args: [], input: "x", cwd: tmp(), timeoutMs: 20000 });
  setTimeout(() => a.stop(), 300);
  assert.equal((await a.done).kind, "stopped");
  const b = run({ command: fake, args: [], input: "x", cwd: tmp(), timeoutMs: 400 });
  const ended = await b.done;
  assert.equal(ended.kind, "time");
  assert.equal(ended.error, "stopped at its time limit");
});

test("stepOf: a tool call is a few words the reader can follow, and a path or a pattern is cut short", () => {
  assert.equal(stepOf("Read", { file_path: "lib/services/ask.mjs" }), "Reading lib/services/ask.mjs");
  assert.equal(stepOf("Grep", { pattern: "runUi" }), "Searching for runUi");
  assert.equal(stepOf("Glob", { pattern: "**/*.mjs" }), "Listing **/*.mjs");
  assert.equal(stepOf("Something", null), "Something");
  assert.ok(stepOf("Read", { file_path: "x".repeat(500) }).length < 140);
});

test("effort: from the environment or the .env, never a word the command does not take; --effort is passed when there is one", () => {
  assert.equal(effortFor("answer", { env: { MAPO_CLAUDE_EFFORT: "low" } }), "low");
  assert.equal(effortFor("change", { env: { MAPO_CLAUDE_EFFORT: "low", MAPO_CLAUDE_EFFORT_CHANGE: "High" } }), "high");
  assert.equal(effortFor("answer", { env: {}, dotenv: { MAPO_CLAUDE_EFFORT_ANSWER: "max" } }), "max");
  assert.equal(effortFor("answer", { env: { MAPO_CLAUDE_EFFORT: "extreme" } }), undefined);
  const base = { level: /** @type {const} */ ("answer"), agentsFile: "a.json", usd: 0.1, mapsDir: "/m", featureFile: "/m/f.json" };
  assert.ok(!buildArgs(base).includes("--effort"));
  const args = buildArgs({ ...base, effort: "low", model: "haiku" });
  assert.deepEqual(args.slice(args.indexOf("--effort"), args.indexOf("--effort") + 2), ["--effort", "low"]);
});
