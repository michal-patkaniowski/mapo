// `mapo sync` on real repositories: a bare remote and two clones, one for each reader. Only the reader's own thread file and the map's own files (feature.json, derived.json) are ever committed.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { syncThreads, changedFiles, ensurePrivateIgnored, syncState } from "../../lib/services/sync.mjs";
import { createPorts } from "../../lib/adapters/ports.mjs";

/** @param {string} cwd @param {...string} args */
const git = (cwd, ...args) => execFileSync("git", ["-c", "commit.gpgsign=false", ...args], { cwd, encoding: "utf8" }).trim();
/** @param {string} file @param {string} text */
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
const thread = (author) => JSON.stringify({ author, messages: [{ id: `m-${author}`, thread: `m-${author}`, by: { type: "person", name: author }, text: "hello", at: "2026-12-17T10:00:00Z", target: null }] }, null, 2) + "\n";

/** A bare remote, and clones of it for each name; the first has the map (one feature, `e`, and a .gitignore for dist/). */
function world(...names) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mapo-sync-"));
  const remote = path.join(root, "remote.git");
  git(root, "init", "-q", "--bare", "-b", "main", remote);
  /** @type {Record<string, { repo: string, dir: string, ports: any }>} */
  const people = {};
  names.forEach((name, i) => {
    const repo = path.join(root, name);
    git(root, "clone", "-q", remote, repo);
    git(repo, "config", "user.name", name); git(repo, "config", "user.email", `${name}@example.com`);
    const dir = path.join(repo, ".mapo");
    if (i === 0) {
      put(path.join(dir, "features", "e", "feature.json"), "{}\n"); put(path.join(dir, ".gitignore"), "dist/\n");
      git(repo, "checkout", "-q", "-b", "main"); git(repo, "add", "-A"); git(repo, "commit", "-qm", "map"); git(repo, "push", "-q", "-u", "origin", "main");
    } else { git(repo, "pull", "-q", "origin", "main"); git(repo, "branch", "-q", "--set-upstream-to=origin/main", "main"); }
    const env = { cwd: repo, dir, repo, config: {}, featuresDir: path.join(dir, "features") };
    people[name] = { repo, dir, ports: createPorts({ env }) };
  });
  return { root, remote, people };
}
const mine = (p, author) => path.join(p.dir, "features", "e", "threads", `${author.toLowerCase()}.json`);
const count = (repo) => Number(git(repo, "rev-list", "--count", "HEAD"));

test("sync: commits your own thread file, pulls the other's, pushes; the other then gets yours", () => {
  const w = world("Michal", "Ola");
  const { Michal: a, Ola: b } = w.people;
  put(mine(b, "Ola"), thread("Ola"));
  const lineB = syncThreads(b.ports, { ids: ["e"], author: "Ola" });
  assert.ok(lineB.some((l) => /committed .*threads\/ola\.json/.test(l)), lineB.join("\n"));
  assert.ok(lineB.some((l) => /pushed 1 commit/.test(l)));
  put(mine(a, "Michal"), thread("Michal"));
  const said = syncThreads(a.ports, { ids: ["e"], author: "Michal" });
  assert.ok(said.some((l) => /pulled 1 commit.*threads\/ola\.json/.test(l)), said.join("\n"));
  assert.ok(said.some((l) => /pushed 1 commit/.test(l)));
  assert.ok(fs.existsSync(mine(a, "Ola")), "the other's file is here now");
  assert.equal(git(a.repo, "status", "--porcelain"), "", "nothing is left over");
  assert.equal(git(w.remote, "log", "--format=%an %s", "-2"), "Michal threads: Michal\nOla threads: Ola");
  const onlyMine = git(a.repo, "show", "--name-only", "--format=", "HEAD");
  assert.equal(onlyMine, ".mapo/features/e/threads/michal.json");
  syncThreads(b.ports, { ids: ["e"], author: "Ola" });
  assert.ok(fs.existsSync(mine(b, "Michal")));
});

test("sync: refuses when another file is changed, names it, and commits nothing", () => {
  const w = world("Michal");
  const { repo, dir, ports } = w.people.Michal;
  put(mine(w.people.Michal, "Michal"), thread("Michal"));
  put(path.join(dir, "features", "e", "notes.txt"), "not a map file\n");
  put(path.join(dir, "features", "e", "feature.json"), '{"changed":true}\n');
  const before = count(repo);
  assert.throws(() => syncThreads(ports, { ids: ["e"], author: "Michal" }), (/** @type {Error} */ e) => /features\/e\/notes\.txt/.test(e.message) && !/feature\.json,? /.test(e.message.split("\n").slice(1).join("\n")));
  assert.equal(count(repo), before, "no commit");
  assert.equal(git(repo, "diff", "--cached", "--name-only"), "", "nothing staged");
});

test("sync: the map's own files go too, in a commit of their own, and the other gets them", () => {
  const w = world("Michal", "Ola");
  const { Michal: a, Ola: b } = w.people;
  put(path.join(a.dir, "features", "e", "feature.json"), '{"title":"edited by Claude"}\n');
  put(path.join(a.dir, "features", "e", "derived.json"), '{"generatedAt":"now"}\n');
  put(mine(a, "Michal"), thread("Michal"));
  assert.deepEqual(syncState(a.ports, { id: "e", author: "Michal" }), { available: true, pending: true });
  const said = syncThreads(a.ports, { ids: ["e"], author: "Michal" });
  assert.ok(said.some((l) => /committed the map: .*feature\.json, .*derived\.json/.test(l)), said.join("\n"));
  assert.ok(said.some((l) => /pushed 2 commit/.test(l)), said.join("\n"));
  assert.equal(git(w.remote, "log", "--format=%s", "-2"), "threads: Michal\nmap: e");
  assert.equal(git(a.repo, "show", "--name-only", "--format=", "HEAD~1"), ".mapo/features/e/derived.json\n.mapo/features/e/feature.json");
  assert.equal(git(a.repo, "status", "--porcelain"), "");
  assert.deepEqual(syncState(a.ports, { id: "e", author: "Michal" }), { available: true, pending: false });
  syncThreads(b.ports, { ids: ["e"], author: "Ola" });
  assert.match(fs.readFileSync(path.join(b.dir, "features", "e", "feature.json"), "utf8"), /edited by Claude/);
  // only the map changed: that alone is a sync
  put(path.join(b.dir, "features", "e", "feature.json"), '{"title":"again"}\n');
  const alone = syncThreads(b.ports, { ids: ["e"], author: "Ola" });
  assert.ok(alone.some((l) => /committed the map/.test(l)) && alone.some((l) => /pushed 1 commit/.test(l)), alone.join("\n"));
});

test("sync: a thread file of another name is somebody else's, and the built page says it should be ignored", () => {
  const w = world("Michal");
  const p = w.people.Michal;
  put(mine(p, "Ola"), thread("Ola"));
  assert.throws(() => syncThreads(p.ports, { ids: ["e"], author: "Michal" }), /ola\.json[\s\S]*--author/);
  fs.rmSync(mine(p, "Ola"));
  fs.rmSync(path.join(p.dir, ".gitignore")); git(p.repo, "commit", "-qam", "no ignore");
  put(path.join(p.dir, "dist", "e.html"), "<html>");
  assert.throws(() => syncThreads(p.ports, { ids: ["e"], author: "Michal" }), /dist\/e\.html[\s\S]*mapo init/);
});

test("sync: with nothing of yours changed it still pulls, and says so", () => {
  const w = world("Michal", "Ola");
  const { Michal: a, Ola: b } = w.people;
  put(mine(b, "Ola"), thread("Ola")); syncThreads(b.ports, { ids: ["e"], author: "Ola" });
  const said = syncThreads(a.ports, { ids: ["e"], author: "Michal" });
  assert.ok(said.some((l) => /nothing of yours to commit/.test(l)));
  assert.ok(said.some((l) => /pulled 1 commit/.test(l)));
  assert.ok(said.some((l) => /nothing to push/.test(l)));
  const again = syncThreads(a.ports, { ids: ["e"], author: "Michal" });
  assert.ok(again.some((l) => /nothing new to pull/.test(l)));
});

test("sync: with no remote the commit stays here; with no upstream it says what to run", () => {
  const w = world("Michal");
  const p = w.people.Michal;
  git(p.repo, "branch", "-q", "--unset-upstream");
  put(mine(p, "Michal"), thread("Michal"));
  const said = syncThreads(p.ports, { ids: ["e"], author: "Michal" });
  assert.ok(said.some((l) => /no upstream.*git push -u origin main/.test(l)), said.join("\n"));
  git(p.repo, "remote", "remove", "origin");
  put(mine(p, "Michal"), thread("Michal") + " ");
  assert.ok(syncThreads(p.ports, { ids: ["e"], author: "Michal" }).some((l) => /no remote/.test(l)));
});

test("sync: a data folder that is not in a repository is an error that says so", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mapo-sync-none-"));
  const ports = createPorts({ env: { cwd: dir, dir, repo: dir, config: {}, featuresDir: path.join(dir, "features") } });
  assert.throws(() => syncThreads(ports, { ids: ["e"], author: "x" }), /not inside a git repository/);
});

test("changedFiles: reads git's null-separated status, with renames", () => {
  assert.deepEqual(changedFiles(" M a/b.json\0?? c d.txt\0R  new.txt\0old.txt\0A  e.txt\0"), ["a/b.json", "c d.txt", "new.txt", "e.txt"]);
  assert.deepEqual(changedFiles(""), []);
});

test("private files: git is told to ignore them in this clone only, sync neither commits nor refuses because of one, and the state says when there is something to share", () => {
  const w = world("Michal");
  const { Michal: a } = w.people;
  const priv = path.join(a.dir, "features", "e", "threads", "michal.private.json");
  put(priv, thread("Michal"));
  assert.equal(ensurePrivateIgnored(a.ports), true);
  assert.equal(ensurePrivateIgnored(a.ports), true, "twice is once");
  const exclude = fs.readFileSync(path.join(a.repo, ".git", "info", "exclude"), "utf8");
  assert.equal(exclude.split("**/threads/*.private.json").length, 2);
  assert.equal(git(a.repo, "status", "--porcelain", "--untracked-files=all"), "", "git does not see it");
  assert.deepEqual(syncState(a.ports, { id: "e", author: "Michal" }), { available: true, pending: false });
  const said = syncThreads(a.ports, { ids: ["e"], author: "Michal" });
  assert.ok(said.some((l) => /nothing of yours to commit/.test(l)), said.join("\n"));
  assert.equal(git(a.repo, "ls-files", "--", "*.private.json"), "", "never committed");
  put(mine(a, "Michal"), thread("Michal"));
  assert.deepEqual(syncState(a.ports, { id: "e", author: "Michal" }), { available: true, pending: true });
  syncThreads(a.ports, { ids: ["e"], author: "Michal" });
  assert.deepEqual(syncState(a.ports, { id: "e", author: "Michal" }), { available: true, pending: false });
});

test("private files: outside a git repository there is nothing to ignore and no Sync", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mapo-nogit-"));
  const dir = path.join(root, ".mapo");
  fs.mkdirSync(path.join(dir, "features", "e"), { recursive: true });
  const ports = createPorts({ env: /** @type {any} */ ({ cwd: root, dir, repo: root, config: {}, featuresDir: path.join(dir, "features") }) });
  assert.equal(ensurePrivateIgnored(ports), false);
  assert.deepEqual(syncState(ports, { id: "e", author: "x" }), { available: false, pending: false });
});
