/**
 * The Notes list: conversations the reader has while walking the map. A note is the first message of a thread about what is selected (or the
 * whole map); a reply adds a message to the thread, either a comment for the people who read the map or a question for Claude. Messages that
 * are in the thread files of the map (embedded at build time, one file for each author) are saved; the ones the reader has just written are
 * drafts kept in the browser per map, until an assistant has saved them to the reader's file. One button copies the threads that have
 * something new as a single text for an assistant (core/annotations.cjs), which saves the messages, answers, changes the map's file when the
 * reader's own message calls for it and rebuilds the page; the reader reloads and sees it.
 * Reads the page's context (viewer/app.js) and draws into the list the rail opens (viewer/views/tabs.js).
 */
(() => {
"use strict";
const A = window.MapoApp;
const { M, h, store, S, appState, comp, reqs, qs, rks, decs, flows, commitsBySha, stepComp, kindOf, edgesFor, trunc, fmtDate } = A;
const AN = window.MapoAnnotations;

const KEY = `mapo-notes:${M.feature.id || M.feature.title}`;
// the text cannot say where the map is without the build's answer; an older page has none, and the usual place is the best guess
const SOURCE = M.source || { id: M.feature.id, featureFile: `.mapo/features/${M.feature.id}/feature.json`, dirFlag: "" };
/** the messages that are in the map's thread files (saved): the build's, then what `mapo serve` says when the page is served by it */
let SAVED = M.threads || [];
/** @type {{ author: string, file: string } | null} the process of `mapo serve`, when this page is served by one: it saves the reader's messages and says when a file changes */
let served = null;
/** @typedef {{ id: string, model: string | null, usd: number, minutes: number, tools: string[] }} LevelInfo */
/** What Ask Claude can do on this page: from the process's hello. @type {{ available: boolean, why?: string, command?: string, levels?: LevelInfo[] } | null} */
let askInfo = null;
/** Where the process says a run stands, as hello told it: a run going, or a change that can still be undone. @type {{ run?: { thread: string, level: string, status: string } | null, undo?: { run: string, thread: string, summary: string } | null } | null} */
let askState = null;
/**
 * The one run the page shows, if any: a question about to be sent (the model and the size are shown first), a run going (its text as it arrives), or how the last ended.
 * @type {null | { thread: string, level: string, phase: "confirm" | "running" | "ended", plan?: any, size?: number, text: string, step?: string, status?: string, error?: string, undo?: { run: string, summary: string } | null, changed?: boolean, busy?: boolean }}
 */
let runUi = null;
const LEVEL_NAME = { quick: "Quick", answer: "Answer", change: "Answer and change the map" };

const stored = AN.parseStored(store.get(KEY), M.author || "reader");
/** @type {import("../../core/annotations.cjs").Draft[]} what the reader wrote and no file holds yet */
let drafts = stored.drafts;
/** @type {Set<string>} the threads the reader put away (the browser's, nothing in any file) */
let hidden = new Set(stored.hidden);
/** the name the reader chose in Settings; "" is the build's */
let authorChoice = stored.author;
let showHidden = false;
let draft = "";
/** @type {string | null} the message being edited, if any */
let editing = null;
/** @type {string | null} the thread with a reply box open */
let replying = null;
let replyDraft = "";
let message = "";
/** @type {string | null} the text, when the browser would not put it on the clipboard: it is shown selected, to copy by hand */
let manual = null;
let wantFocus = false;
/** @type {string | null} a reply box wants the cursor */
let wantReplyFocus = null;
/** @type {HTMLElement | null} */
let onLabel = null;

const author = () => (served ? served.author : authorChoice || M.author || "reader");
function save() { store.set(KEY, AN.serialize({ drafts, hidden: [...hidden], author: authorChoice })); }
function redraw() { A.views.tabs.render(); }
const forget = () => { drafts = AN.threadsOf(SAVED, drafts).pending; }; // a draft that a file now holds is saved: the browser's copy is not needed
{ const before = drafts.length; forget(); if (drafts.length !== before) save(); }

/** @returns {import("../../core/annotations.cjs").Target | null} what a new note would be about: what is open, or nothing */
const currentTarget = () => (S.sel ? { type: S.sel.type, id: S.sel.id } : null);
/** @param {import("../../core/annotations.cjs").Target | null} t */
const targetName = (t) => (t ? A.views.trail.labelOf({ type: t.type, id: t.id }) : "the whole map");

/**
 * What the map holds about a piece, in a few lines, for the assistant to find it and check a thread against it; null when it is not there.
 * @param {import("../../core/annotations.cjs").Target} t
 * @returns {string | null}
 */
function describe(t) {
  if (kindOf(t.id) !== t.type) return null;
  if (t.type === "component") {
    const c = /** @type {ModelComponent} */ (comp.get(t.id));
    const e = edgesFor(t.id);
    const name = (/** @type {string} */ id) => `${id} (${(comp.get(id) || { name: id }).name})`;
    return [`${c.name}${c.kind ? `, a ${c.kind}` : ""}`, c.path ? `path: ${c.path}${c.symbol ? ` (${c.symbol})` : ""}` : "", `planned: ${c.planned || "?"}; in git: ${c.derived.actual}`,
      c.role ? `role: ${c.role}` : "", e.out.length ? `uses: ${e.out.map((x) => `${name(x.to)} [${x.type}]`).join(", ")}` : "", e.in.length ? `used by: ${e.in.map((x) => `${name(x.from)} [${x.type}]`).join(", ")}` : ""].filter(Boolean).join("\n");
  }
  if (t.type === "question") { const q = /** @type {import("../../types/data.js").Question} */ (qs.get(t.id)); return `${q.status || "open"}: ${q.text}`; }
  if (t.type === "risk") { const r = /** @type {import("../../types/data.js").Risk} */ (rks.get(t.id)); return `${r.severity || "low"} risk, ${r.status || "open"}: ${r.text}${r.mitigation ? `\nmitigation: ${r.mitigation}` : ""}`; }
  if (t.type === "requirement") return /** @type {import("../../types/data.js").Requirement} */ (reqs.get(t.id)).text;
  if (t.type === "decision") { const d = /** @type {import("../../types/data.js").Decision} */ (decs.get(t.id)); return `${d.text}${d.rationale ? `\nwhy: ${d.rationale}` : ""}`; }
  if (t.type === "flow") { const f = /** @type {import("../../types/data.js").Flow} */ (flows.get(t.id)); return `${f.title}${f.summary ? `\n${f.summary}` : ""}\nsteps: ${f.steps.map((s) => (comp.get(s.component) || { name: s.component }).name).join(" -> ")}`; }
  if (t.type === "commit") { const k = /** @type {import("../../types/data.js").FeatureCommit} */ (commitsBySha.get(t.id)); return `${k.short} ${k.subject}`; }
  if (t.type === "step") return `a step of flow ${t.id.split(".")[0]}, on component ${stepComp.get(t.id)}`;
  return null;
}

/** Adds a message from the reader: the first of a new thread on what is open (no `thread`), or a reply to one. @param {{ text: string, ask: boolean, thread?: string }} o @returns {{ thread: string, saved: Promise<boolean> }} the thread, and whether the process has it in the reader's file */
function add({ text, ask, thread }) {
  const id = AN.newId();
  /** @type {import("../../core/annotations.cjs").Draft} */
  const m = { id, thread: thread || id, by: { type: "person", name: author() }, text, at: new Date().toISOString(), ...(ask ? { ask: true } : {}) };
  if (!thread) {
    const target = currentTarget();
    m.target = target;
    if (target) m.label = targetName(target);
  }
  drafts.push(m);
  return { thread: m.thread, saved: persist(m) };
}

/** When served: saves a message through the process, so it is in the reader's thread file at once; it stays a draft (and says so) if that fails. @param {import("../../core/annotations.cjs").Draft} m @returns {Promise<boolean>} whether it is saved */
function persist(m) {
  if (!served) return Promise.resolve(false);
  return A.views.serve.saveMessage(m).then((messages) => { SAVED = messages; forget(); save(); redraw(); return true; },
    (/** @type {Error} */ e) => { message = `Not saved to your file (${e.message}): it stays in this browser${canAsk() ? "" : ', and "Copy for Claude" still carries it'}.`; redraw(); return false; });
}

/** Whether this page can ask the reader's own assistant: it is served, and the command was found. */
const canAsk = () => !!(served && askInfo && askInfo.available);

/** After a message that asks is saved: the read-only run starts on its thread, so that asking is one action. When a run is going the message waits, and the page says so. @param {{ thread: string, saved: Promise<boolean> }} sent */
async function askWhenSaved({ thread, saved }) {
  if (!canAsk() || !(askInfo?.levels || []).some((l) => l.id === "answer") || !(await saved)) return;
  if (runUi && runUi.phase === "running") { message = "Saved. Another run is going: press Ask Claude on this thread when it ends."; redraw(); return; }
  const t = AN.threadsOf(SAVED, drafts).threads.find((x) => x.id === thread);
  if (t) await askNow(t, "answer");
}

/**
 * Starts using the process: the saved messages are the files', now and when they change.
 * @param {{ author: string, file: string, ask?: any }} info
 */
async function serveOn(info) {
  served = info;
  askInfo = info.ask || null;
  askState = info.ask || null;
  if (askInfo && askInfo.available && askState) {
    if (askState.run && askState.run.status === "running") runUi = { thread: askState.run.thread, level: askState.run.level, phase: "running", text: "" };
    else if (askState.undo) runUi = { thread: askState.undo.thread, level: "change", phase: "ended", text: "", status: "done", changed: true, undo: { run: askState.undo.run, summary: askState.undo.summary } };
  }
  await reload();
}

/** What the map holds about the piece a thread is on, for the run's text: the same lines the copy carries. @param {import("../../core/annotations.cjs").Thread} t @returns {Record<string, string>} */
function describedFor(t) {
  const target = t.root.target;
  const text = target ? describe(target) : null;
  return target && text ? { [`${target.type}:${target.id}`]: text } : {};
}

/** The reader pressed Ask Claude: the run starts at once (it can only read), its text comes by events. @param {import("../../core/annotations.cjs").Thread} t @param {string} level */
async function askNow(t, level) {
  if (runUi && runUi.phase === "running") return;
  runUi = { thread: t.id, level, phase: "running", text: "" };
  redraw();
  try { await A.views.serve.ask({ thread: t.id, level, described: describedFor(t) }); } catch (/** @type {any} */ e) { runUi = { thread: t.id, level, phase: "ended", text: "", status: "failed", error: e.message }; redraw(); }
}

/** The reader pressed a level that writes: asks the process what it would send (nothing starts), and shows the model and the size first. @param {import("../../core/annotations.cjs").Thread} t @param {string} level */
async function askPreview(t, level) {
  if (runUi && runUi.phase === "running") return;
  runUi = { thread: t.id, level, phase: "confirm", text: "" };
  redraw();
  try {
    const p = await A.views.serve.ask({ thread: t.id, level, described: describedFor(t), dry: true });
    if (runUi && runUi.thread === t.id && runUi.phase === "confirm") { runUi.plan = p; runUi.size = p.size; }
  } catch (/** @type {any} */ e) { runUi = { thread: t.id, level, phase: "ended", text: "", status: "failed", error: e.message }; }
  redraw();
}

/** The reader pressed Send: the run starts; its text comes by events. @param {import("../../core/annotations.cjs").Thread} t */
async function askSend(t) {
  if (!runUi || runUi.thread !== t.id || runUi.busy) return;
  const level = runUi.level;
  runUi.busy = true;
  try {
    await A.views.serve.ask({ thread: t.id, level, described: describedFor(t) });
    if (!runUi || runUi.phase !== "running") runUi = { thread: t.id, level, phase: "running", text: "" };  // the process may have said so, and sent words, before this answer came
  } catch (/** @type {any} */ e) { runUi = { thread: t.id, level, phase: "ended", text: "", status: "failed", error: e.message }; }
  redraw();
}

/** A run's news from the process: its text as it arrives, how it ended, an undo done. @param {any} e */
function onRun(e) {
  if (!e || typeof e !== "object") return;
  if (e.kind === "status" && e.status === "running") { runUi = { thread: e.thread, level: e.level, phase: "running", text: "" }; redraw(); return; }
  if (e.kind === "step" && runUi && runUi.phase === "running") {
    runUi.step = String(e.step || "");
    const el = document.querySelector("[data-run-step]");
    if (el) el.textContent = runUi.step; else redraw();
    return;
  }
  if (e.kind === "text" && runUi && runUi.phase === "running") {
    runUi.text += String(e.delta || "");
    const el = document.querySelector("[data-run-text]"); // the text grows in place: the whole list is not drawn again for each word
    if (el) { el.textContent = runUi.text; el.scrollTop = el.scrollHeight; } else redraw();
    return;
  }
  if (e.kind === "end") {
    runUi = { thread: e.thread, level: e.level, phase: "ended", text: runUi && runUi.thread === e.thread ? runUi.text : "", status: e.status, error: e.error, changed: !!e.changed, undo: e.undo || null };
    void reload();
    redraw();
    return;
  }
  if (e.kind === "undone" && runUi) { runUi.undo = null; runUi.changed = false; runUi.error = "Undone: the map's file is as it was. Reload to see it."; redraw(); }
}

/** @param {() => Promise<unknown>} call */
async function runAction(call) {
  try { await call(); } catch (/** @type {any} */ e) { if (runUi) { runUi.error = e.message; redraw(); } }
}

/** What Ask Claude shows under a thread that waits for the reader's own assistant: Ask Claude (it answers at once) and Answer and change the map (it shows what it would send first), then the run going, or how it ended. @param {import("../../core/annotations.cjs").Thread} t @returns {HTMLElement | null} */
function askRow(t) {
  if (!served || !askInfo || !askInfo.available) return null;
  const waiting = AN.stateOf(t);
  const mineWaiting = waiting.kind === "waiting" && AN.sameName(waiting.by, author());
  const own = runUi && runUi.thread === t.id ? runUi : null;
  if (!own && !mineWaiting) return null;
  const busy = !!runUi && runUi.phase === "running";
  if (!own) {
    const tip = (/** @type {string} */ id) => { const l = (askInfo?.levels || []).find((x) => x.id === id); return l ? `${l.model ? `model ${l.model}` : "the command's own model"}; may use ${l.tools.join(", ")}; at most $${l.usd} and ${l.minutes} min` : ""; };
    const has = (/** @type {string} */ id) => (askInfo?.levels || []).some((x) => x.id === id);
    return h("div", { class: "askrow" },
      has("answer") ? h("button", { class: "btn", disabled: busy, "data-level": "answer", title: tip("answer"), onclick: () => void askNow(t, "answer"), text: "Ask Claude" }) : null,
      has("change") ? h("button", { class: "btn", disabled: busy, "data-level": "change", title: tip("change"), onclick: () => void askPreview(t, "change"), text: LEVEL_NAME.change }) : null);
  }
  const lvl = LEVEL_NAME[/** @type {"quick"} */ (own.level)] || own.level;
  if (own.phase === "confirm") {
    const p = own.plan;
    return h("div", { class: "runbox" },
      h("div", { class: "note", text: p ? `${lvl}: ${p.model ? `model ${p.model}` : "the command's own model"}, ${p.size.toLocaleString("en")} characters, ${p.tools.length ? `may use ${p.tools.join(", ")}` : "no tools, no repository"}, at most $${p.usd} and ${p.minutes} min.` : "Asking what would be sent…" }),
      h("div", { class: "row" },
        h("button", { class: "btn primary", id: "ask-send", disabled: !p || !!own.busy, onclick: () => void askSend(t), text: "Send" }),
        h("button", { class: "btn", onclick: () => { runUi = null; redraw(); }, text: "Cancel" })));
  }
  if (own.phase === "running") {
    return h("div", { class: "runbox", role: "status" },
      h("div", { class: "row" }, h("span", { class: "tag warn", text: `${lvl}: Claude is answering…` }), h("button", { class: "btn", id: "ask-stop", onclick: () => void runAction(() => A.views.serve.stop()), text: "Stop" })),
      h("div", { class: "runstep note", "data-run-step": "", text: own.step || "Starting…" }),
      h("pre", { class: "runtext", "data-run-text": "", text: own.text }));
  }
  const ok = own.status === "done";
  return h("div", { class: "runbox", role: "status" },
    h("div", { class: "row" }, own.error && !ok ? h("span", { class: "tag warn", text: own.error }) : h("span", { class: "tag ok", text: `${lvl}: answered` }),
      h("button", { class: "icon-btn", "aria-label": "Close this", title: "Close", onclick: () => { runUi = null; redraw(); }, text: "✕" })),
    own.changed && own.undo ? h("div", { class: "note" }, `The map changed: ${own.undo.summary}. `,
      h("button", { class: "btn", id: "ask-reload", onclick: () => location.reload(), text: "Reload to see it" }),
      h("button", { class: "btn", id: "ask-undo", onclick: () => void runAction(() => A.views.serve.undo(own.undo ? own.undo.run : "")), text: "Undo" })) : null,
    own.error && ok ? h("div", { class: "note", text: own.error }) : null);
}

/** Reads the thread files again (the process says one changed), and keeps the drafts the files do not hold. */
async function reload() {
  if (!served) return;
  try { SAVED = await A.views.serve.threads(); } catch (_) { return; }  // the process is gone or busy: what is drawn stays, the next change tries again
  const before = drafts.length;
  forget();
  if (drafts.length !== before) save();
  redraw();
}

/** Adds the note in the box (asked of Claude or only a comment), or saves the edit. @param {boolean} ask */
function commit(ask) {
  const text = draft.trim();
  if (!text) return;
  /** @type {{ thread: string, saved: Promise<boolean> } | null} */
  let sent = null;
  if (editing) {
    const m = drafts.find((x) => x.id === editing);
    if (m) { m.text = text; delete m.copiedAt; }
  } else sent = add({ text, ask });
  draft = ""; editing = null; message = ""; manual = null; wantFocus = true;
  save(); redraw();
  if (sent && ask) void askWhenSaved(sent);
}

/** Adds the reply in a thread's box. @param {string} thread @param {boolean} ask */
function reply(thread, ask) {
  const text = replyDraft.trim();
  if (!text) return;
  const sent = add({ text, ask, thread });
  replyDraft = ""; replying = null; message = ""; manual = null;
  save(); redraw();
  if (ask) void askWhenSaved(sent);
}

/** Deletes a draft; the first message of a thread that was never saved takes the thread's other drafts with it. @param {string} id */
function remove(id) {
  const m = drafts.find((x) => x.id === id);
  if (!m) return;
  drafts = drafts.filter((x) => x.id !== id && !(m.thread === id && x.thread === id));
  if (editing === id) { editing = null; draft = ""; }
  save(); redraw();
}

/** Puts the text on the clipboard; where the browser refuses, selects it for the reader to copy by hand. @param {string} text @returns {Promise<boolean>} whether it is on the clipboard */
async function toClipboard(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (_) { /* a page opened from disk may not be allowed: try the older way */ }
  const t = h("textarea", { style: "position:fixed;opacity:0", "aria-hidden": "true" });
  t.value = text;
  document.body.append(t);
  t.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch (_) { ok = false; }
  t.remove();
  return ok;
}

/** @param {number} n @param {string} one @param {string} many */
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** @param {boolean} again @returns {{ list: import("../../core/annotations.cjs").Thread[], pending: import("../../core/annotations.cjs").Draft[] }} what a copy would carry */
function toCarry(again) {
  const { threads, pending } = AN.threadsOf(SAVED, drafts);
  // served: the messages are saved when they are written, so what there is to carry is what waits for the reader's assistant (nothing is "new" in the browser)
  const list = AN.toCopy(threads, pending, author(), again || served !== null);
  const ids = new Set(list.map((t) => t.id));
  return { list, pending: pending.filter((d) => ids.has(d.thread)) };
}

/** @param {boolean} again every thread with something the assistant has not answered, or only the ones with new messages */
async function copy(again) {
  const { list, pending } = toCarry(again);
  if (!list.length) return;
  const text = AN.buildPrompt({ title: M.feature.title, source: SOURCE, author: author(), now: new Date().toISOString(), threads: list, pending, describe });
  if (text.length > AN.MAX_CHARS) {
    message = `That is ${text.length.toLocaleString("en")} characters, more than ${AN.MAX_CHARS.toLocaleString("en")}: hide the threads that were handled, or delete some drafts, and copy again.`;
    manual = null; redraw(); return;
  }
  const ok = await toClipboard(text);
  const now = new Date().toISOString();
  for (const d of pending) { const own = drafts.find((x) => x.id === d.id); if (own) own.copiedAt = now; }
  save();
  manual = ok ? null : text;
  message = ok ? `Copied ${count(list.length, "thread", "threads")}. Paste them into Claude; when it says it has rebuilt the map, reload this page.` : "The browser would not copy: the text is selected below. Press Ctrl+C.";
  redraw();
}

/** @param {HTMLTextAreaElement} box @param {() => void} ask @param {() => void} comment */
function keysOf(box, ask, comment) {
  box.addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter" || !(ev.ctrlKey || ev.metaKey)) return;
    ev.preventDefault();
    if (ev.shiftKey) comment(); else ask();
  });
}

/** @param {import("../../core/annotations.cjs").Message} m @returns {string} */
const whoText = (m) => (m.by.type === "assistant" ? `${m.by.name}${m.by.for ? `, for ${m.by.for}` : ""}` : m.by.name);

/** The kinds of the map that an answer may lead to: what the details panel can show. */
const LINKED = new Set(["component", "requirement", "question", "risk", "decision", "flow"]);

/** An id an assistant wrote in backticks, when it names a piece of this map: a control that selects it (its name, the id in the tooltip); null leaves it as code. @param {string} code @returns {HTMLElement | null} */
function idLink(code) {
  const id = code.trim(), kind = kindOf(id);
  if (!kind || !LINKED.has(kind)) return null;
  return h("button", { class: "tag goes idlink", title: `${id}: ${targetName({ type: kind, id })}`, onclick: () => A.actions.select(kind, id), text: kind === "component" ? targetName({ type: kind, id }) : id });
}

/** One message of a thread. @param {import("../../core/annotations.cjs").Message} m @param {boolean} root @returns {HTMLElement} */
function messageEl(m, root) {
  const mine = drafts.find((d) => d.id === m.id);
  const kind = root ? "note" : "message";
  const meta = h("div", { class: "msgmeta" },
    h("span", { class: "who", text: whoText(m) }),
    m.at ? h("span", { class: "when", title: m.at, text: fmtDate(m.at) }) : null,
    m.ask ? h("span", { class: "tag", text: "asked Claude" }) : null,
    m.level === "quick" ? h("span", { class: "tag", title: "Quick has no tools and no repository: it answered from the thread and what the map holds about the piece", text: "answered without looking at the code" }) : null,
    m.changed === true ? h("span", { class: "tag ok", text: "changed the map" }) : m.changed === false ? h("span", { class: "tag", text: "no change" }) : null,
    mine ? h("span", { class: "tag", text: "not saved" }) : null,
    mine && mine.copiedAt ? h("span", { class: "tag ok", text: "copied" }) : null,
    mine ? h("span", { class: "msgacts" },
      h("button", { class: "icon-btn", "aria-label": `Edit this ${kind}`, title: "Edit", onclick: () => { editing = m.id; draft = m.text; wantFocus = true; redraw(); }, text: "✎" }),
      h("button", { class: "icon-btn", "aria-label": `Delete this ${kind}`, title: "Delete", onclick: () => remove(m.id), text: "✕" })) : null);
  const body = m.by.type === "assistant" ? h("div", { class: "md notemd" }, ...A.views.detail.markdown(m.text, idLink)) : h("div", { class: "txt notetext", text: m.text });
  return h("div", { class: `msg ${m.by.type}`, "data-msg": m.id }, meta, body);
}

/** One thread as a card. @param {import("../../core/annotations.cjs").Thread} t @returns {HTMLElement} */
function threadCard(t) {
  const target = t.root.target || null;
  const gone = !!target && kindOf(target.id) !== target.type;
  const st = AN.stateOf(t);
  const mine = AN.sameName(st.kind === "waiting" ? st.by : "", author());
  const isHidden = hidden.has(t.id);
  const box = h("textarea", { class: "replybox", rows: "2", placeholder: "Reply. Ctrl+Enter asks Claude, Ctrl+Shift+Enter leaves a comment.", "aria-label": "Reply in this thread",
    oninput: (/** @type {any} */ ev) => { replyDraft = ev.target.value; } });
  box.value = replyDraft;
  keysOf(box, () => reply(t.id, true), () => reply(t.id, false));
  if (wantReplyFocus === t.id) { wantReplyFocus = null; queueMicrotask(() => { box.focus(); box.setSelectionRange(box.value.length, box.value.length); }); }
  return h("div", { class: `card notecard thread${isHidden ? " hid" : ""}`, "data-note": t.id },
    h("div", { class: "row" },
      h("div", { class: "chiprow notetags" },
        target && !gone ? h("button", { class: "tag goes", title: "Go to it", onclick: () => A.actions.select(target.type, target.id), text: trunc(targetName(target), 36) })
          : h("span", { class: "tag", text: target ? `${trunc(t.root.label || target.id, 30)} (not in the map now)` : "whole map" }),
        st.kind === "waiting" ? h("span", { class: "tag warn", text: mine ? "waiting for Claude" : `waiting for ${st.by}'s Claude` }) : st.kind === "answered" ? h("span", { class: "tag ok", text: "answered" }) : null),
      h("button", { class: "icon-btn", "aria-label": isHidden ? "Show this thread again" : "Hide this thread", title: isHidden ? "Show again" : "Hide: it stays in the files, only your list changes",
        onclick: () => { if (isHidden) hidden.delete(t.id); else hidden.add(t.id); save(); redraw(); }, text: isHidden ? "↺" : "▴" })),
    h("div", { class: "msgs" }, ...t.messages.map((m, i) => messageEl(m, i === 0))),
    askRow(t),
    replying === t.id ? h("div", { class: "replyarea" }, box,
      h("div", { class: "row" },
        h("button", { class: "btn primary", onclick: () => reply(t.id, true), text: "Add and ask Claude" }),
        h("button", { class: "btn", onclick: () => reply(t.id, false), text: "Add comment" }),
        h("button", { class: "btn", onclick: () => { replying = null; replyDraft = ""; redraw(); }, text: "Cancel" })))
      : h("button", { class: "btn replybtn", onclick: () => { replying = t.id; replyDraft = ""; wantReplyFocus = t.id; redraw(); }, text: "Reply" }));
}

/** The list the rail opens. @returns {HTMLElement[]} */
function panel() {
  const { threads } = AN.threadsOf(SAVED, drafts);
  const last = (/** @type {import("../../core/annotations.cjs").Thread} */ t) => t.messages[t.messages.length - 1].at;
  const sorted = [...threads].sort((a, b) => (last(a) < last(b) ? 1 : last(a) > last(b) ? -1 : 0));
  const shown = sorted.filter((t) => showHidden || !hidden.has(t.id));
  const hiddenCount = sorted.filter((t) => hidden.has(t.id)).length;
  const copyNew = toCarry(false).list.length, copyAgain = toCarry(true).list.length;
  const pendingIds = new Set(drafts.map((d) => d.thread));
  const answered = sorted.filter((t) => !hidden.has(t.id) && AN.stateOf(t).kind === "answered" && !pendingIds.has(t.id));
  const target = currentTarget();
  onLabel = h("span", { class: "on", text: targetName(target) });
  const box = h("textarea", { id: "note-box", rows: "3", placeholder: "What do you think about this? Ctrl+Enter asks Claude, Ctrl+Shift+Enter leaves a comment.", "aria-label": "Write a note",
    oninput: (/** @type {any} */ ev) => { draft = ev.target.value; } });
  box.value = draft;
  keysOf(box, () => commit(true), () => commit(false));
  /** @type {HTMLElement[]} */
  const out = [
    h("div", { class: "note", text: canAsk() ? "Write down what you notice as you read, and ask Claude about it or leave a comment for the people who read this map. Claude answers here, as you watch." : "Write down what you notice as you read, and ask Claude about it or leave a comment for the people who read this map. Copy the threads that have something new to Claude: it saves your messages, answers them, and changes the map's file when you ask. Then reload." }),
    h("div", { class: "notebox" },
      h("div", { class: "row" }, editing ? h("span", { class: "tag warn", text: "editing" }) : "On: ", editing ? "" : onLabel),
      box,
      h("div", { class: "row" },
        h("button", { class: "btn primary", id: "note-ask", onclick: () => commit(true), text: editing ? "Save" : "Add and ask Claude" }),
        editing ? null : h("button", { class: "btn", id: "note-comment", onclick: () => commit(false), text: "Add comment" }),
        editing ? h("button", { class: "btn", onclick: () => { draft = ""; editing = null; redraw(); }, text: "Cancel" }) : null)),
    h("div", { class: "noteacts" },
      canAsk() ? null : h("button", { class: "btn primary", id: "note-copy", disabled: !copyNew, onclick: () => void copy(false),
        text: copyNew ? `Copy ${count(copyNew, "thread", "threads")} for Claude` : "Nothing new to copy" }),
      !canAsk() && copyAgain > copyNew ? h("button", { class: "btn", id: "note-again", onclick: () => void copy(true), text: "Copy all again" }) : null,
      answered.length ? h("button", { class: "btn", id: "note-hide", onclick: () => { for (const t of answered) hidden.add(t.id); save(); message = ""; manual = null; redraw(); }, text: `Hide ${count(answered.length, "answered thread", "answered threads")}` }) : null,
      hiddenCount ? h("button", { class: "btn", id: "note-showhidden", onclick: () => { showHidden = !showHidden; redraw(); }, text: showHidden ? "Hide the hidden again" : `Show hidden (${hiddenCount})` }) : null),
  ];
  if (served && askInfo && !askInfo.available && askInfo.why) out.push(h("div", { class: "note", text: askInfo.why }));
  if (message) out.push(h("div", { class: "note notemsg", role: "status", text: message }));
  if (manual) {
    const t = h("textarea", { class: "notemanual", readonly: true, rows: "6", "aria-label": "The text to copy" });
    t.value = manual;
    out.push(t);
    queueMicrotask(() => { t.focus(); t.select(); });
  }
  out.push(h("div", { class: "sect", text: `Notes (${count(shown.length, "thread", "threads")})` }));
  if (!shown.length) out.push(h("div", { class: "empty", text: "No notes yet. Select something and write one." }));
  for (const t of shown) out.push(threadCard(t));
  if (wantFocus) { wantFocus = false; queueMicrotask(() => { box.focus(); box.setSelectionRange(box.value.length, box.value.length); }); }
  return out;
}

/** The reader's name, in Settings. @returns {HTMLElement} */
function settingsSection() {
  if (served) return h("div", {}, h("div", { class: "row", text: `Your name: ${served.author}` }), h("div", { class: "note", text: `This page is served by mapo serve: your messages are saved as you write them, in ${served.file}, under this name (start it with --author to change it).` }));
  const file = `${(SOURCE.threadsDir || `.mapo/features/${SOURCE.id}/threads`).replace(/\/+$/, "")}/${AN.slug(author())}.json`;
  const input = /** @type {HTMLInputElement} */ (h("input", { type: "text", "aria-label": "Your name for notes", placeholder: M.author || "reader", maxlength: "60" }));
  input.value = authorChoice;
  input.addEventListener("change", () => { authorChoice = input.value.trim(); save(); redraw(); if (S.settings) A.views.settings.fill(); });
  return h("div", {},
    h("label", { class: "row" }, "Your name", input),
    h("div", { class: "note", text: `Your messages are written under this name, in ${file}. It is a label, not a login.` }));
}

/** Opens the list with the cursor in the box (the details card's button and the n key). */
function open() {
  appState.set({ tab: "notes", flyout: true });
  wantFocus = true;
  redraw();
}

// what the next note would be about follows the selection, without drawing the box again (the reader may be in the middle of a sentence)
appState.subscribe((changed) => { if (changed.includes("sel") && onLabel && onLabel.isConnected) onLabel.textContent = targetName(currentTarget()); });

A.views.notes = { panel, open, settingsSection, serveOn, reload, onRun, count: () => AN.threadsOf(SAVED, drafts).threads.filter((t) => !hidden.has(t.id)).length };
})();
