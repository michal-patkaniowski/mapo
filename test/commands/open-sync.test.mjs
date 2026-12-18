// `mapo open` and `mapo sync` as the command line runs them, on the fixture repository (the services are tried on their own in test/services).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { fixture } from "../fixture.mjs";

const bin = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "bin", "mapo.mjs");
let original = null;
function copyOfFixture() {
  original ??= fixture();
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), "mapo-open-test-"));
  fs.cpSync(original, copy, { recursive: true });
  return copy;
}
const mapo = (cwd, ...args) => spawnSync(process.execPath, [bin, ...args], { cwd, encoding: "utf8", env: { ...process.env, MAPO_AUTHOR: "Reader One", GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" } });

test("mapo open --no-open: builds the page and says where it is, and opens nothing", () => {
  const repo = copyOfFixture();
  const r = mapo(repo, "open", "--no-open");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /fx: wrote .*fx\.html/);
  assert.ok(fs.existsSync(path.join(repo, ".mapo", "dist", "fx.html")));
  assert.doesNotMatch(r.stdout, /opened with/);
});

test("mapo open: an id that is not there, and several features with no id, are told apart", () => {
  const repo = copyOfFixture();
  const bad = mapo(repo, "open", "nope", "--no-open");
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /No feature "nope".*found: fx/);
  fs.cpSync(path.join(repo, ".mapo", "features", "fx"), path.join(repo, ".mapo", "features", "gx"), { recursive: true });
  const many = mapo(repo, "open", "--no-open");
  assert.equal(many.status, 1);
  assert.match(many.stderr, /more than one feature \(fx, gx\): mapo open <id>/);
});

test("mapo sync: commits the reader's file under their name, and refuses another changed file with a non-zero exit", () => {
  const repo = copyOfFixture();
  const git = (...a) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...a], { cwd: repo, encoding: "utf8" });
  git("add", "-A"); git("commit", "-qm", "the map");
  const file = path.join(repo, ".mapo", "features", "fx", "threads", "reader-one.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ author: "Reader One", messages: [] }));
  const ok = mapo(repo, "sync", "fx");
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /as Reader One[\s\S]*committed .*reader-one\.json[\s\S]*no remote/);
  assert.match(git("log", "-1", "--format=%s").stdout, /^threads: Reader One/);
  // the map's own file is shared too, in a commit of its own
  fs.appendFileSync(path.join(repo, ".mapo", "features", "fx", "feature.json"), " ");
  const withMap = mapo(repo, "sync", "fx");
  assert.equal(withMap.status, 0, withMap.stderr);
  assert.match(withMap.stdout, /committed the map: .*feature\.json/);
  assert.match(git("log", "-1", "--format=%s").stdout, /^map: fx/);
  // any other file stops it, named
  fs.writeFileSync(path.join(repo, ".mapo", "features", "fx", "scratch.txt"), "x");
  const no = mapo(repo, "sync");
  assert.equal(no.status, 1);
  assert.match(no.stderr, /scratch\.txt/);
});
