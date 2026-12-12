import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const N = require("../../viewer/nav.cjs");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

const comp = (id, dtab = "overview") => ({ type: "component", id, dtab });
const none = { type: null, id: null };

test("visit: a different thing is a new stop; going back and forward moves between them", () => {
  const t = N.create();
  t.init(none);
  assert.equal(t.visit(comp("a")), "push");
  assert.equal(t.visit(comp("b")), "push");
  assert.equal(t.length, 3);
  assert.equal(t.canBack(), true);
  assert.equal(t.canForward(), false);
  assert.equal(t.goBy(-1)?.entry.id, "a");
  assert.equal(t.canForward(), true);
  assert.equal(t.goBy(1)?.entry.id, "b");
});

test("visit: the same thing again, another tab of it, and another step of the same flow only update the stop", () => {
  const t = N.create();
  t.init(none);
  t.visit(comp("a"));
  assert.equal(t.visit(comp("a")), "replace");
  assert.equal(t.visit(comp("a", "code")), "replace");
  assert.equal(t.current()?.entry.dtab, "code");
  t.visit({ type: "flow", id: "f" });
  for (const s of ["f.s1", "f.s2", "f.s3"]) assert.equal(t.visit({ type: "step", id: s }), "replace");
  assert.equal(t.length, 3, "none, a, the flow");
  assert.equal(t.goBy(-1)?.entry.id, "a");
});

test("visit: clearing the selection is a stop that can be undone, and clearing twice is one", () => {
  const t = N.create();
  t.init(none);
  t.visit(comp("a"));
  assert.equal(t.visit(none), "push");
  assert.equal(t.visit(none), "replace");
  assert.equal(t.goBy(-1)?.entry.id, "a");
});

test("visit after going back drops what was ahead", () => {
  const t = N.create();
  t.init(none);
  t.visit(comp("a")); t.visit(comp("b"));
  t.goBy(-1);
  t.visit(comp("c"));
  assert.equal(t.canForward(), false);
  assert.deepEqual(t.recent(10).map((s) => s.entry.id), ["c", "a", null]);
});

test("goBy outside the trail does not move", () => {
  const t = N.create();
  t.init(none);
  assert.equal(t.goBy(-1), null);
  assert.equal(t.goBy(1), null);
  assert.equal(t.can(-1), false);
  assert.equal(t.current()?.index, 0);
});

test("the trail is capped, and seq numbers survive the cut", () => {
  const t = N.create({ cap: 5 });
  t.init(none);
  for (let k = 0; k < 9; k++) t.visit(comp("c" + k));
  assert.equal(t.length, 5);
  const seqs = t.recent(10).map((s) => s.seq);
  assert.deepEqual(seqs, [10, 9, 8, 7, 6]);
  assert.equal(t.goToSeq(7)?.entry.id, "c5");
  assert.equal(t.goToSeq(2), null, "dropped");
  assert.equal(t.goToSeq(7)?.index, 1);
});

test("recent lists the stops up to the current one, newest first, with how far back each is", () => {
  const t = N.create();
  t.init(none);
  t.visit(comp("a")); t.visit(comp("b")); t.visit(comp("c"));
  t.goBy(-1);
  const r = t.recent(10);
  assert.deepEqual(r.map((s) => [s.entry.id, s.delta, s.current]), [["b", 0, true], ["a", -1, false], [null, -2, false]]);
  assert.equal(t.recent(2).length, 2);
});

test("patch adds to the current stop; a replace by the same thing starts it afresh", () => {
  const t = N.create();
  t.init(none);
  t.visit(comp("a"));
  t.patch({ scroll: 420 });
  assert.equal(t.current()?.entry.scroll, 420);
  t.visit(comp("a", "code"));
  assert.equal(t.current()?.entry.scroll, undefined);
});

test("snapshot and restore round trip; garbage is refused", () => {
  const t = N.create();
  t.init(none);
  t.visit(comp("a")); t.visit(comp("b", "history")); t.goBy(-1);
  const snap = JSON.parse(JSON.stringify(t.snapshot()));
  const u = N.create();
  assert.equal(u.restore(snap), true);
  assert.equal(u.current()?.entry.id, "a");
  assert.equal(u.canForward(), true);
  assert.equal(u.goBy(1)?.entry.dtab, "history");
  u.visit(comp("z"));
  assert.ok((u.current()?.seq ?? 0) > 3, "new stops never reuse a seq");
  for (const bad of [null, {}, { v: 1, list: [], i: 0, next: 1 }, { v: 1, list: [{ seq: "x", entry: {} }], i: 0, next: 2 }, { v: 1, list: [{ seq: 1, entry: { type: 3 } }], i: 0, next: 2 }, { v: 1, list: [{ seq: 1, entry: { type: null } }], i: 5, next: 2 }]) {
    const v = N.create(); v.init(none);
    assert.equal(v.restore(bad), false);
    assert.equal(v.length, 1, "left alone");
  }
});

test("restore with a longer trail than the cap keeps the newest and the right stop", () => {
  const big = N.create({ cap: 100 });
  big.init(none);
  for (let k = 0; k < 20; k++) big.visit(comp("c" + k));
  const snap = big.snapshot();
  const small = N.create({ cap: 5 });
  assert.equal(small.restore(snap), true);
  assert.equal(small.length, 5);
  assert.equal(small.current()?.entry.id, "c19");
});

test("hash: round trip, with ids that need encoding", () => {
  for (const e of [
    { type: "component", id: "parser" },
    { type: "component", id: "parser", dtab: "code" },
    { type: "component", id: "a&b=c d/é#1", dtab: "history" },
    { type: "commit", id: "3f2a9c1", comp: "parser" },
    { type: "step", id: "flow.s1", dtab: "code" },
  ]) assert.deepEqual(N.fromHash(N.toHash(e)), e);
  assert.equal(N.toHash(none), "");
  assert.equal(N.toHash({ type: "component", id: "x", dtab: "overview" }), "#component:x", "the default tab is not written");
});

test("hash: old links still work, and junk is refused or ignored", () => {
  assert.deepEqual(N.fromHash("#component:parser"), { type: "component", id: "parser" });
  assert.deepEqual(N.fromHash("#question:Q1"), { type: "question", id: "Q1" });
  assert.equal(N.fromHash(""), null);
  assert.equal(N.fromHash("#nothing"), null);
  assert.equal(N.fromHash("#component:"), null);
  assert.equal(N.fromHash("#component:%E0%A4%A"), null, "malformed escape");
  assert.deepEqual(N.fromHash("#component:x&tab=evil&what"), { type: "component", id: "x" }, "unknown tab and bare words are ignored");
});

test("nav.cjs contains nothing that could break an inlined script", () => {
  const src = fs.readFileSync(path.join(root, "viewer", "nav.cjs"), "utf8");
  assert.ok(!/<\/script/i.test(src));
  assert.ok(!/<!--/.test(src));
});
