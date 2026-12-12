import { test } from "node:test";
import assert from "node:assert/strict";
import { partial } from "../fakes.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

import { findRegion } from "../../core/region.cjs";
import { resolveRef as resolve } from "../../lib/services/refs.mjs";
import { createPorts } from "../../lib/adapters/ports.mjs";
// these tests run the services on real files and repositories, through the real ports
const resolveRef = (ref, ctx) => resolve(createPorts({ env: { repo: ctx.repo, config: {} } }), ref, ctx);
import { validateFeature } from "../../core/validate.cjs";
import { driftOf, expandEdges, mergeVocabulary } from "../../core/model.cjs";
import { refreshFeature as refresh } from "../../lib/services/refresh.mjs";
const refreshFeature = ({ feature, env, featureDir }) => refresh(createPorts({ env }), { feature, featureDir });
import { globToRegex } from "../../core/glob.cjs";
import { scriptSafeJson, toPosix } from "../../core/text.cjs";
import { renderHtml, buildModel, loadVocabulary } from "../../lib/render/build.mjs";
import { resolveEnv } from "../../lib/adapters/env.mjs";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "cmx-"));
const vocab = JSON.parse(fs.readFileSync(new URL("../../schema/vocabulary.default.json", import.meta.url), "utf8"));

// ── region finder ────────────────────────────────────────────────────
test("findRegion: multi-line signature does not end at the parameter list", () => {
  const src = [
    "import x from 'y';",
    "",
    "async function handle(",
    "    a: string,",
    "    b: number,",
    "): Promise<void> {",
    "    if (a) {",
    "        return;",
    "    }",
    "}",
    "",
    "export function other() {",
    "}",
  ].join("\n");
  assert.deepEqual(findRegion(src, "handle"), { start: 3, end: 10 });
  assert.deepEqual(findRegion(src, "other"), { start: 12, end: 13 });
  assert.equal(findRegion(src, "missing"), null);
});

test("findRegion: interface, one-line type, class method", () => {
  const src = ["export interface Cfg {", "  a?: string;", "}", "export type Id = string;", "class K {", "  run(x: number) {", "    return x;", "  }", "}"].join("\n");
  assert.deepEqual(findRegion(src, "Cfg"), { start: 1, end: 3 });
  assert.deepEqual(findRegion(src, "Id"), { start: 4, end: 4 });
  assert.deepEqual(findRegion(src, "run"), { start: 6, end: 8 });
});

// ── globs ────────────────────────────────────────────────────────────
test("globToRegex: ** crosses folders, * does not", () => {
  assert.ok(globToRegex("docs/**").test("docs/a/b.md"));
  assert.ok(!globToRegex("docs/**").test("src/docs/a.md"));
  assert.ok(globToRegex("**/CHANGELOG.md").test("docs/team/CHANGELOG.md"));
  assert.ok(globToRegex("**/CHANGELOG.md").test("CHANGELOG.md"));
  assert.ok(globToRegex("*.ts").test("a.ts"));
  assert.ok(!globToRegex("*.ts").test("a/b.ts"));
  assert.ok(!globToRegex("*.ts").test("a.tsx"));
});

// ── spec references ──────────────────────────────────────────────────
test("resolveRef: heading, quote fallback, lines hint, broken, stale", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "d.md"), ["# Doc", "", "## Alpha", "text a", "", "### Beta thing", "text b", "", "## Gamma", "text g"].join("\n"));
  const ctx = { repo: dir, featureDir: dir };

  const a = resolveRef({ doc: "d.md", heading: "Alpha" }, ctx);
  assert.equal(a.status, "ok");
  assert.match(String(a.excerpt), /text a/);
  assert.match(String(a.excerpt), /text b/); // a heading block includes its sub-headings
  assert.doesNotMatch(String(a.excerpt), /text g/);

  const nested = resolveRef({ doc: "d.md", heading: "Alpha > Beta" }, ctx);
  assert.match(String(nested.excerpt), /text b/);
  assert.doesNotMatch(String(nested.excerpt), /text a/);

  const viaQuote = resolveRef({ doc: "d.md", heading: "Renamed", quote: "text g" }, ctx);
  assert.equal(viaQuote.status, "fallback");
  assert.equal(viaQuote.how, "quote");

  assert.equal(resolveRef({ doc: "d.md", lines: [4, 4] }, ctx).how, "lines");
  assert.equal(resolveRef({ doc: "d.md", heading: "Nope" }, ctx).status, "broken");
  assert.equal(resolveRef({ doc: "missing.md", heading: "x" }, ctx).status, "broken");

  const pinned = resolveRef({ doc: "d.md", heading: "Gamma" }, ctx);
  assert.equal(resolveRef({ doc: "d.md", heading: "Gamma", hash: pinned.hash }, ctx).stale, false);
  fs.writeFileSync(path.join(dir, "d.md"), fs.readFileSync(path.join(dir, "d.md"), "utf8").replace("text g", "text g CHANGED"));
  assert.equal(resolveRef({ doc: "d.md", heading: "Gamma", hash: pinned.hash }, ctx).stale, true);
});

test("resolveRef: ./ paths are relative to the feature folder and flagged external", () => {
  const repo = tmp(), feat = path.join(tmp(), "f");
  fs.mkdirSync(feat);
  fs.writeFileSync(path.join(feat, "s.md"), "## H\nbody");
  const r = resolveRef({ doc: "./s.md", heading: "H" }, { repo, featureDir: feat });
  assert.equal(r.status, "ok");
  assert.equal(r.external, true);
  assert.equal(r.file, "./s.md");
});

// ── validation ───────────────────────────────────────────────────────
/** @returns {import("../../types/index.js").Feature} */
const base = () => ({
  id: "f", title: "F",
  components: [{ id: "a", name: "A", planned: "new" }, { id: "b", name: "B", planned: "modified", path: "x.ts" }],
  edges: [{ from: "a", to: "b", type: "calls" }],
});

test("validate: clean feature passes", () => {
  const r = validateFeature(base(), vocab);
  assert.deepEqual(r.errors, []);
});

test("validate: a whole file is a module, not a class or a function", () => {
  const f = base();
  f.components = [
    { id: "a", name: "parser.mjs", kind: "class", path: "lib/parser.mjs", planned: "new" },
    { id: "b", name: "run", kind: "function", path: "lib/run.mjs", planned: "new" },
    { id: "c", name: "run", kind: "function", path: "lib/run.mjs", symbol: "run", planned: "new" },
    { id: "d", name: "parser.mjs", kind: "module", path: "lib/parser.mjs", planned: "new" },
    { id: "e", name: "README", kind: "doc", path: "README.md", planned: "new" },
  ];
  f.edges = []; f.requirements = []; f.questions = []; f.risks = []; f.decisions = []; f.flows = [];
  const w = validateFeature(f, vocab).warnings.filter((x) => /names something inside a file/.test(x));
  assert.equal(w.length, 2);
  assert.match(w[0], /component a: kind "class".*use kind "module"/);
  assert.match(w[1], /component b: kind "function"/);
  assert.ok(vocab.componentKinds.some((k) => k.id === "module") && vocab.componentKinds.some((k) => k.id === "doc"));
});

test("the repository's own maps validate strictly", () => {
  const features = new URL("../../.mapo/features/", import.meta.url);
  for (const id of fs.readdirSync(features)) {
    const feature = JSON.parse(fs.readFileSync(new URL(`${id}/feature.json`, features), "utf8"));
    const r = validateFeature(feature, vocab, { strict: true });
    assert.deepEqual(r.errors, [], id);
  }
});

test("validate: dangling edge, duplicate id and unknown edge type", () => {
  const f = base();
  f.edges?.push({ from: "a", to: "ghost", type: "calls" }, { from: "a", to: "b", type: "made_up" });
  f.components?.push({ id: "a", name: "dup", planned: "new" });
  const r = validateFeature(f, vocab);
  assert.ok(r.errors.some((e) => /unknown target "ghost"/.test(e)));
  assert.ok(r.errors.some((e) => /duplicate id "a"/.test(e)));
  assert.ok(r.warnings.some((w) => /made_up/.test(w)));
  assert.ok(validateFeature(f, vocab, { strict: true }).errors.some((e) => /made_up/.test(e)));
});

test("validate: resolved question needs a decision; question affects must exist", () => {
  const f = base();
  f.questions = [{ id: "q", text: "?", status: "resolved", affects: ["nope"] }];
  const r = validateFeature(f, vocab);
  assert.ok(r.warnings.some((w) => /resolved without a decision/.test(w)));
  assert.ok(r.errors.some((e) => /unknown target "nope"/.test(e)));
});

// ── model ────────────────────────────────────────────────────────────
test("driftOf", () => {
  assert.equal(driftOf("new", "new"), "as-planned");
  assert.equal(driftOf("new", "unbuilt"), "not-built");
  assert.equal(driftOf("new", "unbuilt", true), "deferred");
  assert.equal(driftOf("untouched", "modified"), "unplanned-change");
  assert.equal(driftOf("unplanned", "new"), "unplanned");
  assert.equal(driftOf("modified", "new"), "status-mismatch");
  assert.equal(driftOf("modified", "untouched"), "not-changed");
  assert.equal(driftOf("modified", "missing"), "path-missing");
});

test("expandEdges: convenience fields become edges, duplicates collapse", () => {
  const edges = expandEdges(partial({
    components: [], edges: [{ from: "a", to: "b", type: "calls" }],
    requirements: [{ id: "R", satisfiedBy: ["a"], verifiedBy: ["t"] }],
    questions: [{ id: "Q", affects: ["a"], resolvedBy: "D" }],
    decisions: [{ id: "D", resolves: ["Q"] }],
  }));
  const keys = edges.map((e) => `${e.from}>${e.to}:${e.type}`).sort();
  assert.deepEqual(keys, ["Q>D:resolved_by", "Q>a:affects", "a>R:satisfies", "a>b:calls", "t>R:verifies"]);
});

test("mergeVocabulary: extra entries merge by id", () => {
  const v = mergeVocabulary(vocab, { edgeTypes: [{ id: "calls", description: "override" }, { id: "brand_new", dimension: "dynamic" }] });
  assert.equal(v.edgeTypes.find((t) => t.id === "calls")?.description, "override");
  assert.equal(v.edgeTypes.find((t) => t.id === "calls")?.dimension, "control_flow");
  assert.ok(v.edgeTypes.some((t) => t.id === "brand_new"));
});

// ── util / build ─────────────────────────────────────────────────────
test("scriptSafeJson never emits '<' or raw line separators; toPosix converts backslashes", () => {
  const out = scriptSafeJson({ s: "</script><b>" + String.fromCharCode(0x2028) });
  assert.ok(!out.includes("<"));
  assert.ok(!out.includes(String.fromCharCode(0x2028)));
  assert.equal(JSON.parse(out).s, "</script><b>" + String.fromCharCode(0x2028));
  assert.equal(toPosix("a\\b\\c"), "a/b/c");
});

test("renderHtml: inlines the model and survives '$&' in the data", () => {
  const model = buildModel({ feature: { id: "f", title: "T $& </script> x" }, vocabulary: vocab, derived: null });
  const html = renderHtml(model);
  assert.ok(html.includes("const MODEL = {"));
  const scriptCount = JSON.parse(fs.readFileSync(new URL("../../viewer/manifest.json", import.meta.url), "utf8")).scripts.length;
  assert.equal((html.match(/<\/script>/g) || []).length, 1 + scriptCount); // the model, then exactly the scripts the manifest lists
  assert.ok(!html.includes("<" + "!--"), "no HTML comment opener may reach an inlined script");
  assert.ok(!html.includes("/*__MODEL__*/"));
  // no template placeholder of any kind may survive a build (a slot missing from the replacement table would silently drop a script)
  assert.deepEqual(html.match(/\/\*__[A-Z_]+__\*\/|<!--__[A-Z_]+__-->|data-theme-slot/g) || [], []);
});

// ── end to end on a throwaway git repo ───────────────────────────────
function git(cwd, ...args) {
  return execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], { cwd, encoding: "utf8" }).trim();
}

test("refreshFeature: actual status, history, unmapped files and refs from a real repo", () => {
  const repo = tmp();
  git(repo, "init", "-q");
  fs.mkdirSync(path.join(repo, "src"));
  fs.writeFileSync(path.join(repo, "src", "old.ts"), "export function oldFn() {\n  return 1;\n}\n");
  fs.writeFileSync(path.join(repo, "src", "keep.ts"), "export const keep = 1;\n");
  git(repo, "add", "-A"); git(repo, "commit", "-qm", "baseline");

  fs.writeFileSync(path.join(repo, "src", "new.ts"), "export function brandNew() {\n  return 2;\n}\n");
  fs.writeFileSync(path.join(repo, "src", "old.ts"), "export function oldFn() {\n  return 1;\n}\n\nexport function addedLater() {\n  return 3;\n}\n");
  fs.writeFileSync(path.join(repo, "src", "stray.ts"), "export const stray = 1;\n");
  fs.mkdirSync(path.join(repo, "docs"));
  fs.writeFileSync(path.join(repo, "docs", "n.md"), "noise");
  fs.writeFileSync(path.join(repo, "spec.md"), "## Why\nbecause\n");
  git(repo, "add", "-A"); git(repo, "commit", "-qm", "feature work");
  const sha = git(repo, "rev-parse", "HEAD");

  const feature = {
    id: "t", title: "T",
    commits: { items: [{ sha }] },
    components: [
      { id: "new", name: "new", path: "src/new.ts", planned: "new" },
      { id: "old", name: "old", path: "src/old.ts", planned: "modified" },
      { id: "oldfn", name: "oldFn", path: "src/old.ts", symbol: "oldFn", planned: "untouched" },
      { id: "added", name: "addedLater", path: "src/old.ts", symbol: "addedLater", planned: "new" },
      { id: "keep", name: "keep", path: "src/keep.ts", planned: "untouched" },
      { id: "later", name: "later", planned: "new" },
      { id: "wrong", name: "wrong", path: "src/nope.ts", planned: "modified" },
    ],
    requirements: [{ id: "R", text: "r", refs: [{ doc: "spec.md", heading: "Why" }] }],
  };
  const env = { repo, config: { ignore: ["docs/**"] } };
  const d = refreshFeature({ feature, env, featureDir: repo });

  const actual = Object.fromEntries(Object.entries(d.components).map(([k, v]) => [k, v.actual]));
  assert.deepEqual(actual, { new: "new", old: "modified", oldfn: "untouched", added: "new", keep: "untouched", later: "unbuilt", wrong: "missing" });
  assert.deepEqual(d.unmapped.map((u) => u.path), ["spec.md", "src/stray.ts"]); // docs/** ignored; claimed files excluded
  assert.equal(d.refs["R#0"].status, "ok");
  assert.ok(d.warnings.some((w) => /src\/nope\.ts/.test(w)));
  assert.equal(d.components.old.history?.some((h) => h.inFeature), true);
});

test("resolveEnv: data folder and repo come from flags, env or .env", () => {
  const cwd = tmp();
  fs.writeFileSync(path.join(cwd, ".env"), "MAPO_DIR=.cmx\nMAPO_REPO=../elsewhere\n");
  const e = resolveEnv({}, cwd);
  assert.equal(e.dir, path.join(cwd, ".cmx"));
  assert.equal(e.repo, path.resolve(cwd, "../elsewhere"));
  const f = resolveEnv({ dir: "other" }, cwd);
  assert.equal(f.dir, path.join(cwd, "other"));
});

test("loadVocabulary: repo vocabulary.json extends the default", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "vocabulary.json"), JSON.stringify({ edgeTypes: [{ id: "owns", dimension: "structure" }] }));
  assert.ok(loadVocabulary({ dir }).edgeTypes.some((t) => t.id === "owns"));
});

// ── embedded diffs, source and blame ─────────────────────────────────
import { capLines, splitPatchByFile, parseBlame, parseLogPatches } from "../../core/diff.cjs";

test("splitPatchByFile: per-file diffs without headers, with counts", () => {
  const patch = [
    "diff --git a/a.txt b/a.txt", "index 111..222 100644", "--- a/a.txt", "+++ b/a.txt", "@@ -1,2 +1,2 @@", " same", "-old", "+new",
    "diff --git a/b.txt b/b.txt", "new file mode 100644", "--- /dev/null", "+++ b/b.txt", "@@ -0,0 +1,2 @@", "+one", "+two",
  ].join("\n");
  const files = splitPatchByFile(patch);
  assert.deepEqual(files.map((f) => [f.path, f.add, f.del]), [["a.txt", 1, 1], ["b.txt", 2, 0]]);
  assert.ok(files[0].diff.startsWith("@@ -1,2 +1,2 @@"));
  assert.ok(!files[0].diff.includes("index 111"));
});

test("capLines reports omitted lines", () => {
  assert.deepEqual(capLines("a\nb\nc", 5), { text: "a\nb\nc", omitted: 0 });
  assert.deepEqual(capLines("a\nb\nc\nd", 2), { text: "a\nb", omitted: 2 });
});

test("parseBlame: one sha per line in order", () => {
  const sha1 = "a".repeat(40), sha2 = "b".repeat(40);
  const out = [`${sha1} 1 1 2`, "author x", "\tline one", `${sha1} 2 2`, "\tline two", `${sha2} 9 3 1`, "author y", "\tline three"].join("\n");
  assert.deepEqual(parseBlame(out).map((b) => [b.sha[0], b.line]), [["a", 1], ["a", 2], ["b", 3]]);
});

test("parseLogPatches: header line + scoped diff per record", () => {
  const out = ["\x1eH1\x1fx", "", "diff --git a/f b/f", "--- a/f", "+++ b/f", "@@ -1 +1 @@", "-a", "+b", "\x1eH2\x1fy", "", "diff --git a/f b/f", "--- a/f", "+++ b/f", "@@ -2 +2 @@", "-c", "+d"].join("\n");
  const recs = parseLogPatches(out);
  assert.equal(recs.length, 2);
  assert.equal(recs[0].header, "H1\x1fx");
  assert.match(recs[1].diff, /^@@ -2 \+2 @@\n-c\n\+d$/);
});

test("refreshFeature embeds patches, scoped history diffs, source with blame; pushed is unknown without remotes", () => {
  const repo = tmp();
  git(repo, "init", "-q");
  fs.writeFileSync(path.join(repo, "a.ts"), "export function one() {\n  return 1;\n}\n\nexport function two() {\n  return 2;\n}\n");
  git(repo, "add", "-A"); git(repo, "commit", "-qm", "baseline");
  fs.writeFileSync(path.join(repo, "a.ts"), "export function one() {\n  return 1;\n}\n\nexport function two() {\n  return 22;\n}\n");
  fs.writeFileSync(path.join(repo, "secret.txt"), "do not embed\n");
  git(repo, "add", "-A"); git(repo, "commit", "-qm", "change two\n\nbody text here");
  const sha = git(repo, "rev-parse", "HEAD");
  const feature = {
    id: "t", title: "T", commits: { items: [{ sha }] },
    components: [{ id: "two", name: "two", path: "a.ts", symbol: "two", planned: "modified" }, { id: "one", name: "one", path: "a.ts", symbol: "one", planned: "untouched" }],
  };
  const d = refreshFeature({ feature, env: { repo, config: { ignore: ["secret.txt"] } }, featureDir: repo });

  const c = d.commits[0];
  assert.equal(c.body, "body text here");
  assert.equal(c.pushed, null);
  assert.equal(d.repo.hasRemoteRefs, false);
  const a = c.patch.find((f) => f.path === "a.ts");
  assert.match(String(a?.diff), /\+  return 22;/);
  assert.equal(c.patch.find((f) => f.path === "secret.txt")?.ignored, true);
  assert.equal(c.patch.find((f) => f.path === "secret.txt")?.diff, undefined);

  const two = d.components.two;
  assert.equal(two.history?.[0].inFeature, true);
  assert.match(two.history?.[0].diff, /return 22/);
  // scoped to the symbol's range. Newer git prints the enclosing function's line in each "@@" hunk header, so only the body counts.
  assert.doesNotMatch(two.history?.[0].diff.split("\n").filter((l) => !l.startsWith("@@")).join("\n"), /function one/);
  assert.deepEqual(two.source?.lines, ["export function two() {", "  return 22;", "}"]);
  assert.equal(two.source?.start, 5);
  assert.deepEqual(two.source?.blame.map((i) => two.source?.shas[i].inFeature), [false, true, false]); // only the changed line is attributed to the feature
});

test("a whole-file component keeps its blame: the final newline does not add a line", () => {
  const repo = tmp();
  git(repo, "init", "-q");
  fs.writeFileSync(path.join(repo, "doc.md"), "# Title\n\nold text\n");
  git(repo, "add", "-A"); git(repo, "commit", "-qm", "baseline");
  fs.writeFileSync(path.join(repo, "doc.md"), "# Title\n\nnew text\n");
  git(repo, "add", "-A"); git(repo, "commit", "-qm", "edit");
  const sha = git(repo, "rev-parse", "HEAD");
  const feature = { id: "t", title: "T", commits: { items: [{ sha }] }, components: [{ id: "doc", name: "doc", path: "doc.md", planned: "modified" }] };
  const s = refreshFeature({ feature, env: { repo, config: {} }, featureDir: repo }).components.doc.source;
  assert.deepEqual(s?.lines, ["# Title", "", "new text"]);
  assert.equal(s?.total, 3);
  assert.deepEqual(s?.blame.map((i) => s.shas[i].inFeature), [false, false, true]);
});

test("refreshFeature caps embedded diffs and says how much was cut", () => {
  const repo = tmp();
  git(repo, "init", "-q");
  fs.writeFileSync(path.join(repo, "big.txt"), "x\n");
  git(repo, "add", "-A"); git(repo, "commit", "-qm", "base");
  fs.writeFileSync(path.join(repo, "big.txt"), Array.from({ length: 50 }, (_, i) => `line ${i}`).join("\n") + "\n");
  git(repo, "add", "-A"); git(repo, "commit", "-qm", "grow");
  const sha = git(repo, "rev-parse", "HEAD");
  const d = refreshFeature({ feature: { id: "t", title: "T", commits: { items: [{ sha }] }, components: [] }, env: { repo, config: { maxDiffLinesPerFile: 10 } }, featureDir: repo });
  const f = d.commits[0].patch[0];
  assert.equal(f.diff?.split("\n").length, 10);
  assert.ok((f.omitted ?? 0) > 40);
});

test("every script of the page is syntactically valid and references no removed helpers", async () => {
  const vm = await import("node:vm");
  const manifest = JSON.parse(fs.readFileSync(new URL("../../viewer/manifest.json", import.meta.url), "utf8"));
  for (const f of manifest.scripts) {
    const js = fs.readFileSync(new URL("../../" + f, import.meta.url), "utf8");
    assert.doesNotThrow(() => new vm.Script(js), f);
    assert.ok(!js.includes("commitRows("), f);
    assert.ok(!js.includes("isAbs("), f);
  }
});

test("local-only detection: pushed commits are true, unpushed are false, and the diff is still embedded", () => {
  const bare = tmp();
  git(bare, "init", "--bare", "-q");
  const repo = tmp();
  git(repo, "init", "-q");
  git(repo, "remote", "add", "origin", bare);
  fs.writeFileSync(path.join(repo, "f.txt"), "one\n");
  git(repo, "add", "-A"); git(repo, "commit", "-qm", "pushed commit");
  const pushed = git(repo, "rev-parse", "HEAD");
  git(repo, "push", "-q", "-u", "origin", "HEAD:refs/heads/main");
  fs.writeFileSync(path.join(repo, "f.txt"), "one\ntwo\n");
  git(repo, "add", "-A"); git(repo, "commit", "-qm", "local only commit");
  const local = git(repo, "rev-parse", "HEAD");

  const d = refreshFeature({ feature: { id: "t", title: "T", commits: { items: [{ sha: pushed }, { sha: local }] }, components: [{ id: "f", name: "f", path: "f.txt", planned: "modified" }] }, env: { repo, config: {} }, featureDir: repo });
  const bySha = Object.fromEntries(d.commits.map((c) => [c.sha, c]));
  assert.equal(d.repo.hasRemoteRefs, true);
  assert.equal(bySha[pushed].pushed, true);
  assert.equal(bySha[local].pushed, false);
  assert.match(String(bySha[local].patch[0].diff), /\+two/); // unpushed work is readable in the tool
  assert.equal(d.components.f.history?.find((h) => h.sha === local)?.pushed, false);
});
