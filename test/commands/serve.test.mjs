// `mapo serve` as the command line starts it, on the fixture repository: it prints an address with the secret, answers there, and nowhere without it.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { fixture } from "../fixture.mjs";

const bin = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "bin", "mapo.mjs");
let original = null;
function copyOfFixture() {
  original ??= fixture();
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), "mapo-serve-test-"));
  fs.cpSync(original, copy, { recursive: true });
  return copy;
}

test("mapo serve: prints its address, serves the page there, refuses without the secret, and saves a message", async () => {
  const repo = copyOfFixture();
  const child = spawn(process.execPath, [bin, "serve", "--no-open"], { cwd: repo, env: { ...process.env, MAPO_AUTHOR: "Reader One" }, stdio: ["ignore", "pipe", "pipe"] });
  try {
    const address = await new Promise((resolve, reject) => {
      let out = "";
      child.stdout.on("data", (c) => { out += c; const m = /(http:\/\/127\.0\.0\.1:\d+\/\?t=[\w-]+)/.exec(out); if (m) resolve(m[1]); });
      child.on("exit", (code) => reject(new Error(`ended (${code}): ${out}`)));
      setTimeout(() => reject(new Error(`no address: ${out}`)), 30000);
    });
    const url = new URL(address);
    const page = await fetch(address);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /const MODEL = /);
    assert.equal((await fetch(`${url.origin}/api/hello`)).status, 401, "no secret");
    assert.equal((await fetch(`${url.origin}/api/hello?t=wrong`)).status, 401);
    const t = { "X-Mapo-Token": url.searchParams.get("t") ?? "" };
    const hello = await (await fetch(`${url.origin}/api/hello`, { headers: t })).json();
    assert.deepEqual({ mapo: hello.mapo, feature: hello.feature, author: hello.author, file: hello.file }, { mapo: 1, feature: "fx", author: "Reader One", file: "threads/reader-one.json" });
    assert.equal(typeof hello.ask.available, "boolean", "it says whether Ask Claude can be used here");
    const saved = await fetch(`${url.origin}/api/message`, { method: "POST", headers: { ...t, "Content-Type": "application/json" }, body: JSON.stringify({ message: { id: "a1", text: "hello", by: { type: "person", name: "x" }, at: "2026-12-17T10:00:00Z" } }) });
    assert.equal(saved.status, 200);
    const file = JSON.parse(fs.readFileSync(path.join(repo, ".mapo", "features", "fx", "threads", "reader-one.json"), "utf8"));
    assert.deepEqual(file.messages.map((m) => [m.id, m.thread, m.by.name]), [["a1", "a1", "Reader One"]]);
  } finally { child.kill(); }
});

test("mapo serve: a port that is not a port, an id that is not there, and several features with no id, are said", () => {
  const repo = copyOfFixture();
  const run = (...a) => spawnSync(process.execPath, [bin, "serve", "--no-open", ...a], { cwd: repo, encoding: "utf8", timeout: 20000 });
  assert.match(run("--port", "99999").stderr, /--port needs a number/);
  assert.match(run("nope").stderr, /No feature "nope"/);
  fs.cpSync(path.join(repo, ".mapo", "features", "fx"), path.join(repo, ".mapo", "features", "gx"), { recursive: true });
  assert.match(run().stderr, /more than one feature \(fx, gx\): mapo serve <id>/);
});
