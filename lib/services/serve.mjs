// `mapo serve`: the rules of the local process, apart from the sockets (lib/adapters/server.mjs moves the bytes). A request comes in as plain
// data and a response goes out as plain data, so every rule below is tried without a network.
//
// The process is a door on the reader's machine that any web page the reader has open can knock on, so the door has locks, in this order:
//   Host     must be this process's own address and port (a name rebound to 127.0.0.1 carries another Host)
//   Origin   when there is one, must be its own (a page on another site carries its own)
//   token    a random text made at start and given only in the address the browser is opened at; every call carries it
//   path     only the fixed routes below; no file of the disk is served by a path, and no path comes from a message
// What it writes: the reader's own `threads/<author>.json` (shared) and `threads/<author>.private.json` (never committed, never embedded), merged by message id, and the built page;
// on the reader's click it also runs what `mapo sync` runs. Nothing else.
import crypto from "node:crypto";
import path from "node:path";
import { readMessage, slug } from "../../core/annotations.cjs";
import { createAsk } from "./ask.mjs";
import { ensurePrivateIgnored, syncState, syncThreads } from "./sync.mjs";

/** The most a call may carry, in bytes: a note is a few lines. */
export const MAX_BODY = 256 * 1024;
/** The longest message the process saves, in characters (the copy to an assistant has its own, smaller limit on a whole text). */
export const MAX_MESSAGE = 20000;

/** @typedef {import("../../types/index.js").ServeRequest} ServeRequest */
/** @typedef {import("../../types/index.js").ServeResponse} ServeResponse */

/** @param {string} text @param {number} [status] @param {string} [note] @returns {ServeResponse} */
const fail = (text, status, note) => ({ status: status ?? 400, type: "application/json", body: JSON.stringify({ error: text }), ...(note ? { note } : {}) });
/** @param {unknown} value @param {string} [note] @returns {ServeResponse} */
const ok = (value, note) => ({ status: 200, type: "application/json", body: JSON.stringify(value), ...(note ? { note } : {}) });

/**
 * @param {string} given
 * @param {string} token
 * @returns {boolean}
 */
function sameToken(given, token) {
  const a = Buffer.from(given), b = Buffer.from(token);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * @param {import("../../types/index.js").Ports} ports
 * @param {{ id: string, author: string, token: string, page: () => string, assistant?: import("../../types/index.js").Assistant | null, source?: import("../../core/annotations.cjs").Source, title?: string, check?: () => string[], now?: () => string }} options
 *   id: the feature served; author: the name the reader's messages are written under (fixed at start, not taken from a call);
 *   assistant, source, title, check: what Ask Claude needs (lib/services/ask.mjs); without `source` there is none; check: the problems validate finds in the map
 *   token: the secret of this run; page: the built page, made when it is asked for, so a reload shows the map as it is now
 * @returns {import("../../types/index.js").ServeApi}
 */
export function createServe(ports, { id, author, token, page, assistant = null, source, title = "", check = () => [], now }) {
  const dir = ports.featurePaths(id).threads;
  const fileName = `${slug(author)}.json`;
  const mine = path.join(dir, fileName);
  const privateName = `${slug(author)}.private.json`;
  const minePrivate = path.join(dir, privateName);
  const PATHS = { shared: mine, private: minePrivate };
  const NAMES = { shared: fileName, private: privateName };
  /** @type {Set<(name: string, data: unknown) => void>} */
  const listeners = new Set();
  /** @param {string} name @param {unknown} data */
  const emit = (name, data) => { for (const l of listeners) l(name, data); };

  /** The thread files as the page reads them. @returns {{ name: string, author: string, messages: import("../../core/annotations.cjs").Message[] }[]} */
  function files() {
    return ports.fs.list(dir).filter((n) => n.endsWith(".json")).flatMap((name) => {
      let data;
      try { data = ports.fs.readJson(path.join(dir, name)); } catch (_) { return []; } // a file that is half-written or broken is left out, not an error for the page
      /** @type {import("../../core/annotations.cjs").Message[]} */
      const messages = [];
      const isPrivate = name.endsWith(".private.json");
      for (const m of Array.isArray(data?.messages) ? data.messages : []) { const r = readMessage(m); if (r) messages.push(isPrivate ? { ...r, private: true } : r); }
      return [{ name, author: typeof data?.author === "string" ? data.author : "", messages }];
    });
  }

  /** What changes when a thread file does: the page asks for the files again when this differs. @returns {string} */
  const snapshot = () => ports.hash(ports.fs.list(dir).filter((n) => n.endsWith(".json")).map((n) => `${n}\n${ports.fs.readText(path.join(dir, n))}`).join("\0"));

  /** One of the reader's own files, read; an error when it is there and is not a thread file (it is then never overwritten). @param {"shared" | "private"} scope @returns {{ error: string, status: number } | { file: { author: string, messages: unknown[] } }} */
  function loadOwn(scope) {
    /** @type {{ author: string, messages: unknown[] }} */
    let file = { author, messages: [] };
    if (ports.fs.exists(PATHS[scope])) {
      try { file = ports.fs.readJson(PATHS[scope]); } catch (_) { return { error: `threads/${NAMES[scope]} is not valid JSON: it was left as it is; fix it or take it out of the way`, status: 409 }; }
      if (!Array.isArray(file?.messages)) return { error: `threads/${NAMES[scope]} has no list of messages: it was left as it is`, status: 409 };
    }
    return { file };
  }
  /** @param {"shared" | "private"} scope @param {{ author: string, messages: unknown[] }} file @param {unknown[]} messages */
  function storeOwn(scope, file, messages) {
    if (scope === "private") ensurePrivateIgnored(ports);   // git is told, in this clone, never to look at it
    ports.fs.writeJson(PATHS[scope], { ...file, author: file.author || author, messages });
  }

  /** Whether the reader's own private file holds a message: a thread that starts there stays private. @param {string} id @returns {boolean} */
  function privateHas(id) {
    const r = loadOwn("private");
    return !("error" in r) && r.file.messages.some((x) => /** @type {{ id?: unknown }} */ (x)?.id === id);
  }

  /**
   * Adds a message to one of the reader's own files, merged by id: one that is there is kept as it is. A file somebody made that is not a thread file is never overwritten.
   * @param {Record<string, unknown>} message
   * @param {"shared" | "private"} [scope]
   * @returns {{ error: string, status: number } | { had: boolean }}
   */
  function appendMine(message, scope = "shared") {
    const loaded = loadOwn(scope);
    if ("error" in loaded) return loaded;
    const had = loaded.file.messages.some((x) => /** @type {{ id?: unknown }} */ (x)?.id === message.id);
    if (!had) storeOwn(scope, loaded.file, [...loaded.file.messages, message]);
    return { had };
  }

  /** @param {string} body @returns {ServeResponse} */
  function saveMessage(body) {
    let data;
    try { data = JSON.parse(body); } catch (_) { return fail("the body is not JSON"); }
    const m = readMessage(data?.message);
    if (!m) return fail("not a message: it needs an id and a text");
    if (m.by.type !== "person") return fail("only a person's message is saved by the page; an assistant's answer is written by the assistant");
    if (m.text.length > MAX_MESSAGE) return fail(`the message is longer than ${MAX_MESSAGE} characters`, 413);
    // the name is the reader's, as this process started; a call cannot write under another name, and nothing in the message makes a path
    const saved = { ...m, by: { type: /** @type {const} */ ("person"), name: author }, at: m.at || new Date().toISOString() };
    const { copiedAt: _drop, ...clean } = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (saved)); // browser-only fields stay in the browser
    // a conversation with the reader's own assistant is private, a comment is shared, and a thread that began private stays so
    const scope = data?.scope === "private" || privateHas(m.thread) ? "private" : "shared";
    const r = appendMine(clean, scope);
    if ("error" in r) return fail(r.error, r.status);
    return ok({ saved: true, already: r.had, files: files() }, r.had ? undefined : `saved ${saved.id} to threads/${NAMES[scope]}`);
  }

  /** The reader's own messages of a thread, or one message, gone from their files (not a colleague's); refused while a run works on that thread. @param {string} body @returns {ServeResponse} */
  function deleteMine(body) {
    let data;
    try { data = JSON.parse(body); } catch (_) { return fail("the body is not JSON"); }
    const id = typeof data?.id === "string" ? data.id : "", thread = typeof data?.thread === "string" ? data.thread : "";
    if (!id && !thread) return fail("say which message or thread");
    /** @type {Record<"shared" | "private", { author: string, messages: any[] }>} */
    const loaded = { shared: { author, messages: [] }, private: { author, messages: [] } };
    for (const scope of /** @type {const} */ (["shared", "private"])) { const r = loadOwn(scope); if ("error" in r) return fail(r.error, r.status); loaded[scope] = /** @type {any} */ (r.file); }
    const all = [...loaded.shared.messages, ...loaded.private.messages];
    const target = id ? all.find((x) => x?.id === id) : null;
    if (id && !target) return fail("no such message of yours", 404);
    const threadId = thread || target.thread || target.id;
    // the first message of a thread takes the rest of the reader's part of it with it
    const wholeThread = !!thread || target.id === threadId;
    if (asking && asking.runningThread() === threadId) return fail("a run is going on this thread: stop it first", 409);
    let removed = 0;
    for (const scope of /** @type {const} */ (["shared", "private"])) {
      const keep = loaded[scope].messages.filter((x) => !(wholeThread ? (x?.thread || x?.id) === threadId : x?.id === id));
      if (keep.length !== loaded[scope].messages.length) { removed += loaded[scope].messages.length - keep.length; storeOwn(scope, loaded[scope], keep); }
    }
    return ok({ deleted: removed, files: files() }, `deleted ${removed} message(s)`);
  }

  /** Moves the private messages of a thread into the shared file: the reader's act, and the only way a private message becomes shared. @param {string} body @returns {ServeResponse} */
  function shareMine(body) {
    let data;
    try { data = JSON.parse(body); } catch (_) { return fail("the body is not JSON"); }
    if (typeof data?.thread !== "string" || !data.thread) return fail("say which thread");
    const priv = loadOwn("private"), shared = loadOwn("shared");
    if ("error" in priv) return fail(priv.error, priv.status);
    if ("error" in shared) return fail(shared.error, shared.status);
    if (asking && asking.runningThread() === data.thread) return fail("a run is going on this thread: wait for it", 409);
    const moving = priv.file.messages.filter((x) => /** @type {any} */ (x)?.thread === data.thread || /** @type {any} */ (x)?.id === data.thread);
    if (!moving.length) return fail("nothing private in that thread", 404);
    const have = new Set(shared.file.messages.map((x) => /** @type {any} */ (x)?.id));
    storeOwn("shared", shared.file, [...shared.file.messages, ...moving.filter((x) => !have.has(/** @type {any} */ (x)?.id))]);
    storeOwn("private", priv.file, priv.file.messages.filter((x) => !moving.includes(x)));
    return ok({ shared: moving.length, files: files() }, `shared ${moving.length} message(s) in threads/${fileName}`);
  }

  /** @returns {ServeResponse} what `mapo sync` would say, done: the reader's thread file committed, the others' pulled, pushed */
  function syncNow() {
    try { return ok({ lines: syncThreads(ports, { ids: [id], author }) }, "sync"); } catch (e) { return fail(/** @type {Error} */ (e).message, 409); }
  }

  const asking = source ? createAsk(ports, {
    id, author, title, source, assistant, files: () => files(), check, emit, ...(now ? { now } : {}),
    append: (message) => { const r = appendMine(message, "private"); return "error" in r ? r.error : null; },   // the assistant's answer is the reader's own
  }) : null;
  /** @param {{ status: number, body: unknown } | null} r @returns {ServeResponse} */
  const viaAsk = (r) => (r ? { status: r.status, type: "application/json", body: JSON.stringify(r.body) } : fail("no assistant", 503));

  /** @param {ServeRequest} req @param {number} port @returns {ServeResponse} */
  function handle(req, port) {
    const own = [`127.0.0.1:${port}`, `localhost:${port}`];
    if (!own.includes(String(req.headers.host ?? "").toLowerCase())) return fail("not this address", 421);
    const origin = req.headers.origin;
    if (origin !== undefined && !own.some((o) => origin === `http://${o}`)) return fail("not from this page", 403);
    if (req.method !== "GET" && req.method !== "POST") return fail("method not allowed", 405);
    let url;
    try { url = new URL(req.url, `http://${own[0]}`); } catch (_) { return fail("bad address", 400); }
    const given = req.headers["x-mapo-token"] ?? url.searchParams.get("t") ?? "";
    if (!sameToken(given, token)) return fail("no token, or not the right one: use the address `mapo serve` printed", 401);

    const route = `${req.method} ${url.pathname}`;
    if (route === "GET /") return { status: 200, type: "text/html; charset=utf-8", body: page(), headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" } };
    if (route === "GET /api/hello") return ok({ mapo: 1, feature: id, author, file: `threads/${fileName}`, ask: asking ? asking.info() : { available: false, why: "this process was started without an assistant" } });
    if (route === "GET /api/threads") return ok({ files: files() });
    if (route === "GET /api/sync") return ok(syncState(ports, { id, author }));
    if (route === "GET /api/events") return { status: 200, type: "text/event-stream", events: true };
    if (req.method === "POST" && !/^application\/json\b/i.test(req.headers["content-type"] ?? "")) return fail("send application/json", 415);
    if (route === "POST /api/message") return saveMessage(req.body);
    if (route === "POST /api/delete") return deleteMine(req.body);
    if (route === "POST /api/share") return shareMine(req.body);
    if (route === "POST /api/sync") return syncNow();
    if (route === "POST /api/ask") return viaAsk(asking ? asking.ask(req.body) : null);
    if (route === "POST /api/stop") return viaAsk(asking ? asking.stop() : null);
    if (route === "POST /api/undo") return viaAsk(asking ? asking.undo(req.body) : null);
    return fail("no such call", 404);
  }

  /** @param {(name: string, data: unknown) => void} listener @returns {() => void} */
  const subscribe = (listener) => { listeners.add(listener); return () => void listeners.delete(listener); };

  return { handle, snapshot, subscribe };
}
