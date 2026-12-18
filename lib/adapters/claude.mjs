// The reader's own assistant: the Claude Code command in its print mode, run by `mapo serve`. Mapo calls no model and holds no key: this finds the
// command, builds the switches of a level, runs it and reads its stream. Three things never come from `config.json` or from a folder the repository
// supplies, because those are committed and shared and would act on the next pull: the command, the agent definitions, the models and the effort.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseEnvFile } from "./fs.mjs";
import { cleanEffort } from "../../core/annotations.cjs";

/** The levels, in the order the page offers them. */
export const LEVELS = /** @type {const} */ (["answer", "change"]);

/** What a level may use, by name, and the agent that runs it. The process passes the tools itself too: a definition cannot widen them. */
const LEVEL_TOOLS = { answer: ["Read", "Grep", "Glob"], change: ["Read", "Grep", "Glob", "Edit"] };
/** The most a run may spend (US dollars) and the most time it may take (minutes), by level; `config.json` may lower them and never raise them. */
const LIMITS = { answer: { usd: 0.3, minutes: 5 }, change: { usd: 0.5, minutes: 8 } };

/**
 * The limits of a level: the defaults, lowered (never raised) by `threads.limits.<level>` of the config.
 * @param {"answer" | "change"} level
 * @param {import("../../types/index.js").Config} [config]
 * @returns {{ usd: number, minutes: number }}
 */
export function limitsFor(level, config = {}) {
  const base = LIMITS[level];
  const said = /** @type {Record<string, { usd?: unknown, minutes?: unknown } | undefined> | undefined} */ (config.threads?.limits)?.[level];
  const lower = (/** @type {unknown} */ v, /** @type {number} */ d) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.min(v, d) : d);
  return { usd: lower(said?.usd, base.usd), minutes: lower(said?.minutes, base.minutes) };
}

/**
 * The command: `--claude`, then MAPO_CLAUDE, then `claude` on the PATH. What the reader said is never replaced by another.
 * A `.js` or `.mjs` file is run with Node (that is how the tests stand in for the assistant).
 * @param {{ flag?: string, env?: Record<string, string | undefined>, platform?: string, exists?: (p: string) => boolean }} [o]
 * @returns {{ path: string, source: string } | null}
 */
export function find({ flag, env = process.env, platform = process.platform, exists = fs.existsSync } = {}) {
  const said = [["--claude", flag], ["MAPO_CLAUDE", env.MAPO_CLAUDE]].find(([, v]) => v);
  if (said) {
    const [source, value] = /** @type {[string, string]} */ (said);
    if (exists(value)) return { path: value, source };
    const named = onPath(value, env, platform, exists);
    if (named) return { path: named, source };
    throw new Error(`${source} says "${value}", which is not a file or a program on the PATH`);
  }
  const found = onPath("claude", env, platform, exists);
  return found ? { path: found, source: "found on the PATH" } : null;
}

/**
 * @param {string} name @param {Record<string, string | undefined>} env @param {string} platform @param {(p: string) => boolean} exists @returns {string | null}
 */
function onPath(name, env, platform, exists) {
  const win = platform === "win32";
  const dirs = String(env.PATH ?? env.Path ?? "").split(win ? ";" : ":").filter(Boolean);
  for (const d of dirs) for (const e of win ? ["", ".exe"] : [""]) { const p = (win ? path.win32 : path.posix).join(d, name + e); if (exists(p)) return p; }
  return null;
}

/**
 * The model of a level: `--model`, then MAPO_CLAUDE_MODEL_<LEVEL>, then MAPO_CLAUDE_MODEL, in the environment or the `.env` of the working folder; none means the
 * agent's own or the assistant's default.
 * @param {"answer" | "change"} level
 * @param {{ flag?: string, env?: Record<string, string | undefined>, dotenv?: Record<string, string> }} [o]
 * @returns {string | undefined}
 */
export function modelFor(level, { flag, env = process.env, dotenv = {} } = {}) {
  const key = `MAPO_CLAUDE_MODEL_${level.toUpperCase()}`;
  return [flag, env[key], dotenv[key], env.MAPO_CLAUDE_MODEL, dotenv.MAPO_CLAUDE_MODEL].find((v) => typeof v === "string" && v.trim())?.trim();
}

/**
 * The effort of a level, from the environment or the `.env` of the working folder, like the model (never from `config.json`): MAPO_CLAUDE_EFFORT_<LEVEL>, then MAPO_CLAUDE_EFFORT;
 * none means the command's own.
 * @param {"answer" | "change"} level
 * @param {{ env?: Record<string, string | undefined>, dotenv?: Record<string, string> }} [o]
 * @returns {string | undefined}
 */
export function effortFor(level, { env = process.env, dotenv = {} } = {}) {
  const key = `MAPO_CLAUDE_EFFORT_${level.toUpperCase()}`;
  return [env[key], dotenv[key], env.MAPO_CLAUDE_EFFORT, dotenv.MAPO_CLAUDE_EFFORT].map(cleanEffort).find(Boolean);
}

/** The `.env` of a folder (only for the model names). @param {string} cwd @returns {Record<string, string>} */
export const dotenvOf = (cwd) => parseEnvFile(path.join(cwd, ".env"));

// ── the agent definitions ──
const PACKAGE_AGENTS = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "agents");

/**
 * A definition written as a markdown file: a header (name, description, tools as a comma list, model) and the instructions.
 * @param {string} text
 * @returns {{ name: string, description: string, tools: string[], model?: string, prompt: string } | null}
 */
export function parseAgent(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) return null;
  /** @type {Record<string, string>} */
  const head = {};
  for (const line of m[1].split(/\r?\n/)) { const kv = /^([a-z]+):\s*(.*)$/.exec(line); if (kv) head[kv[1]] = kv[2].trim(); }
  if (!head.name) return null;
  return { name: head.name, description: head.description ?? "", tools: (head.tools ?? "").split(",").map((s) => s.trim()).filter(Boolean), ...(head.model ? { model: head.model } : {}), prompt: m[2].trim() };
}

/**
 * The two definitions Mapo ships, from its own package; the reader may replace one by name with a file in their own `~/.mapo/agents` (never a file of the
 * repository). What a definition lists as tools does not matter to the run: the switches of the level say what it has.
 * @param {{ own?: string, home?: string }} [o]
 * @returns {Record<"mapo-answer" | "mapo-change", { name: string, description: string, tools: string[], model?: string, prompt: string }>}
 */
export function loadAgents({ own = PACKAGE_AGENTS, home = path.join(os.homedir(), ".mapo", "agents") } = {}) {
  /** @type {Record<string, any>} */
  const out = {};
  for (const name of ["mapo-answer", "mapo-change"]) {
    for (const dir of [own, home]) {
      const file = path.join(dir, `${name}.md`);
      if (!fs.existsSync(file)) continue;
      const a = parseAgent(fs.readFileSync(file, "utf8"));
      if (a && a.name === name) out[name] = a;
    }
    if (!out[name]) throw new Error(`the agent definition ${name} is missing from ${own}`);
  }
  return out;
}

/** The file the command's `--agents` takes: a JSON object of definitions. @param {Record<string, any>} agents @param {string} dir @returns {string} */
export function writeAgentsFile(agents, dir) {
  const file = path.join(dir, "agents.json");
  fs.writeFileSync(file, JSON.stringify(Object.fromEntries(Object.values(agents).map((a) => [a.name, { description: a.description, prompt: a.prompt, tools: a.tools, ...(a.model ? { model: a.model } : {}) }]))));
  return file;
}

/**
 * The switches of a level. The tools, the folders and the permissions are the process's own, whatever a definition says; a definition given on the command line
 * wins over a repository's of the same name, and `--setting-sources user` leaves the repository's settings and agents out altogether.
 * @param {{ level: "answer" | "change", agentsFile: string, model?: string, effort?: string, usd: number, mapsDir: string, featureFile: string }} o
 * @returns {string[]}
 */
export function buildArgs({ level, agentsFile, model, effort, usd, mapsDir, featureFile }) {
  const args = ["-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages", "--no-session-persistence",
    "--permission-mode", "dontAsk", "--permission-prompts", "none", "--strict-mcp-config", "--disable-slash-commands", "--setting-sources", "user",
    "--agents", agentsFile, "--agent", `mapo-${level}`, "--max-budget-usd", String(usd), "--tools", LEVEL_TOOLS[level].join(",")];
  if (model) args.push("--model", model);
  if (effort) args.push("--effort", effort);
  args.push("--add-dir", mapsDir);
  if (level === "change") args.push("--allowedTools", "Read", "Grep", "Glob", `Edit(${featureFile.replace(/\\/g, "/")})`); // one path, absolute, with forward slashes
  return args;
}

/**
 * Ends a run and whatever it started: the whole tree on Windows (taskkill), the whole process group elsewhere (the child leads its own group), then the child itself.
 * A command that is left running would go on spending, and would hold the pipes of whoever started it.
 * @param {import("node:child_process").ChildProcess} child
 */
function killTree(child) {
  const pid = child.pid;
  if (pid) {
    try {
      if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
      else process.kill(-pid, "SIGKILL");
    } catch (_) { /* it was gone already */ }
  }
  try { child.kill("SIGKILL"); } catch (_) { /* gone */ }
}

/** What a tool call of the assistant is, in a few words for the reader to see while it works. @param {unknown} name @param {any} input @returns {string} */
export function stepOf(name, input) {
  const what = input && typeof input === "object" ? input.file_path ?? input.path ?? input.pattern ?? "" : "";
  const verb = { Read: "Reading", Grep: "Searching for", Glob: "Listing", Edit: "Editing", Write: "Writing" }[/** @type {"Read"} */ (String(name))] ?? String(name);
  return `${verb}${what ? ` ${String(what).replace(/\s+/g, " ").slice(0, 120)}` : ""}`;
}

/**
 * Runs the command on a text and reads its stream.
 * @param {{ command: string, args: string[], input: string, cwd: string, timeoutMs: number, onText?: (text: string) => void, onStep?: (step: string) => void }} o
 * @returns {{ stop: () => void, done: Promise<RunResult> }}
 */
export function run({ command, args, input, cwd, timeoutMs, onText, onStep }) {
  const script = /\.(m?js|cjs)$/.test(command);
  const child = spawn(script ? process.execPath : command, script ? [command, ...args] : args, { cwd, stdio: ["pipe", "pipe", "pipe"], windowsHide: true, detached: process.platform !== "win32" });
  let stopped = false, timedOut = false, buffer = "", errText = "";
  /** @type {any} */
  let result = null;
  let streamed = "";
  const timer = setTimeout(() => { timedOut = true; killTree(child); }, timeoutMs);
  /** @param {string} line */
  const read = (line) => {
    let j;
    try { j = JSON.parse(line); } catch (_) { return; }
    if (j.type === "result") result = j;
    else if (j.type === "stream_event" && j.event?.type === "content_block_delta" && j.event.delta?.type === "text_delta") { streamed += j.event.delta.text; onText?.(j.event.delta.text); }
    else if (j.type === "assistant" && Array.isArray(j.message?.content)) { for (const b of j.message.content) if (b?.type === "tool_use") onStep?.(stepOf(b.name, b.input)); }
  };
  child.stdout.on("data", (c) => { buffer += c; let i; while ((i = buffer.indexOf("\n")) >= 0) { read(buffer.slice(0, i)); buffer = buffer.slice(i + 1); } });
  child.stderr.on("data", (c) => { errText = (errText + c).slice(-2000); });
  child.stdin.on("error", () => { /* the command ended before it read the text */ });
  child.stdin.end(input);
  /** @type {Promise<RunResult>} */
  const done = new Promise((resolve) => {
    child.on("error", (e) => { clearTimeout(timer); resolve({ ok: false, kind: "start", text: "", error: `could not start the command: ${e.message}`, cost: 0, turns: 0 }); });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (buffer.trim()) read(buffer);
      const cost = Number(result?.total_cost_usd) || 0, turns = Number(result?.num_turns) || 0;
      if (stopped) return resolve({ ok: false, kind: "stopped", text: "", error: "stopped", cost, turns });
      if (timedOut) return resolve({ ok: false, kind: "time", text: "", error: "stopped at its time limit", cost, turns });
      if (result?.subtype === "error_max_budget_usd") return resolve({ ok: false, kind: "budget", text: "", error: "stopped at its budget", cost, turns });
      const text = String(result && typeof result.result === "string" && result.result.trim() ? result.result : streamed).trim();
      if (result && !result.is_error && text) return resolve({ ok: true, kind: "done", text, error: "", cost, turns });
      resolve({ ok: false, kind: "failed", text: "", error: `the command ended without an answer${code ? ` (exit ${code})` : ""}${errText.trim() ? `: ${errText.trim().split(/\r?\n/).slice(-2).join(" ")}` : ""}`, cost, turns });
    });
  });
  return { stop: () => { stopped = true; killTree(child); }, done };
}

/** @typedef {{ ok: boolean, kind: "done" | "stopped" | "time" | "budget" | "failed" | "start", text: string, error: string, cost: number, turns: number }} RunResult */
