// Thread files (`threads/<author>.json` of a feature): checked by `mapo validate`, embedded by `mapo build` (lib/render/pipeline.mjs), and the
// author the page writes under (lib/adapters/author.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { checkFeature, buildPage } from "../../lib/render/pipeline.mjs";
import { resolveAuthor } from "../../lib/adapters/author.mjs";

const msg = (over = {}) => ({ id: "n1", thread: "n1", by: { type: "person", name: "Michal" }, text: "Why?", at: "2026-12-17T10:00:00Z", target: { type: "component", id: "a" }, ...over });
const answer = (over = {}) => msg({ id: "n1.a2", by: { type: "assistant", name: "claude", for: "Michal" }, text: "Because.", at: "2026-12-17T10:05:00Z", target: undefined, ...over });

/** A data folder with one map and the thread files given ({ "michal.json": data | text }); returns the environment the pipeline reads. */
function setup(files = {}, config = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mapo-threads-"));
  const featureDir = path.join(dir, "features", "f");
  fs.mkdirSync(path.join(featureDir, "threads"), { recursive: true });
  fs.writeFileSync(path.join(featureDir, "feature.json"), JSON.stringify({ id: "f", title: "F", components: [{ id: "a", name: "A", planned: "new" }] }));
  for (const [name, data] of Object.entries(files)) fs.writeFileSync(path.join(featureDir, "threads", name), typeof data === "string" ? data : JSON.stringify(data));
  return { cwd: dir, dir, repo: dir, config, featuresDir: path.join(dir, "features") };
}
const modelOf = (env) => {
  const out = path.join(env.dir, "out.html");
  buildPage(env, "f", { out });
  return JSON.parse(String(/const MODEL = (.*);\r?\n/.exec(fs.readFileSync(out, "utf8"))?.[1]));
};
const withAuthor = (fn) => { const before = process.env.MAPO_AUTHOR; process.env.MAPO_AUTHOR = "Test Author"; try { return fn(); } finally { if (before === undefined) delete process.env.MAPO_AUTHOR; else process.env.MAPO_AUTHOR = before; } };

test("build: the messages of every file are in the model, the first of an id kept, and a map with no threads folder has none", () => {
  const env = setup({
    "michal.json": { author: "Michal", messages: [msg({ ask: true }), answer()] },
    "ola.json": { author: "Ola", messages: [msg({ id: "n1.c", by: { type: "person", name: "Ola" }, at: "2026-12-17T10:07:00Z", target: undefined, text: "I agree" })] },
  });
  const m = withAuthor(() => modelOf(env));
  assert.deepEqual(m.threads.map((x) => x.id), ["n1", "n1.a2", "n1.c"]);
  assert.equal(m.threads[0].ask, true);

  const none = setup();
  fs.rmSync(path.join(none.featuresDir, "f", "threads"), { recursive: true });
  assert.deepEqual(withAuthor(() => modelOf(none)).threads, []);
});

test("build: the model says where the reader's file is, and the name the reader writes under", () => {
  const env = setup();
  const m = withAuthor(() => modelOf(env));
  assert.equal(m.source.threadsDir, "features/f/threads");
  assert.equal(m.author, "Test Author");
});

test("build: threads.embed false keeps the files out of the page", () => {
  const env = setup({ "michal.json": { author: "Michal", messages: [msg()] } }, { threads: { embed: false } });
  assert.deepEqual(withAuthor(() => modelOf(env)).threads, []);
});

test("build: a thread file that is not JSON stops the build and names the file; one with a wrong shape builds with the messages that are right", () => {
  assert.throws(() => withAuthor(() => modelOf(setup({ "michal.json": "{ not json" }))), /michal\.json/);
  const env = setup({ "michal.json": { author: "Michal", messages: [msg(), { id: "x" }] } });
  assert.deepEqual(withAuthor(() => modelOf(env)).threads.map((x) => x.id), ["n1"]);
});

test("validate: a good file is clean; a wrong shape is an error that names the file and the message", () => {
  assert.deepEqual(checkFeature(setup({ "michal.json": { author: "Michal", messages: [msg(), answer()] } }), "f"), { errors: [], warnings: [], notes: [], presets: [] });
  const r = checkFeature(setup({ "michal.json": { author: "Michal", messages: [msg(), { id: "x", text: "no author" }] } }), "f");
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0], /threads\/michal\.json: message 2 \(x\)/);
});

test("validate: a file that is not JSON is an error, not a crash", () => {
  const r = checkFeature(setup({ "michal.json": "{ not json" }), "f");
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0], /michal\.json/);
});

test("validate: an answer to a conversation that is in no file, and a file named for someone else, are warnings (errors under --strict)", () => {
  const env = setup({ "michal.json": { author: "Michal", messages: [answer({ thread: "gone" })] }, "x.json": { author: "Ola", messages: [msg({ id: "o1", thread: "o1" })] } });
  const r = checkFeature(env, "f");
  assert.deepEqual(r.errors, []);
  assert.equal(r.warnings.length, 2);
  assert.ok(r.warnings.some((w) => /conversation gone has no first message/.test(w)));
  assert.ok(r.warnings.some((w) => /threads\/x\.json: the author "Ola" would be written to ola\.json/.test(w)));
  assert.equal(checkFeature(env, "f", { strict: true }).errors.length, 2);
});

test("validate: a thread about a piece that is not in the map is not reported (the map may have moved on)", () => {
  const env = setup({ "michal.json": { author: "Michal", messages: [msg({ target: { type: "component", id: "removed-long-ago" } })] } });
  assert.deepEqual(checkFeature(env, "f").warnings, []);
});

test("the author: config.json, then MAPO_AUTHOR, then the git user of the data folder", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mapo-author-"));
  assert.equal(resolveAuthor({ dir, config: { threads: { author: " Cfg " } } }, { MAPO_AUTHOR: "Env" }), "Cfg");
  assert.equal(resolveAuthor({ dir, config: {} }, { MAPO_AUTHOR: "Env" }), "Env");
  assert.equal(resolveAuthor({ dir, config: {} }, { MAPO_AUTHOR: "  " }) === "  ", false, "a blank name is no name");
  execFileSync("git", ["init", "-q", dir]);
  execFileSync("git", ["-C", dir, "config", "user.name", "Repo User"]); // the folder's own setting wins over the machine's
  assert.equal(resolveAuthor({ dir, config: {} }, {}), "Repo User");
});

test("build: a private thread file is checked but never embedded in a page, and its name is not told to be wrong", () => {
  const env = setup({
    "michal.json": { author: "Michal", messages: [msg()] },
    "michal.private.json": { author: "Michal", messages: [msg({ id: "p1", thread: "p1", text: "only mine" })] },
  });
  assert.deepEqual(withAuthor(() => modelOf(env)).threads.map((x) => x.id), ["n1"]);
  const { warnings } = withAuthor(() => checkFeature(env, "f"));
  assert.ok(!warnings.some((w) => /michal\.private\.json/.test(w)), warnings.join("\n"));
});
