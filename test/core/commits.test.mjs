import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { appendToArray, locate } from "../../core/jsonedit.cjs";
import { resolveCommitRule as rule } from "../../lib/services/commit-rule.mjs";
import { createPorts } from "../../lib/adapters/ports.mjs";
// these tests run the service on real repositories, through the real ports
const resolveCommitRule = ({ feature, env }) => rule(createPorts({ env }), { feature });
import { validateFeature } from "../../core/validate.cjs";
import { loadVocabulary } from "../../lib/render/build.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const bin = path.join(root, "bin", "mapo.mjs");

// ── the text edit ─────────────────────────────────────────────────────
const sha = (s) => ({ sha: s });

test("jsonedit: appends in the file's own compact style, leaving every other byte alone", () => {
  const text = `{\n  "id": "x",\n  "commits": {\n    "head": "abc",\n    "items": [\n      { "sha": "aaa1111", "note": "first, with a comma" },\n      { "sha": "bbb2222" }\n    ]\n  },\n  "groups": []\n}\n`;
  const out = appendToArray(text, ["commits", "items"], [sha("ccc3333"), sha("ddd4444")]);
  assert.equal(out, text.replace(`{ "sha": "bbb2222" }\n`, `{ "sha": "bbb2222" },\n      { "sha": "ccc3333" },\n      { "sha": "ddd4444" }\n`));
  assert.deepEqual(JSON.parse(out).commits.items.map((i) => i.sha), ["aaa1111", "bbb2222", "ccc3333", "ddd4444"]);
});

test("jsonedit: follows a multi-line style, a one-line array, and an empty array", () => {
  const multi = `{\n  "commits": {\n    "items": [\n      {\n        "sha": "aaa1111"\n      }\n    ]\n  }\n}\n`;
  const m = appendToArray(multi, ["commits", "items"], [sha("bbb2222")]);
  assert.equal(m, `{\n  "commits": {\n    "items": [\n      {\n        "sha": "aaa1111"\n      },\n      {\n        "sha": "bbb2222"\n      }\n    ]\n  }\n}\n`);
  const one = appendToArray(`{"commits":{"items":[{"sha":"a"}]}}`, ["commits", "items"], [sha("b")]);
  assert.deepEqual(JSON.parse(String(one)).commits.items, [{ sha: "a" }, { sha: "b" }]);
  const empty = appendToArray(`{\n  "commits": {\n    "items": []\n  }\n}`, ["commits", "items"], [sha("a")]);
  assert.deepEqual(JSON.parse(String(empty)).commits.items, [{ sha: "a" }]);
});

test("jsonedit: creates the array when only the rule is there, and refuses a path that is not an array", () => {
  const ruleOnly = `{\n  "id": "x",\n  "commits": {\n    "rule": { "range": "main..HEAD" }\n  }\n}\n`;
  const out = appendToArray(ruleOnly, ["commits", "items"], [sha("aaa1111")]);
  assert.deepEqual(JSON.parse(String(out)).commits, { rule: { range: "main..HEAD" }, items: [{ sha: "aaa1111" }] });
  assert.ok(out?.includes(`"rule": { "range": "main..HEAD" },\n    "items": [\n      { "sha": "aaa1111" }\n    ]`), String(out));
  assert.deepEqual(JSON.parse(String(appendToArray(`{"commits":{}}`, ["commits", "items"], [sha("a")]))).commits.items, [{ sha: "a" }]);
  assert.equal(appendToArray(`{"commits":{"items":"nope"}}`, ["commits", "items"], [sha("a")]), null);
  assert.equal(appendToArray(`{"id":"x"}`, ["commits", "items"], [sha("a")]), null);
});

test("jsonedit: brackets, commas and quotes inside strings do not confuse it", () => {
  const text = `{ "summary": "a ] } , \\" [ {", "commits": { "items": [ { "sha": "a", "note": "x ] , \\"y\\"" } ] } }`;
  const out = appendToArray(text, ["commits", "items"], [sha("b")]);
  assert.deepEqual(JSON.parse(String(out)).commits.items.map((i) => i.sha), ["a", "b"]);
  assert.equal(JSON.parse(String(out)).summary, 'a ] } , " [ {');
  assert.ok(locate(text, ["commits", "items"]));
  assert.equal(locate(text, ["commits", "nope"]), null);
});

test("jsonedit: appending nothing changes nothing", () => {
  const t = `{"commits":{"items":[]}}`;
  assert.equal(appendToArray(t, ["commits", "items"], []), t);
});

// ── validation of the rule ────────────────────────────────────────────
const vocab = loadVocabulary({ dir: path.join(root, "nonexistent") });
const check = (rule) => validateFeature({ id: "t", title: "T", commits: { rule }, components: [] }, vocab);

test("validate: a rule needs range or match, and each field must be well formed", () => {
  assert.equal(check({ range: "main..HEAD" }).errors.length, 0);
  assert.equal(check({ match: "^feat" }).errors.length, 0);
  assert.equal(check({ range: "a..b", match: "x", exclude: ["abc"], limit: 5 }).errors.length, 0);
  for (const bad of [{}, { range: "" }, { range: 3 }, { match: "(" }, { match: 4 }, { range: "a..b", exclude: [1] }, { range: "a..b", limit: 0 }, { range: "a..b", limit: 1.5 }, "x", []]) {
    assert.ok(check(bad).errors.length > 0, JSON.stringify(bad));
  }
  assert.ok(check({ range: "a..b", extra: 1 }).warnings.some((w) => /unknown key "extra"/.test(w)));
});

// ── the rule against real git ─────────────────────────────────────────
function git(cwd, ...args) {
  return execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], { cwd, encoding: "utf8" }).trim();
}
function makeRepo() {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "mapo-rule-"));
  git(repo, "init", "-q", "-b", "main");
  const commit = (file, text, msg) => { fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true }); fs.writeFileSync(path.join(repo, file), text); git(repo, "add", "-A"); git(repo, "commit", "-q", "-m", msg); return git(repo, "rev-parse", "HEAD"); };
  commit("base.txt", "base\n", "chore: base");
  return { repo, commit };
}
const envOf = (repo, config = {}) => ({ repo, config });
const feature = (rule, items = []) => ({ id: "t", title: "T", commits: { rule, items }, components: [] });

test("rule range: the commits of a branch, oldest first, merges and the base left out", () => {
  const { repo, commit } = makeRepo();
  git(repo, "checkout", "-q", "-b", "feat");
  const a = commit("a.js", "1\n", "feat: a");
  const b = commit("b.js", "2\n", "feat: b");
  git(repo, "checkout", "-q", "main");
  git(repo, "merge", "--no-ff", "-q", "feat", "-m", "Merge feat");
  const f = feature({ range: "main~1..feat" });
  const r = resolveCommitRule({ feature: f, env: envOf(repo) });
  assert.deepEqual(r.warnings, []);
  assert.deepEqual(r.added.map((c) => c.sha), [a, b]);
  assert.deepEqual(r.added.map((c) => c.subject), ["feat: a", "feat: b"]);
  assert.ok(r.added[0].short.length >= 7);
});

test("rule: commits already listed are not added again, whatever form their id is written in", () => {
  const { repo, commit } = makeRepo();
  git(repo, "checkout", "-q", "-b", "feat");
  const a = commit("a.js", "1\n", "feat: a");
  const b = commit("b.js", "2\n", "feat: b");
  const f = feature({ range: "main..feat" }, [{ sha: a.slice(0, 7), note: "by hand" }]);
  assert.deepEqual(resolveCommitRule({ feature: f, env: envOf(repo) }).added.map((c) => c.sha), [b]);
  const all = feature({ range: "main..feat" }, [{ sha: a }, { sha: "feat" }]);
  assert.deepEqual(resolveCommitRule({ feature: all, env: envOf(repo) }).added, [], "feat is the tip, b");
});

test("rule match: by subject, within a range or among the newest commits before the head", () => {
  const { repo, commit } = makeRepo();
  const a = commit("a.js", "1\n", "feat(ws): a");
  commit("x.js", "x\n", "fix: other");
  const b = commit("b.js", "2\n", "feat(ws): b");
  const nr = resolveCommitRule({ feature: feature({ match: "^feat\\(ws\\)" }), env: envOf(repo) });
  assert.deepEqual(nr.added.map((c) => c.sha), [a, b]);
  const inRange = resolveCommitRule({ feature: feature({ range: `${a}..HEAD`, match: "^feat\\(ws\\)" }), env: envOf(repo) });
  assert.deepEqual(inRange.added.map((c) => c.sha), [b]);
});

test("rule exclude: a commit named there is never added (SHA or prefix)", () => {
  const { repo, commit } = makeRepo();
  git(repo, "checkout", "-q", "-b", "feat");
  const a = commit("a.js", "1\n", "feat: a");
  const b = commit("b.js", "2\n", "feat: b");
  const r = resolveCommitRule({ feature: feature({ range: "main..feat", exclude: [a.slice(0, 8)] }), env: envOf(repo) });
  assert.deepEqual(r.added.map((c) => c.sha), [b]);
});

test("rule: commits that touch only ignored files (the map's own, the design documents) are not the feature's", () => {
  const { repo, commit } = makeRepo();
  git(repo, "checkout", "-q", "-b", "feat");
  commit("openspec/changes/x/design.md", "d\n", "docs: design");
  const code = commit("lib/a.js", "1\n", "feat: a");
  commit(".mapo/features/x/feature.json", "{}\n", "docs: map");
  const mixed = commit("lib/b.js", "2\n", "feat: b and a doc");
  fs.writeFileSync(path.join(repo, "openspec/changes/x/tasks.md"), "t\n"); fs.writeFileSync(path.join(repo, "lib/b.js"), "3\n"); git(repo, "add", "-A"); git(repo, "commit", "-q", "-m", "feat: c with a doc");
  const config = { ignore: ["openspec/**", ".mapo/**"] };
  const r = resolveCommitRule({ feature: feature({ range: "main..feat" }), env: envOf(repo, config) });
  assert.deepEqual(r.added.map((c) => c.subject), ["feat: a", "feat: b and a doc", "feat: c with a doc"]);
  assert.equal(r.added[0].sha, code);
  assert.ok(r.added.some((c) => c.sha === mixed));
});

test("rule: more new commits than the limit adds none and says so", () => {
  const { repo, commit } = makeRepo();
  git(repo, "checkout", "-q", "-b", "feat");
  for (let i = 0; i < 4; i++) commit(`f${i}.js`, `${i}\n`, `feat: ${i}`);
  const r = resolveCommitRule({ feature: feature({ range: "main..feat", limit: 3 }), env: envOf(repo) });
  assert.deepEqual(r.added, []);
  assert.match(r.warnings[0], /matched 4 new commits, more than the limit of 3/);
  assert.equal(resolveCommitRule({ feature: feature({ range: "main..feat", limit: 4 }), env: envOf(repo) }).added.length, 4);
});

test("rule: a range git cannot read, a bad pattern and a rule with nothing in it are warnings, never a crash", () => {
  const { repo } = makeRepo();
  for (const [rule, text] of /** @type {[object, RegExp][]} */ ([[{ range: "nope..HEAD" }, /cannot read the range/], [{ match: "(" }, /not a valid regular expression/], [{}, /needs a "range" or a "match"/]])) {
    const r = resolveCommitRule({ feature: feature(rule), env: envOf(repo) });
    assert.deepEqual(r.added, []);
    assert.match(r.warnings[0], text);
  }
  assert.deepEqual(resolveCommitRule({ feature: { id: "t", commits: { items: [] } }, env: envOf(repo) }), { added: [], warnings: [] });
});

// ── through the command ───────────────────────────────────────────────
test("mapo refresh: adds the commits to feature.json without reformatting it, is stable on a second run, and keeps hand-written notes", () => {
  const { repo, commit } = makeRepo();
  git(repo, "checkout", "-q", "-b", "feat");
  const dir = path.join(repo, ".mapo", "features", "t");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(repo, ".mapo", "config.json"), JSON.stringify({ repo: "..", ignore: [".mapo/**"] }));
  const file = path.join(dir, "feature.json");
  const original = `{\n  "schemaVersion": "0.1",\n  "id": "t",\n  "title": "T",\n  "commits": {\n    "rule": { "range": "main..feat" },\n    "items": []\n  },\n  "components": [\n    { "id": "a", "name": "a", "kind": "module", "group": "g", "path": "a.js", "planned": "new", "role": "r" }\n  ],\n  "groups": [{ "id": "g", "label": "G" }]\n}\n`;
  fs.writeFileSync(file, original);
  const a = commit("a.js", "1\n", "feat: a");
  const run = () => execFileSync("node", [bin, "--dir", path.join(repo, ".mapo"), "--repo", repo, "refresh", "t"], { cwd: repo, encoding: "utf8" });

  const first = run();
  assert.match(first, /commit rule added 1 commit/);
  const after = fs.readFileSync(file, "utf8");
  assert.equal(after, original.replace(`"items": []`, `"items": [\n      { "sha": "${a.slice(0, 7)}" }\n    ]`), "only the array changed");
  const derived = JSON.parse(fs.readFileSync(path.join(dir, "derived.json"), "utf8"));
  assert.deepEqual(derived.commits.map((c) => c.sha), [a]);
  assert.equal(derived.components.a.actual, "new");

  // a hand-written note, a new commit; the second run adds only the new one and leaves the note
  fs.writeFileSync(file, after.replace(`{ "sha": "${a.slice(0, 7)}" }`, `{ "sha": "${a.slice(0, 7)}", "note": "my words" }`));
  const b = commit("b.js", "2\n", "feat: b");
  run();
  const items = JSON.parse(fs.readFileSync(file, "utf8")).commits.items;
  assert.deepEqual(items, [{ sha: a.slice(0, 7), note: "my words" }, { sha: b.slice(0, 7) }]);

  const again = run();
  assert.ok(!/commit rule added/.test(again), "nothing new, nothing written");
  assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")).commits.items, items);

  // after the branch is merged the range is empty, and the map keeps its commits
  git(repo, "add", "-A"); git(repo, "commit", "-q", "-m", "docs: map"); // only ignored files: the rule must not pick this up
  run();
  assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")).commits.items, items, "the map's own commit is not added");
  git(repo, "add", "-A"); git(repo, "commit", "-q", "-m", "docs: derived");
  git(repo, "checkout", "-q", "main"); git(repo, "merge", "--no-ff", "-q", "feat", "-m", "Merge feat");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(`"main..feat"`, `"main..HEAD"`));
  run();
  assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")).commits.items, items, "a merged branch's rule finds nothing new and removes nothing");
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, "derived.json"), "utf8")).commits.length, 2);
});
