// "Ask Claude" for `mapo serve`: one run of the reader's own assistant on one thread, at one of two levels, and what is done with its answer.
// The rules here are plain data in and out (the command that starts the real command is injected as `assistant`), so they are tried with a fake.
//   Answer  read, search and list the repository and the maps folder; nothing can be written
//   Change  the same, and it may edit the map's own file (feature.json) and no other; the file is copied first, checked after (validate), put back when it
//           does not validate, and the change can be undone while the file is as the run left it
// Only the reader's own waiting ask starts a run, only by a click on this page (the process never starts one by itself), one at a time for a map.
import { cleanEffort, cleanModel, buildPrompt, combine, sameName, stateOf, threadsOf, MAX_CHARS } from "../../core/annotations.cjs";

/** @typedef {import("../../core/annotations.cjs").Level} Level */

/** The longest description of a piece the page may give (what the map holds about it): a few lines. */
const MAX_DESCRIBED = 4000;

/**
 * What changed between two texts of a map's file, in words: "1 component changed, 2 edges added".
 * @param {string} before
 * @param {string} after
 * @returns {string}
 */
export function summarize(before, after) {
  /** @type {any} */ let a, b;
  try { a = JSON.parse(before); b = JSON.parse(after); } catch (_) { return "the file changed"; }
  /** @type {string[]} */
  const parts = [];
  const names = { components: "component", edges: "edge", requirements: "requirement", questions: "question", risks: "risk", decisions: "decision", flows: "flow", groups: "group" };
  for (const [key, one] of Object.entries(names)) {
    const list = (/** @type {any} */ v) => (Array.isArray(v?.[key]) ? v[key] : []);
    const keyOf = (/** @type {any} */ x) => (x && typeof x === "object" && typeof x.id === "string" ? x.id : JSON.stringify(x));
    const old = new Map(list(a).map((/** @type {any} */ x) => [keyOf(x), JSON.stringify(x)]));
    const now = new Map(list(b).map((/** @type {any} */ x) => [keyOf(x), JSON.stringify(x)]));
    let added = 0, removed = 0, changed = 0;
    for (const [k, v] of now) { if (!old.has(k)) added++; else if (old.get(k) !== v) changed++; }
    for (const k of old.keys()) if (!now.has(k)) removed++;
    for (const [n, what] of [[added, "added"], [removed, "removed"], [changed, "changed"]]) if (n) parts.push(`${n} ${one}${n === 1 ? "" : "s"} ${what}`);
  }
  const others = Object.keys(b ?? {}).filter((k) => !(k in names) && JSON.stringify(a?.[k]) !== JSON.stringify(b[k]));
  if (others.length) parts.push(`${others.join(", ")} changed`);
  return parts.join(", ") || "the file changed";
}

/**
 * @param {import("../../types/index.js").Ports} ports
 * @param {{
 *   id: string, author: string, title: string, source: import("../../core/annotations.cjs").Source,
 *   assistant: import("../../types/index.js").Assistant | null,
 *   files: () => { name: string, author: string, messages: import("../../core/annotations.cjs").Message[] }[],
 *   append: (message: Record<string, unknown>) => string | null,
 *   check: () => string[],
 *   emit: (name: string, data: unknown) => void,
 *   now?: () => string,
 * }} deps  append: writes a message into the reader's own file, merged by id (an error text, or null); check: the problems `validate` finds in the map
 */
export function createAsk(ports, { id, author, title, source, assistant, files, append, check, emit, now = () => new Date().toISOString() }) {
  const featureFile = ports.featurePaths(id).feature;
  /** @type {null | { id: string, thread: string, level: Level, startedAt: string, stop: () => void }} */
  let running = null;
  /** @type {null | { run: string, thread: string, before: string, after: string, summary: string }} */
  let undo = null;
  /** The last run's end, for a page that was reloaded. @type {null | Record<string, unknown>} */
  let last = null;
  let counter = 0;

  /** @returns {Record<string, unknown>} what the page is told in hello: whether and how it can ask, and where a run stands */
  function info() {
    if (!assistant) return { available: false, why: "this process was started without an assistant" };
    const a = assistant.available();
    if (!a.ok) return { available: false, why: a.why };
    return {
      available: true, command: a.command,
      levels: (/** @type {const} */ (["answer", "change"])).map((level) => ({ id: level, ...assistant.plan(level) })),
      run: running ? { id: running.id, thread: running.thread, level: running.level, status: "running" } : last,
      undo: undo ? { run: undo.run, thread: undo.thread, summary: undo.summary } : null,
    };
  }

  /** @param {string} body @returns {{ status: number, body: unknown }} */
  function ask(body) {
    if (!assistant) return { status: 503, body: { error: "this process was started without an assistant" } };
    const a = assistant.available();
    if (!a.ok) return { status: 503, body: { error: a.why } };
    /** @type {any} */ let data;
    try { data = JSON.parse(body); } catch (_) { return { status: 400, body: { error: "the body is not JSON" } }; }
    const level = data?.level;
    if (level !== "answer" && level !== "change") return { status: 400, body: { error: "the level is answer or change" } };
    const everyone = combine(files());
    const thread = threadsOf(everyone, []).threads.find((t) => t.id === data?.thread);
    if (!thread) return { status: 404, body: { error: "no such thread" } };
    // only the reader's own ask, still waiting: a colleague's ask is for the colleague's own process
    const st = stateOf(thread);
    const lastAsk = [...thread.messages].reverse().find((m) => m.ask && m.by.type === "person");
    if (st.kind !== "waiting" || !sameName(st.by, author) || !lastAsk || !sameName(lastAsk.by.name, author)) return { status: 409, body: { error: "this thread is not waiting for you: only your own question, with no answer yet, can be asked" } };
    if (running) return { status: 409, body: { error: "a run is going: wait for it, or stop it" } };

    const described = data?.described && typeof data.described === "object" ? data.described : {};
    const describe = (/** @type {{ type: string, id: string }} */ t) => { const v = described[`${t.type}:${t.id}`]; return typeof v === "string" && v ? v.slice(0, MAX_DESCRIBED) : null; };
    const text = buildPrompt({ title, source, author, now: now(), threads: [thread], pending: [], describe, run: { level } });
    if (text.length > MAX_CHARS) return { status: 413, body: { error: `the text is ${text.length} characters, more than ${MAX_CHARS}: this thread is too long to send` } };
    // the model and the effort are the reader's choice in the page, for this run; a value that is not a plausible name is refused, never passed on
    const model = data?.model === undefined || data.model === "" ? undefined : cleanModel(data.model);
    const effort = data?.effort === undefined || data.effort === "" ? undefined : cleanEffort(data.effort);
    if (data?.model && !model) return { status: 400, body: { error: "that is not a model name" } };
    if (data?.effort && !effort) return { status: 400, body: { error: "the effort is low, medium, high, xhigh or max" } };
    const plan = assistant.plan(level);
    if (data.dry === true) return { status: 200, body: { dry: true, level, thread: thread.id, size: text.length, ...plan } };

    const before = ports.fs.exists(featureFile) ? ports.fs.readText(featureFile) : "";
    const runId = `r${++counter}-${Date.now().toString(36)}`;
    const started = assistant.start({ level, text, featureFile, ...(model ? { model } : {}), ...(effort ? { effort } : {}), onText: (delta) => emit("run", { id: runId, kind: "text", delta }), onStep: (step) => emit("run", { id: runId, kind: "step", step }) });
    running = { id: runId, thread: thread.id, level, startedAt: now(), stop: started.stop };
    undo = null; last = null;
    emit("run", { id: runId, kind: "status", status: "running", thread: thread.id, level });
    ports.log(`ask ${level} on thread ${thread.id}: ${text.length} characters`);
    void started.done.then((r) => finish({ runId, thread, level, before, r }));
    return { status: 202, body: { run: runId, level, thread: thread.id, size: text.length, ...plan } };
  }

  /**
   * @param {{ runId: string, thread: import("../../core/annotations.cjs").Thread, level: Level, before: string, r: import("../../types/index.js").AssistantResult }} o
   */
  function finish({ runId, thread, level, before, r }) {
    running = null;
    const after = ports.fs.exists(featureFile) ? ports.fs.readText(featureFile) : "";
    let changed = after !== before;
    let note = "";
    /** @type {string[]} */
    let problems = [];
    if (changed && (level !== "change" || !r.ok)) {
      // a run that was stopped, or one that may not write, leaves the file as it found it
      ports.fs.writeText(featureFile, before); changed = false;
      note = level === "change" ? "\n\n_The change to the map was undone because the run did not finish._" : "";
    } else if (changed) {
      problems = check();
      if (problems.length) { ports.fs.writeText(featureFile, before); changed = false; note = `\n\n_The change I made to the map did not validate, so it was undone: ${problems.slice(0, 3).join("; ")}._`; }
    }
    /** @type {Record<string, unknown>} */
    const end = { id: runId, kind: "end", thread: thread.id, level, status: r.kind, cost: r.cost, turns: r.turns, changed };
    if (r.ok) {
      const message = { id: `${thread.id}.a${thread.messages.length + 1}`, thread: thread.id, by: { type: "assistant", name: "claude", for: author }, text: r.text + note, at: now(), changed, level };
      const failed = append(message);
      if (failed) { end.status = "failed"; end.error = failed; } else end.saved = message.id;
      if (changed) { undo = { run: runId, thread: thread.id, before, after, summary: summarize(before, after) }; end.undo = { run: runId, summary: undo.summary }; }
    } else {
      end.error = r.kind === "budget" ? `stopped at its budget, after $${r.cost.toFixed(4)}` : r.kind === "time" ? "stopped at its time limit" : r.kind === "stopped" ? "stopped" : r.error;
    }
    last = { id: runId, thread: thread.id, level, status: end.status, error: end.error, cost: r.cost };
    ports.log(`ask ${level} on thread ${thread.id}: ${String(end.status)}${r.cost ? `, $${r.cost.toFixed(4)}` : ""}${changed ? ", the map changed" : ""}`);
    emit("run", end);
  }

  /** @returns {{ status: number, body: unknown }} */
  function stop() {
    if (!running) return { status: 409, body: { error: "no run is going" } };
    running.stop();
    return { status: 200, body: { stopping: running.id } };
  }

  /** @param {string} body @returns {{ status: number, body: unknown }} */
  function undoLast(body) {
    /** @type {any} */ let data = {};
    try { data = JSON.parse(body || "{}"); } catch (_) { /* no body */ }
    if (!undo || (data?.run && data.run !== undo.run)) return { status: 409, body: { error: "there is nothing to undo" } };
    const current = ports.fs.exists(featureFile) ? ports.fs.readText(featureFile) : "";
    if (current !== undo.after) return { status: 409, body: { error: "the map's file has changed since that run: it is not put back over what is there now" } };
    ports.fs.writeText(featureFile, undo.before);
    const done = undo;
    undo = null;
    ports.log(`undo: the map's file is as it was before run ${done.run}`);
    emit("run", { id: done.run, kind: "undone", thread: done.thread });
    return { status: 200, body: { undone: done.run } };
  }

  return { info, ask, stop, undo: undoLast, runningThread: () => (running ? running.thread : null) };
}
