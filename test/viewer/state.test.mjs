// What the page knows about a model and what the reader has chosen, without a page (viewer/state.cjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { defined, partial } from "../fakes.mjs";
import { createRequire } from "node:module";
import { buildModel } from "../../core/model.cjs";

const require = createRequire(import.meta.url);
const State = require("../../viewer/state.cjs");
const Badges = require("../../viewer/badges.cjs");

const vocabulary = { dimensions: [{ id: "dynamic", label: "Dynamic", color: "#aaa" }], edgeTypes: [{ id: "calls", dimension: "dynamic" }], componentKinds: [{ id: "function", glyph: "ƒ" }] };
const feature = {
  id: "f", title: "T",
  components: [
    { id: "a", name: "a", kind: "function", path: "a.js", planned: "new" },
    { id: "b", name: "b", kind: "function", path: "b.js", planned: "new" },
    { id: "t", name: "t", kind: "function", path: "t.js", planned: "new" },
    { id: "later", name: "later", planned: "new" },
  ],
  edges: [{ from: "a", to: "b", type: "calls" }, { from: "a", to: "later", type: "calls" }],
  requirements: [{ id: "R1", text: "r", satisfiedBy: ["a"], verifiedBy: ["t"] }, { id: "R2", text: "r2", satisfiedBy: ["a"] }, { id: "R3", text: "r3", satisfiedBy: ["later"] }],
  questions: [{ id: "Q1", text: "q", status: "open", affects: ["a"] }, { id: "Q2", text: "q", status: "resolved", affects: ["a"] }, { id: "Q3", text: "q", status: "open", affects: ["F1.s1"] }],
  risks: [{ id: "K1", text: "k", status: "open", affects: ["b"] }, { id: "K2", text: "k", status: "closed", affects: ["b"] }],
  decisions: [{ id: "D1", title: "d" }],
  flows: [{ id: "F1", title: "flow", steps: [{ id: "s1", component: "b", label: "x" }] }],
};
const derived = {
  commits: [{ sha: "c0ffee" }], components: { a: { actual: "new" }, b: { actual: "modified" }, t: { actual: "new" }, later: { actual: "unbuilt" } },
  unmapped: [], refs: {}, warnings: [], repo: { head: "abc123", links: { commit: "https://x/{sha}" } },
};
const model = buildModel({ feature: partial(feature), vocabulary, derived: partial(derived) });
const S = State.create(model, { testMarks: Badges.testMarks });

test("kindOf: what an id names, in a fixed order, and null for nothing", () => {
  assert.deepEqual(["a", "c0ffee", "R1", "Q1", "K1", "D1", "F1", "F1.s1", "zzz"].map(S.kindOf), ["component", "commit", "requirement", "question", "risk", "decision", "flow", "step", null]);
});

test("compsOf: a component is itself, a flow step is its component, anything else is none", () => {
  assert.deepEqual(S.compsOf("a"), ["a"]);
  assert.deepEqual(S.compsOf("F1.s1"), ["b"]);
  assert.deepEqual(S.compsOf("R1"), []);
});

test("edgesFor: the edges that leave and enter an id, and empty lists for an id with none", () => {
  const calls = (list) => list.filter((e) => e.type === "calls");
  assert.deepEqual(calls(S.edgesFor("a").out).map((e) => e.to), ["b", "later"]);
  assert.deepEqual(calls(S.edgesFor("b").in).map((e) => e.from), ["a"]);
  assert.ok(S.edgesFor("a").out.some((e) => e.to === "R1"), "the model's own links to requirements are edges too");
  assert.deepEqual(S.edgesFor("D1"), { out: [], in: [] });
});

test("openQ and openR: the open ones that concern a component, also through a flow step", () => {
  assert.deepEqual(S.openQ("a").map((q) => q.id), ["Q1"], "resolved Q2 is not open");
  assert.deepEqual(S.openQ("b").map((q) => q.id), ["Q3"], "Q3 concerns the step whose component is b");
  assert.deepEqual(S.openR("b").map((r) => r.id), ["K1"]);
  assert.deepEqual(S.openR("a"), []);
});

test("isBuilt and coverage: a requirement is not built, built without a test, or built with one", () => {
  assert.equal(S.isBuilt(defined(S.comp.get("a"))), true);
  assert.equal(S.isBuilt(defined(S.comp.get("later"))), false);
  assert.deepEqual(S.coverage(defined(S.reqs.get("R1"))), { label: "has linked test", cls: "ok" });
  assert.deepEqual(S.coverage(defined(S.reqs.get("R2"))), { label: "no linked test", cls: "warn" });
  assert.deepEqual(S.coverage(defined(S.reqs.get("R3"))), { label: "not built", cls: "bad" });
});

test("testState: the marks come from the badge rules, and nothing without them", () => {
  assert.equal(S.testState.get("a")?.state, "uncovered", "a serves R1 (tested) and R2 (not)");
  assert.ok(!S.testState.has("t"), "a test serves no requirement");
  assert.equal(State.create(model).testState.size, 0, "no rule given: no marks");
});

test("the model's labels and links are there for the views", () => {
  assert.equal(S.dimLabel.get("dynamic"), "Dynamic");
  assert.equal(S.kindGlyph.get("function"), "ƒ");
  assert.equal(S.headSha, "abc123");
  assert.equal(S.links.commit, "https://x/{sha}");
  assert.deepEqual(State.create({ ...model, derived: {} }).links, {});
});

test("the store starts where the page starts, and every store has its own sets", () => {
  const a = State.createStore(State.INITIAL()), b = State.createStore(State.INITIAL());
  assert.deepEqual([a.state.sel, a.state.tab, a.state.dtab, a.state.zoom, a.state.onlyOpen, a.state.q], [null, "questions", "overview", 1, false, ""]);
  a.state.dimsOff.add("x");
  assert.equal(b.state.dimsOff.size, 0);
});

test("store.set: changes only what differs, says once which keys changed, and does not speak when nothing did", () => {
  const store = State.createStore(State.INITIAL());
  const heard = [];
  const stop = store.subscribe((keys, state) => heard.push([keys, state.tab, state.zoom]));
  assert.deepEqual(store.set({ tab: "risks", zoom: 1 }), ["tab"], "zoom was already 1");
  assert.deepEqual(heard, [[["tab"], "risks", 1]]);
  assert.deepEqual(store.set({ tab: "risks" }), []);
  assert.equal(heard.length, 1, "no change, no call");
  store.set({ tab: "spec", zoom: 2 });
  assert.deepEqual(heard[1], [["tab", "zoom"], "spec", 2]);
  stop();
  store.set({ tab: "flows" });
  assert.equal(heard.length, 2, "after unsubscribing nothing is heard");
  assert.equal(store.get("tab"), "flows");
});

test("store.set: a state read after a set sees it at once, and a new object always counts as a change", () => {
  const store = State.createStore(State.INITIAL());
  let calls = 0;
  store.subscribe(() => calls++);
  store.set({ sel: { type: "component", id: "a" } });
  assert.equal(store.state.sel?.id, "a");
  store.set({ sel: { type: "component", id: "a" } });
  assert.equal(calls, 2);
});
