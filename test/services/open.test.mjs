import { test } from "node:test";
import assert from "node:assert/strict";
import { openPage } from "../../lib/services/open.mjs";
import { openCommand } from "../../lib/adapters/browser.mjs";
import { pathToFileURL } from "node:url";
import { fakePorts } from "../fakes.mjs";

test("openCommand: the system's own way on each platform, or the browser the reader named with the file's address", () => {
  assert.deepEqual(openCommand("win32", "C:\\maps\\a & b\\e.html"), { command: "rundll32", args: ["url.dll,FileProtocolHandler", "C:\\maps\\a & b\\e.html"] });
  assert.deepEqual(openCommand("darwin", "/m/e.html"), { command: "open", args: ["/m/e.html"] });
  assert.deepEqual(openCommand("linux", "/m/e.html"), { command: "xdg-open", args: ["/m/e.html"] });
  const r = openCommand("linux", "/m/a b/e.html", "/usr/bin/chromium");
  assert.equal(r.command, "/usr/bin/chromium");
  assert.deepEqual(r.args, [pathToFileURL("/m/a b/e.html").href]);
  assert.match(r.args[0], /^file:\/\/\/.*a%20b\/e\.html$/, "an address, with the space escaped");
});

test("openPage: no browser named means the system's way, and no search for one", () => {
  const saved = process.env.MAPO_BROWSER; delete process.env.MAPO_BROWSER;
  try {
    const ports = fakePorts({ browser: { open: (_file, o) => ({ command: o?.browser ? "named" : "system" }) } });
    assert.deepEqual(openPage(ports, { file: "/m/e.html" }), { via: "system" });
    assert.equal(ports.browser.calls.length, 1, "find was not asked");
  } finally { if (saved !== undefined) process.env.MAPO_BROWSER = saved; }
});

test("openPage: a browser named by a flag or config.json is found and used", () => {
  const saved = process.env.MAPO_BROWSER; delete process.env.MAPO_BROWSER;
  try {
    /** @type {unknown[]} */
    const calls = [];
    const ports = fakePorts({ env: { config: { browser: "edge" } }, browser: { find: (o) => { calls.push(o); return { path: "/x/edge", source: "config" }; }, open: (_file, o) => { calls.push(o?.browser); return { command: o?.browser ?? "" }; } } });
    assert.deepEqual(openPage(ports, { file: "/m/e.html" }), { via: "/x/edge" });
    assert.deepEqual(calls[1], "/x/edge");
  } finally { if (saved !== undefined) process.env.MAPO_BROWSER = saved; }
});

test("openCommand: an address is opened as it is, not as a file", () => {
  assert.deepEqual(openCommand("linux", "http://127.0.0.1:5000/?t=x", "/usr/bin/chromium").args, ["http://127.0.0.1:5000/?t=x"]);
  assert.deepEqual(openCommand("win32", "http://127.0.0.1:5000/?t=x"), { command: "rundll32", args: ["url.dll,FileProtocolHandler", "http://127.0.0.1:5000/?t=x"] });
});
