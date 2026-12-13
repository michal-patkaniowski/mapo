// The ports: what a service receives instead of importing git and the file system, and the fakes tests use in their place.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import * as realGit from "../../lib/adapters/git.mjs";
import * as realFs from "../../lib/adapters/fs.mjs";
import * as realBrowser from "../../lib/adapters/browser.mjs";
import { createPorts, GIT_METHODS, FS_METHODS, BROWSER_METHODS } from "../../lib/adapters/ports.mjs";
import { fakeGit, fakeFs, fakePorts, fakeBrowser } from "../fakes.mjs";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "mapo-ports-"));

test("ports: the real git adapter has exactly the functions the interface lists, and so does the fake", () => {
  assert.deepEqual(Object.keys(realGit).sort(), [...GIT_METHODS].sort());
  const names = (o) => Object.keys(o).filter((k) => typeof o[k] === "function").sort();
  assert.deepEqual(names(fakeGit()), [...GIT_METHODS].sort());
});

test("ports: the real file functions include the interface's, and the fake has exactly those", () => {
  for (const n of FS_METHODS) assert.equal(typeof realFs[n], "function", n);
  const names = (o) => Object.keys(o).filter((k) => typeof o[k] === "function").sort();
  assert.deepEqual(names(fakeFs()), [...FS_METHODS].sort());
});

test("ports: the real browser adapter has the functions the interface lists, and the fake has exactly those", () => {
  for (const n of BROWSER_METHODS) assert.equal(typeof realBrowser[n], "function", n);
  const names = (o) => Object.keys(o).filter((k) => typeof o[k] === "function").sort();
  assert.deepEqual(names(fakeBrowser()), [...BROWSER_METHODS].sort());
  assert.throws(() => fakeBrowser().find(), /browser.find is not faked/);
});

test("ports: createPorts gives the services git, files, a hash, the env and a log, and cannot be changed", () => {
  const log = () => {};
  const p = createPorts({ env: { repo: "/r" }, log });
  assert.deepEqual(Object.keys(p).sort(), ["browser", "env", "featurePaths", "fs", "git", "hash", "log"]);
  assert.equal(p.log, log);
  assert.equal(p.hash("a"), realFs.sha1("a"));
  assert.ok(Object.isFrozen(p) && Object.isFrozen(p.git) && Object.isFrozen(p.fs) && Object.isFrozen(p.browser));
  assert.deepEqual(Object.keys(p.fs).sort(), [...FS_METHODS].sort());
});

// the same story told to the real files and to the fake: they must agree
function fileStory(f, base) {
  const out = [];
  const note = (label, fn) => { try { out.push([label, fn()]); } catch (e) { const err = /** @type {Error & { code?: string }} */ (e); out.push([label, `throws ${err.code ?? (/^Cannot read JSON/.test(err.message) ? "badjson" : "error")}`]); } };
  const a = path.join(base, "a", "b", "one.txt"), j = path.join(base, "data", "x.json"), d = path.join(base, "made", "deep");
  note("missing exists", () => f.exists(a));
  note("missing read", () => f.readText(a));
  note("missing realPath", () => f.realPath(a));
  note("write", () => f.writeText(a, "héllo\nworld\n"));
  note("exists file", () => f.exists(a));
  note("exists folder made by the write", () => f.exists(path.dirname(a)));
  note("read", () => f.readText(a));
  note("overwrite", () => f.writeText(a, "two"));
  note("read again", () => f.readText(a));
  note("mkdirp", () => f.mkdirp(d));
  note("exists after mkdirp", () => f.exists(d));
  note("mkdirp twice", () => f.mkdirp(d));
  note("writeJson", () => f.writeJson(j, { b: [1, 2], a: "x" }));
  note("readJson", () => f.readJson(j));
  note("json text", () => f.readText(j));
  note("readJson of text that is not json", () => f.readJson(a));
  note("readJson of a missing file", () => f.readJson(path.join(base, "nope.json")));
  note("realPath of a file that exists", () => path.basename(f.realPath(a)));
  return out;
}

test("ports: the fake file system behaves like the real one", () => {
  const base = tmp();
  const real = fileStory(realFs, base);
  const fake = fileStory(fakeFs(), path.join(os.tmpdir(), "mapo-ports-fake"));
  assert.deepEqual(fake, real);
  // and the story is not empty talk
  assert.ok(real.some(([l, v]) => l === "json text" && v === '{\n  "b": [\n    1,\n    2\n  ],\n  "a": "x"\n}\n'));
});

test("ports: bytes are written whole, and the time of a file is known; the fake does the same", () => {
  const base = tmp();
  for (const f of [realFs, fakeFs()]) {
    const p = path.join(f === realFs ? base : path.join(os.tmpdir(), "mapo-ports-fake-b"), "pics", "a.png");
    assert.equal(f.mtimeMs(p), null);
    f.writeBytes(p, Uint8Array.from([1, 2, 3]));
    assert.equal(typeof f.mtimeMs(p), "number");
    assert.ok(f.exists(p));
  }
  assert.deepEqual([...fs.readFileSync(path.join(base, "pics", "a.png"))], [1, 2, 3]);
  assert.deepEqual(fs.readdirSync(path.join(base, "pics")), ["a.png"], "no half-written neighbour is left");
});

test("fakeGit: answers what it is told, calls functions with the arguments, keeps the calls, and fails loudly on the rest", () => {
  const g = fakeGit({ remoteUrl: null, resolveSha: (repo, ref) => `${repo}:${ref}` });
  assert.equal(g.remoteUrl("/r"), null);
  assert.equal(g.resolveSha("/r", "HEAD"), "/r:HEAD");
  assert.deepEqual(g.calls, [["remoteUrl", "/r"], ["resolveSha", "/r", "HEAD"]]);
  assert.throws(() => g.commitInfo("/r", "abc"), /git\.commitInfo is not faked.*abc/);
});

test("fakePorts: a service's log is collected, and the files and git are the fakes", () => {
  const p = fakePorts({ files: { "/r/spec.md": "## Why\n" }, git: { remoteUrl: null } });
  p.log("hello", 2);
  assert.deepEqual(p.logs, ["hello 2"]);
  assert.equal(p.fs.readText("/r/spec.md"), "## Why\n");
  assert.equal(p.git.remoteUrl("/r"), null);
});

test("ports: the real git adapter works through the ports object on a real repository", () => {
  const repo = tmp();
  const run = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...a], { cwd: repo, encoding: "utf8" }).trim();
  run("init", "-q");
  fs.writeFileSync(path.join(repo, "f.txt"), "one\n");
  run("add", "-A"); run("commit", "-qm", "first");
  const p = createPorts({ env: { repo } });
  const sha = p.git.resolveSha(repo, "HEAD");
  assert.equal(sha, run("rev-parse", "HEAD"));
  assert.equal(p.git.commitInfo(repo, sha).subject, "first");
  assert.equal(p.git.showFile(repo, sha, "f.txt"), "one\n");
  assert.equal(p.git.resolveSha(repo, "no-such-ref"), null);
});
