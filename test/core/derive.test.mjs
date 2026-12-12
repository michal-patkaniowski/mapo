// The rules of the derived layer that need no git and no files (core/derive.cjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { partial } from "../fakes.mjs";
import { settingsOf, linkTemplates, embedPatch, unmappedFiles, opsOn, actualWhenAbsent, actualOfFile, sourceWindow, blameIndex } from "../../core/derive.cjs";

test("settingsOf: the defaults, and the config's own values, with ignore as patterns", () => {
  const d = settingsOf();
  assert.deepEqual([d.historyLimit, d.ignore, d.caps], [12, [], { fileDiff: 400, commitDiff: 1500, historyDiff: 160, source: 400 }]);
  const s = settingsOf({ historyLimit: 3, ignore: ["docs/**"], maxDiffLinesPerFile: 5, maxCommitDiffLines: 9, maxHistoryDiffLines: 7, maxSourceLines: 2 });
  assert.equal(s.historyLimit, 3);
  assert.ok(s.ignore[0].test("docs/a/b.md") && !s.ignore[0].test("src/a.md"));
  assert.deepEqual(s.caps, { fileDiff: 5, commitDiff: 9, historyDiff: 7, source: 2 });
});

test("linkTemplates: github over ssh or https, explicit templates win, anything else gives none", () => {
  const gh = { blob: "https://github.com/o/r/blob/{sha}/{path}#L{line}", commit: "https://github.com/o/r/commit/{sha}" };
  assert.deepEqual(linkTemplates("git@github.com:o/r.git"), gh);
  assert.deepEqual(linkTemplates("https://github.com/o/r"), gh);
  assert.deepEqual(linkTemplates("https://example.com/o/r.git"), { blob: null, commit: null });
  assert.deepEqual(linkTemplates(null), { blob: null, commit: null });
  assert.deepEqual(linkTemplates("git@github.com:o/r.git", { blob: "B" }), { blob: "B", commit: null });
});

const caps = (o) => ({ fileDiff: 400, commitDiff: 1500, historyDiff: 160, source: 400, ...o });

test("embedPatch: ignored files have no diff, a file is cut to its cap, and the commit's budget runs out", () => {
  const info = { files: [{ path: "a", status: "A" }, { path: "b", status: "M" }, { path: "c", status: "M" }, { path: "i/x", status: "M" }] };
  const diff = (n) => Array.from({ length: n }, (_, i) => `+${i}`).join("\n");
  const patch = [{ path: "a", add: 6, del: 0, diff: diff(6) }, { path: "i/x", add: 1, del: 0, diff: "+z" }, { path: "b", add: 6, del: 0, diff: diff(6) }, { path: "c", add: 2, del: 0, diff: diff(2) }, { path: "d", add: 1, del: 0, diff: "+q" }];
  const out = embedPatch(partial(info), patch, { ignore: [/^i\//], caps: caps({ fileDiff: 4, commitDiff: 6 }) });
  assert.deepEqual(out.map((p) => [p.path, p.status, p.ignored ?? false, p.omitted, p.diff?.split("\n").length]), [
    ["a", "A", false, 2, 4],        // cut to the file cap
    ["i/x", "M", true, undefined, undefined],
    ["b", "M", false, 4, 2],        // only 2 lines of the commit's budget of 6 were left
    ["c", "M", false, 2, 0 + 1],    // the budget is spent: listed, not shown
    ["d", "M", false, 1, 1],        // a file git did not list a status for is M
  ]);
  assert.equal(out[3].diff, "");
});

test("unmappedFiles: changed by the feature, claimed by no component, not ignored; added wins; sorted", () => {
  const commits = [
    { sha: "1", files: [{ path: "z.js", status: "M", add: 1, del: 0 }, { path: "claimed.js", status: "M", add: 1, del: 0 }, { path: "docs/n.md", status: "M", add: 1, del: 0 }] },
    { sha: "2", files: [{ path: "z.js", status: "A", add: 2, del: 1 }, { path: "a.js", status: "M", add: 1, del: 1 }] },
  ];
  assert.deepEqual(unmappedFiles(commits, new Set(["claimed.js"]), [/^docs\//]), [
    { path: "a.js", status: "M", commits: ["2"], add: 1, del: 1 },
    { path: "z.js", status: "A", commits: ["1", "2"], add: 3, del: 1 },
  ]);
});

test("status of a component from what the feature's commits did to its file", () => {
  const commits = [{ files: [{ path: "p", status: "M" }, { path: "q", status: "D" }] }, { files: [{ path: "p", status: "A" }] }];
  assert.deepEqual(opsOn(partial(commits), "p"), ["M", "A"]);
  assert.equal(actualOfFile([]), "untouched");
  assert.equal(actualOfFile(["M"]), "modified");
  assert.equal(actualOfFile(["M", "A"]), "new");
  assert.equal(actualWhenAbsent(["M", "D"]), "deleted");
  assert.equal(actualWhenAbsent([]), "missing");
});

test("sourceWindow: the region or the whole file, a final newline is not a line, and the cap", () => {
  const text = "a\nb\nc\nd\n";
  assert.deepEqual({ ...sourceWindow(text, null, 100), all: undefined }, { all: undefined, start: 1, end: 4, last: 4 });
  assert.deepEqual({ ...sourceWindow(text, { start: 2, end: 99 }, 100), all: undefined }, { all: undefined, start: 2, end: 4, last: 4 });
  assert.equal(sourceWindow(text, null, 2).last, 2);
  assert.equal(sourceWindow(text, { start: 3, end: 4 }, 1).last, 3);
  assert.deepEqual(sourceWindow("only", null, 9).all, ["only"]);
  assert.deepEqual(sourceWindow("a\r\nb", null, 9).all, ["a", "b"]);
});

test("blameIndex: each line points at a distinct commit by number; a blame of the wrong length is dropped", () => {
  const w = { start: 1, last: 3 };
  const seen = [];
  const r = blameIndex(partial([{ sha: "x" }, { sha: "y" }, { sha: "x" }]), w, (s) => { seen.push(s); return partial({ sha: s }); });
  assert.deepEqual(r, { shas: [{ sha: "x" }, { sha: "y" }], blame: [0, 1, 0] });
  assert.deepEqual(seen, ["x", "y"], "each commit is described once");
  assert.deepEqual(blameIndex(partial([{ sha: "x" }]), w, (s) => partial({ sha: s })).blame, []);
});
