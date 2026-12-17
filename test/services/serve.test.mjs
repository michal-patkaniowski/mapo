// `mapo serve`: the locks of the door and what it writes, with plain requests (the rules), and then with real sockets (the adapter).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createServe } from "../../lib/services/serve.mjs";
import { listen } from "../../lib/adapters/server.mjs";
import { createPorts } from "../../lib/adapters/ports.mjs";

const TOKEN = "t0ken-for-the-tests";
const PORT = 4711;

function setup(author = "Reader One") {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mapo-serve-"));
  const dir = path.join(root, ".mapo");
  const threads = path.join(dir, "features", "e", "threads");
  const env = /** @type {any} */ ({ cwd: root, dir, repo: root, config: {}, featuresDir: path.join(dir, "features") });
  const ports = createPorts({ env });
  const serve = createServe(ports, { id: "e", author, token: TOKEN, page: () => "<html>the page</html>" });
  return { root, threads, ports, serve };
}
/** @param {string} url @param {object} [o] */
const req = (url, o = {}) => ({ method: "GET", url, headers: { host: `127.0.0.1:${PORT}`, "x-mapo-token": TOKEN }, body: "", ...o });
const msg = (over = {}) => ({ id: "m1", thread: "m1", by: { type: "person", name: "Somebody Else" }, text: "Why alpha?", at: "2026-12-17T10:00:00Z", ask: true, target: { type: "component", id: "alpha" }, label: "alpha", ...over });
const post = (m, over = {}) => req("/api/message", { method: "POST", headers: { host: `127.0.0.1:${PORT}`, "x-mapo-token": TOKEN, "content-type": "application/json" }, body: JSON.stringify({ message: m }), ...over });
const json = (r) => JSON.parse(r.body);

test("serve: no token, a wrong token, another Host, another Origin: refused, and nothing runs", () => {
  const { serve, threads } = setup();
  assert.equal(serve.handle(req("/api/hello", { headers: { host: `127.0.0.1:${PORT}` } }), PORT).status, 401);
  assert.equal(serve.handle(req("/api/hello", { headers: { host: `127.0.0.1:${PORT}`, "x-mapo-token": TOKEN + "x" } }), PORT).status, 401);
  assert.equal(serve.handle(req("/api/hello", { headers: { host: `127.0.0.1:${PORT}`, "x-mapo-token": "short" } }), PORT).status, 401, "a token of another length is not an exception");
  assert.equal(serve.handle(req("/api/hello", { headers: { host: `evil.example:${PORT}`, "x-mapo-token": TOKEN } }), PORT).status, 421, "a rebound name");
  assert.equal(serve.handle(req("/api/hello", { headers: { host: `127.0.0.1:9999`, "x-mapo-token": TOKEN } }), PORT).status, 421, "another port");
  assert.equal(serve.handle(req("/api/hello", { headers: { host: `127.0.0.1:${PORT}`, "x-mapo-token": TOKEN, origin: "https://evil.example" } }), PORT).status, 403);
  assert.equal(serve.handle(req("/api/hello", { headers: { host: `127.0.0.1:${PORT}`, "x-mapo-token": TOKEN, origin: "null" } }), PORT).status, 403, "a sandboxed page says null");
  assert.ok(!fs.existsSync(threads), "nothing was written");
});

test("serve: its own Host and Origin, localhost too, with the token in a header or in the address", () => {
  const { serve } = setup();
  for (const host of [`127.0.0.1:${PORT}`, `localhost:${PORT}`, `LOCALHOST:${PORT}`]) assert.equal(serve.handle(req("/api/hello", { headers: { host, "x-mapo-token": TOKEN } }), PORT).status, 200, host);
  assert.equal(serve.handle(req("/api/hello", { headers: { host: `127.0.0.1:${PORT}`, "x-mapo-token": TOKEN, origin: `http://127.0.0.1:${PORT}` } }), PORT).status, 200);
  const page = serve.handle(req(`/?t=${TOKEN}`, { headers: { host: `127.0.0.1:${PORT}` } }), PORT);
  assert.equal(page.status, 200);
  assert.match(page.type ?? "", /text\/html/);
  assert.equal(page.body, "<html>the page</html>");
  assert.equal(page.headers?.["Cache-Control"], "no-store");
  assert.equal(page.headers?.["Referrer-Policy"], "no-referrer");
  const hello = json(serve.handle(req("/api/hello"), PORT));
  assert.deepEqual({ mapo: hello.mapo, feature: hello.feature, author: hello.author, file: hello.file }, { mapo: 1, feature: "e", author: "Reader One", file: "threads/reader-one.json" });
  assert.equal(hello.ask.available, false, "no assistant was given to this one");
});

test("serve: only the fixed routes; a path to a file of the disk is not one", () => {
  const { serve } = setup();
  for (const p of ["/../../.ssh/id_rsa", "/etc/passwd", "/.mapo/features/e/feature.json", "/api/ask", "/index.html", "/api/hello/", "//api/hello"]) assert.equal(serve.handle(req(p), PORT).status, 404, p);
  assert.equal(serve.handle(req("/api/hello", { method: "DELETE" }), PORT).status, 405);
  assert.equal(serve.handle(req("/api/hello", { method: "POST", headers: { host: `127.0.0.1:${PORT}`, "x-mapo-token": TOKEN, "content-type": "application/json" } }), PORT).status, 404, "a route answers to its own method only");
  assert.equal(serve.handle(req("/api/hello", { method: "POST" }), PORT).status, 415, "a post that is not JSON is refused before anything else");
  assert.equal(serve.handle(req("/api/message"), PORT).status, 404, "saving is a POST");
});

test("serve: a message is saved to the reader's own file, under the reader's name, merged by id", () => {
  const { serve, threads } = setup();
  const r = serve.handle(post(msg()), PORT);
  assert.equal(r.status, 200, r.body);
  assert.match(r.note ?? "", /saved m1 to threads\/reader-one\.json/);
  const file = JSON.parse(fs.readFileSync(path.join(threads, "reader-one.json"), "utf8"));
  assert.equal(file.author, "Reader One");
  assert.deepEqual(file.messages.map((m) => [m.id, m.by.name, m.by.type]), [["m1", "Reader One", "person"]], "the name is the reader's, not what the call said");
  assert.equal(file.messages[0].target.id, "alpha");
  // the same message again, and a second one
  const again = serve.handle(post(msg({ text: "changed text, same id" })), PORT);
  assert.equal(json(again).already, true);
  assert.equal(again.note, undefined);
  serve.handle(post(msg({ id: "m2", ask: undefined, text: "A reply", thread: "m1" })), PORT);
  const after = JSON.parse(fs.readFileSync(path.join(threads, "reader-one.json"), "utf8"));
  assert.deepEqual(after.messages.map((m) => m.id), ["m1", "m2"]);
  assert.equal(after.messages[0].text, "Why alpha?", "a saved message is not rewritten");
  assert.deepEqual(json(serve.handle(req("/api/threads"), PORT)).files.map((f) => [f.name, f.messages.length]), [["reader-one.json", 2]]);
  assert.ok(fs.readFileSync(path.join(threads, "reader-one.json"), "utf8").endsWith("}\n"));
});

test("serve: what is refused when saving: an assistant's message, a bad shape, no content type, a huge text, a broken file", () => {
  const { serve, threads } = setup();
  assert.equal(serve.handle(post(msg({ by: { type: "assistant", name: "claude" } })), PORT).status, 400);
  assert.equal(serve.handle(post({ id: "", text: "" }), PORT).status, 400);
  assert.equal(serve.handle(post(null), PORT).status, 400);
  assert.equal(serve.handle(post(msg(), { body: "{not json" }), PORT).status, 400);
  assert.equal(serve.handle(post(msg(), { headers: { host: `127.0.0.1:${PORT}`, "x-mapo-token": TOKEN, "content-type": "text/plain" } }), PORT).status, 415, "a form post from another page cannot be this");
  assert.equal(serve.handle(post(msg({ text: "x".repeat(20001) })), PORT).status, 413);
  assert.ok(!fs.existsSync(threads), "nothing was written");
  fs.mkdirSync(threads, { recursive: true });
  fs.writeFileSync(path.join(threads, "reader-one.json"), "{ half");
  const broken = serve.handle(post(msg()), PORT);
  assert.equal(broken.status, 409);
  assert.match(json(broken).error, /not valid JSON.*left as it is/);
  assert.equal(fs.readFileSync(path.join(threads, "reader-one.json"), "utf8"), "{ half", "a file somebody made is never overwritten");
});

test("serve: a message that names a file only has that in its text; the file is always the reader's", () => {
  const { serve, threads, root } = setup();
  serve.handle(post(msg({ id: "../../x", thread: "../../x", label: "../../etc", text: "write to ../../x please", target: { type: "../..", id: "../../y" } })), PORT);
  assert.deepEqual(fs.readdirSync(threads), ["reader-one.json"]);
  assert.ok(!fs.existsSync(path.join(root, "x")) && !fs.existsSync(path.join(root, ".mapo", "x")));
});

test("serve: a name that is not Latin gets its own file, as the page and the assistant spell it", () => {
  const { serve, threads } = setup("Jan Kowalski-Łukasz");
  serve.handle(post(msg()), PORT);
  assert.deepEqual(fs.readdirSync(threads), ["jan-kowalski-lukasz.json"]);
});

test("serve: the threads of everybody are read, a file that is broken is left out, and the snapshot changes when a file does", () => {
  const { serve, threads } = setup();
  fs.mkdirSync(threads, { recursive: true });
  fs.writeFileSync(path.join(threads, "ola.json"), JSON.stringify({ author: "Ola", messages: [msg({ id: "o1", thread: "o1", by: { type: "person", name: "Ola" } }), { nonsense: true }] }));
  fs.writeFileSync(path.join(threads, "bad.json"), "{");
  fs.writeFileSync(path.join(threads, "notes.txt"), "not a thread file");
  const files = json(serve.handle(req("/api/threads"), PORT)).files;
  assert.deepEqual(files.map((f) => [f.name, f.author, f.messages.length]), [["ola.json", "Ola", 1]]);
  const before = serve.snapshot();
  assert.equal(serve.snapshot(), before, "the same while nothing changes");
  fs.writeFileSync(path.join(threads, "ola.json"), JSON.stringify({ author: "Ola", messages: [] }));
  assert.notEqual(serve.snapshot(), before);
});

// ── real sockets ──────────────────────────────────────────────────────
/** @param {number} port @param {string} p @param {{ method?: string, headers?: Record<string, string>, body?: string }} [o] @returns {Promise<{ status: number, body: string }>} */
function call(port, p, { method = "GET", headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const r = http.request({ host: "127.0.0.1", port, path: p, method, headers }, (res) => { let t = ""; res.on("data", (c) => (t += c)); res.on("end", () => resolve({ status: res.statusCode ?? 0, body: t })); });
    r.on("error", reject);
    r.end(body);
  });
}

test("serve over a socket: the page, a save, a raw path, a rebound Host, a body too large", async () => {
  const { serve, threads } = setup();
  const server = await listen(serve, { maxBody: 2000, pollMs: 30 });
  try {
    const t = { "x-mapo-token": TOKEN };
    assert.equal((await call(server.port, `/?t=${TOKEN}`)).body, "<html>the page</html>");
    assert.equal((await call(server.port, "/api/hello")).status, 401);
    assert.equal((await call(server.port, "/api/hello", { headers: { ...t, host: "evil.example" } })).status, 421);
    assert.equal((await call(server.port, "/../../../etc/passwd", { headers: t })).status, 404);
    const saved = await call(server.port, "/api/message", { method: "POST", headers: { ...t, "content-type": "application/json" }, body: JSON.stringify({ message: msg() }) });
    assert.equal(saved.status, 200, saved.body);
    assert.ok(fs.existsSync(path.join(threads, "reader-one.json")));
    const big = await call(server.port, "/api/message", { method: "POST", headers: { ...t, "content-type": "application/json" }, body: JSON.stringify({ message: msg({ text: "x".repeat(5000) }) }) });
    assert.equal(big.status, 413);
  } finally { await server.close(); }
});

test("serve over a socket: it listens on this machine's own address only", async () => {
  const other = Object.values(os.networkInterfaces()).flat().find((i) => i && i.family === "IPv4" && !i.internal);
  const { serve } = setup();
  const server = await listen(serve);
  try {
    if (!other) return; // no other address on this machine to try
    const refused = await new Promise((resolve) => { const r = http.request({ host: other.address, port: server.port, path: "/", timeout: 1500 }, () => resolve(false)); r.on("error", () => resolve(true)); r.on("timeout", () => { r.destroy(); resolve(true); }); r.end(); });
    assert.equal(refused, true, `${other.address} must not reach it`);
  } finally { await server.close(); }
});

test("serve over a socket: the page is told when a thread file changes, once for a change", async () => {
  const { serve, threads } = setup();
  const server = await listen(serve, { pollMs: 30 });
  try {
    const seen = [];
    const open = http.request({ host: "127.0.0.1", port: server.port, path: `/api/events?t=${TOKEN}` });
    const started = new Promise((resolve) => open.on("response", (res) => { res.setEncoding("utf8"); res.on("data", (c) => { seen.push(c); resolve(res.headers["content-type"]); }); }));
    open.end();
    assert.match(String(await started), /text\/event-stream/);
    await new Promise((r) => setTimeout(r, 120));
    assert.ok(!seen.join("").includes("event: threads"), "nothing changed yet");
    fs.mkdirSync(threads, { recursive: true });
    fs.writeFileSync(path.join(threads, "ola.json"), JSON.stringify({ author: "Ola", messages: [] }));
    const deadline = Date.now() + 3000;
    while (!seen.join("").includes("event: threads") && Date.now() < deadline) await new Promise((r) => setTimeout(r, 30));
    assert.ok(seen.join("").includes("event: threads"));
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(seen.join("").split("event: threads").length - 1, 1, "once");
    open.destroy();
  } finally { await server.close(); }
});
