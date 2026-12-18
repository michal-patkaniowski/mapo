/**
 * The page's side of `mapo serve` (lib/services/serve.mjs). A page opened from disk finds no process and shows nothing of this. A page served
 * by one is at http://127.0.0.1:<port>/?t=<token>: it asks the process who the reader is, saves each message through it into the reader's own
 * thread file, and reads the thread files again whenever the process says one changed (a colleague's pull, an answer from the reader's assistant).
 * The rules about messages stay in core/annotations.cjs; this only moves them. It never sends anything anywhere but its own address.
 */
(() => {
"use strict";
const A = window.MapoApp;
const AN = window.MapoAnnotations;

/** the secret in the address the process opened; a page from disk, or from anywhere else, has none and asks nothing */
const token = location.protocol === "http:" && ["127.0.0.1", "localhost"].includes(location.hostname) ? new URLSearchParams(location.search).get("t") : null;
/** @type {{ author: string, file: string, ask?: any } | null} */
let info = null;
/** @type {EventSource | null} */
let events = null;

/**
 * @param {string} path
 * @param {RequestInit} [init]
 * @returns {Promise<any>}
 */
async function call(path, init = {}) {
  const r = await fetch(path, { ...init, headers: { ...(init.headers || {}), "X-Mapo-Token": token || "" }, cache: "no-store" });
  /** @type {any} */
  let body = null;
  try { body = await r.json(); } catch (_) { /* no body */ }
  if (!r.ok) throw new Error((body && body.error) || `the process answered ${r.status}`);
  return body;
}

/** @returns {Promise<import("../../core/annotations.cjs").Message[]>} every saved message, of every author */
async function threads() {
  const { files } = await call("/api/threads");
  return AN.combine(files);
}

/**
 * Saves one message of the reader's into one of their thread files (private: only theirs, never committed; shared: the team's); resolves to every saved message after it.
 * @param {import("../../core/annotations.cjs").Draft} m
 * @param {"private" | "shared"} scope
 * @returns {Promise<import("../../core/annotations.cjs").Message[]>}
 */
async function saveMessage(m, scope) {
  const { files } = await call("/api/message", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: AN.forFile(m), scope }) });
  return AN.combine(files);
}

/** @param {string} path @param {object} body @returns {Promise<any>} */
const post = (path, body) => call(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
/** Asks the process for a run (`dry`: only what it would send). @param {{ thread: string, level: string, described: Record<string, string>, dry?: boolean }} o */
const ask = (o) => post("/api/ask", o);
const stop = () => post("/api/stop", {});
/** @param {string} run */
const undo = (run) => post("/api/undo", { run });
/** The reader's own message, or their part of a thread, gone from their files. @param {{ id?: string, thread?: string }} o @returns {Promise<import("../../core/annotations.cjs").Message[]>} */
const remove = async (o) => AN.combine((await post("/api/delete", o)).files);
/** The thread's private messages into the shared file. @param {string} thread @returns {Promise<import("../../core/annotations.cjs").Message[]>} */
const share = async (thread) => AN.combine((await post("/api/share", { thread })).files);
/** Whether there is a git repository to sync with, and something to share. @returns {Promise<{ available: boolean, pending: boolean }>} */
const syncState = () => call("/api/sync");
/** What `mapo sync` does, for this map and reader. @returns {Promise<{ lines: string[] }>} */
const syncNow = () => post("/api/sync", {});

/** Looks for the process; when it answers, the notes use it. */
async function start() {
  if (!token) return;
  try {
    const hello = await call("/api/hello");
    if (!hello || hello.mapo !== 1) return;
    info = { author: hello.author, file: hello.file, ask: hello.ask };
  } catch (_) { return; }  // no process behind this address: the page works as it does from disk
  await A.views.notes.serveOn(info);
  events = new EventSource(`/api/events?t=${encodeURIComponent(token)}`);
  events.addEventListener("threads", () => { void A.views.notes.reload(); });
  events.addEventListener("open", () => { void A.views.notes.reload(); });   // what changed between the first read and this connection (or while it was dropped) is read now
  events.addEventListener("run", (/** @type {MessageEvent} */ ev) => { try { A.views.notes.onRun(JSON.parse(ev.data)); } catch (_) { /* a line that is not JSON is not ours */ } });
}

A.views.serve = { start, threads, saveMessage, ask, stop, undo, remove, share, syncState, syncNow, get info() { return info; } };
})();
