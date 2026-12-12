import { test } from "node:test";
import assert from "node:assert/strict";
import { partial } from "../fakes.mjs";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { driftOf } from "../../core/model.cjs";

const require = createRequire(import.meta.url);
const B = require("../../viewer/badges.cjs");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

test("drift marks: a symbol for each kind of difference, none where the box already says it", () => {
  assert.deepEqual(["unplanned", "unplanned-change"].map((d) => B.driftMark(d)?.glyph), ["+", "+"]);
  assert.deepEqual(["status-mismatch", "not-changed"].map((d) => B.driftMark(d)?.glyph), ["≠", "≠"]);
  assert.equal(B.driftMark("path-missing")?.glyph, "✕");
  for (const d of ["as-planned", "not-built", undefined, "nonsense"]) assert.equal(B.driftMark(String(d)), null, String(d));
  assert.equal(B.driftMark("deferred")?.icon, "deferred", "postponed on purpose has its own mark: the dashed box only says it is not built");
  for (const m of Object.values(B.DRIFT_MARKS)) assert.ok(["q", "warn", "risk", "muted"].includes(m.tone) && m.label.length > 8);
});

test("every drift the model can produce is either marked or deliberately not", () => {
  const planned = ["new", "modified", "deleted", "untouched", "unplanned"], actual = ["new", "modified", "deleted", "untouched", "unbuilt", "missing"];
  const seen = new Set();
  for (const p of planned) for (const a of actual) for (const def of [false, true]) seen.add(driftOf(p, a, def));
  const quiet = new Set(["as-planned", "not-built"]);
  for (const d of seen) assert.ok(quiet.has(d) || B.driftMark(d), `${d} has neither a mark nor a reason not to`);
});

test("size: three levels from the lines the feature wrote, none for zero", () => {
  assert.deepEqual([0, 1, 19, 20, 99, 100, 5000].map((n) => B.sizeOf(n).level), [0, 1, 1, 2, 2, 3, 3]);
  assert.equal(B.sizeOf(42).word, "medium");
  assert.equal(B.sizeOf(0).word, "none");
  assert.equal(B.sizeOf(-3).level, 0);
});

test("changeLines: lines whose last change is a feature commit, else the file's added lines, else nothing", () => {
  const source = { blame: [0, 1, 1, 2, 0], shas: [{ inFeature: true }, { inFeature: false }, { inFeature: true }] };
  assert.equal(B.changeLines(partial({ source })), 3, "lines 0, 3 and 4... (shas 0 and 2 are the feature's)");
  assert.equal(B.changeLines(partial({ source: { blame: [], shas: [] }, add: 12 })), 12, "no blame: the added lines");
  assert.equal(B.changeLines({ add: 0 }), 0);
  assert.equal(B.changeLines({}), 0);
  assert.equal(B.changeLines(null), 0);
  assert.equal(B.changeLines(partial({ source: { blame: [5], shas: [] } })), 0, "a blame index with no commit is not counted");
});

test("status line: one sentence per drift, in the right tone, naming the plan when it differs", () => {
  const line = (planned, actual, deferred) => B.statusLine({ planned, actual, drift: driftOf(planned, actual, deferred), deferred });
  assert.deepEqual([line("new", "new").text, line("new", "new").tone], ["New · as planned", "plan"]);
  assert.equal(line("modified", "modified").text, "Modified · as planned");
  assert.equal(line("untouched", "untouched").text, "Unchanged · as planned");
  assert.equal(line("untouched", "unbuilt").text, "No code · as planned");
  assert.deepEqual([line("new", "unbuilt").text, line("new", "unbuilt").tone], ["Not built yet · design says new", "risk"]);
  assert.deepEqual([line("new", "unbuilt", true).text, line("new", "unbuilt", true).tone], ["Not built · postponed on purpose", "muted"]);
  assert.deepEqual([line("unplanned", "new").text, line("unplanned", "new").tone], ["New · not in the design", "q"]);
  assert.equal(line("untouched", "modified").text, "Modified · the design left it alone");
  assert.deepEqual([line("new", "modified").text, line("new", "modified").tone], ["Modified · design said new", "warn"]);
  assert.deepEqual([line("modified", "untouched").text, line("modified", "untouched").tone], ["Unchanged · design said modified", "warn"]);
  assert.deepEqual([line("new", "missing").text, line("new", "missing").tone], ["Path not found", "risk"]);
  assert.match(line("new", "modified").detail, /design said: new.*git shows: modified/i);
});

test("status line: a quiet tone exactly where nothing differs, and every drift has a sentence", () => {
  const planned = ["new", "modified", "deleted", "untouched", "unplanned"], actual = ["new", "modified", "deleted", "untouched", "unbuilt", "missing"];
  for (const p of planned) for (const a of actual) for (const def of [false, true]) {
    const drift = driftOf(p, a, def), s = B.statusLine({ planned: p, actual: a, drift, deferred: def });
    assert.ok(s.text.length > 3 && s.detail.length > 10, `${p}/${a}`);
    assert.equal(s.tone === "plan", drift === "as-planned", `${p}/${a}: ${drift} -> ${s.tone}`);
  }
});

test("test marks: covered when every requirement it serves has a built test, uncovered when one has none", () => {
  const built = new Set(["impl", "impl2", "test1", "shared"]);
  const isBuilt = (id) => built.has(id);
  const reqs = [
    { id: "R1", satisfiedBy: ["impl", "shared"], verifiedBy: ["test1"] },
    { id: "R2", satisfiedBy: ["impl2", "shared"], verifiedBy: [] },
    { id: "R3", satisfiedBy: ["notbuilt"], verifiedBy: ["test1"] },
    { id: "R4", satisfiedBy: ["impl2"], verifiedBy: ["notbuilt"] },
  ];
  const m = B.testMarks(partial(reqs), isBuilt);
  assert.deepEqual([m.get("impl")?.state, m.get("impl")?.covered, m.get("impl")?.uncovered], ["covered", ["R1"], []]);
  assert.equal(m.get("impl2")?.state, "uncovered");
  assert.deepEqual(m.get("impl2")?.uncovered, ["R2", "R4"], "a test that is not built is no test");
  assert.equal(m.get("shared")?.state, "uncovered", "one requirement without a test is enough");
  assert.deepEqual(m.get("shared")?.covered, ["R1"]);
  assert.equal(m.has("notbuilt"), false, "an unbuilt component gets no mark");
  assert.equal(m.has("test1"), false, "a component no requirement names gets none");
  assert.equal(B.testMarks(undefined, isBuilt).size, 0);
});

const TONES = ["q", "warn", "risk", "ok", "muted"];

test("icons: every mark and every drift mark has one, drawn as paths on the 16 box, never as text", () => {
  for (const [name, m] of [...Object.entries(B.MARKS), ...Object.entries(B.DRIFT_MARKS)]) {
    assert.ok(B.ICONS[m.icon], `${name} names an icon that is not there`);
    assert.ok(TONES.includes(m.tone), `${name}: tone ${m.tone}`);
    assert.ok(m.label.length >= 8, name);
    assert.deepEqual(B.markOf(name), { icon: m.icon, tone: m.tone, label: m.label });
  }
  for (const [name, ic] of Object.entries(B.ICONS)) {
    for (const d of [ic.outline, ...ic.paths]) {
      assert.match(d, /^[MmLlHhVvAaCcZz0-9., -]+$/, `${name}: a path is only drawing commands`);
      for (const n of d.match(/-?d+(.d+)?/g) || []) assert.ok(Math.abs(Number(n)) <= 16, `${name}: ${n} is off the box`);
    }
    for (const [cx, cy] of ic.dots) assert.ok(cx > 0 && cx < 16 && cy > 0 && cy < 16, name);
  }
  assert.equal(B.markOf("nothing here"), null);
});

test("icons: a question and a risk differ without colour (a circle and a triangle), and a postponed one is dashed", () => {
  assert.notEqual(B.ICONS.question.outline, B.ICONS.risk.outline);
  assert.equal(B.ICONS.deferred.dashed, true);
  assert.notEqual(B.MARKS.question.tone, B.MARKS.risk.tone);
  assert.equal(B.markOf("tested")?.tone, "ok");
  assert.equal(B.markOf("untested")?.tone, "warn");
});

test("badges.cjs contains nothing that could break an inlined script", () => {
  const src = fs.readFileSync(path.join(root, "viewer", "badges.cjs"), "utf8");
  assert.ok(!/<\/script/i.test(src));
  assert.ok(!src.includes("<" + "!--"));
});
