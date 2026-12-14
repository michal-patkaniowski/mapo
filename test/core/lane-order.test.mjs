// The order of the boxes in a lane (core/lane-order.cjs): callers above callees, and the layout setting that turns it off.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { buildModel } from "../../core/model.cjs";
import { loadVocabulary } from "../../lib/render/build.mjs";

const require = createRequire(import.meta.url);
const { orderComponents, resolveLayout, normalizeLayout, DEFAULT_LAYOUT } = require("../../core/lane-order.cjs");

const types = [
  { id: "calls", orders: "down" }, { id: "imports", orders: "down" }, { id: "returns_to", orders: "up" },
  { id: "reads" }, // says nothing about who is above
];
const comps = (...ids) => ids.map((id) => ({ id }));
const edge = (from, to, type = "calls") => ({ from, to, type });
const ids = (list) => list.map((c) => c.id);

test("a caller comes before what it calls, however the map was written", () => {
  const out = orderComponents(comps("leaf", "mid", "top"), [edge("top", "mid"), edge("mid", "leaf")], types);
  assert.deepEqual(ids(out), ["top", "mid", "leaf"]);
});

test("depth is the longest chain above a box, not the number of its callers", () => {
  // top calls a and b; a calls b: b is below a although both are called by top
  const out = orderComponents(comps("b", "a", "top"), [edge("top", "a"), edge("top", "b"), edge("a", "b")], types);
  assert.deepEqual(ids(out), ["top", "a", "b"]);
});

test("at the same depth, the box with more going out than coming in is first", () => {
  // r1 and r2 are roots (r1 calls two, r2 one); x is under both, y under x
  const out = orderComponents(comps("x", "y", "r2", "r1"), [edge("r1", "x"), edge("r2", "x"), edge("x", "y"), edge("r1", "y")], types);
  assert.deepEqual(ids(out), ["r1", "r2", "x", "y"]);
});

test("returns_to is the call the other way round, so its target is above", () => {
  assert.deepEqual(ids(orderComponents(comps("b", "a"), [edge("a", "b", "returns_to")], types)), ["b", "a"]);
});

test("a dependency counts like a call, and the same pair twice counts once", () => {
  const out = orderComponents(comps("lib", "app"), [edge("app", "lib", "imports"), edge("app", "lib", "calls")], types);
  assert.deepEqual(ids(out), ["app", "lib"]);
});

test("an edge type without `orders`, an edge to something that is not a component, and an edge to itself say nothing", () => {
  const out = orderComponents(comps("b", "a"), [edge("a", "b", "reads"), edge("a", "R1"), edge("a", "a")], types);
  assert.deepEqual(ids(out), ["b", "a"]);
});

test("components with no edge that orders stay in the written order, after the connected ones", () => {
  const out = orderComponents(comps("lone2", "callee", "lone1", "caller"), [edge("caller", "callee")], types);
  assert.deepEqual(ids(out), ["caller", "callee", "lone2", "lone1"]);
});

test("a cycle is one step, so the boxes in it do not loop the ordering", () => {
  const out = orderComponents(comps("end", "p", "q", "start"), [edge("start", "p"), edge("p", "q"), edge("q", "p"), edge("q", "end")], types);
  assert.deepEqual([out[0].id, out[3].id], ["start", "end"]);   // the two in the cycle share a depth, so they sit together between
  assert.deepEqual(ids(out.slice(1, 3)).sort(), ["p", "q"]);
});

test("a long chain of calls is ordered", () => {
  const n = 3000, list = comps(...Array.from({ length: n }, (_, i) => `n${i}`));
  const edges = list.slice(1).map((c, i) => edge(`n${i}`, c.id));
  const out = orderComponents(list.slice().reverse(), edges, types);
  assert.deepEqual([out[0].id, out[n - 1].id], ["n0", `n${n - 1}`]);
});

test("the model's own order is not touched, and the result is the same every time", () => {
  const input = comps("b", "a"), before = ids(input);
  const once = orderComponents(input, [edge("a", "b")], types);
  assert.deepEqual(ids(input), before);
  assert.deepEqual(ids(once), ids(orderComponents(input, [edge("a", "b")], types)));
});

test("orderByFlow false keeps the written order", () => {
  assert.deepEqual(ids(orderComponents(comps("leaf", "top"), [edge("top", "leaf")], types, false)), ["leaf", "top"]);
});

// ── the setting ──
const collect = () => { const found = []; return { found, add: (level, path, message) => found.push(`${level} ${path}: ${message}`) }; };

test("layout: on unless a map says otherwise, a map's own key wins over the folder's", () => {
  const c = collect();
  assert.deepEqual(resolveLayout(undefined, undefined, c.add), { orderByFlow: true, direction: "horizontal" });
  assert.deepEqual(DEFAULT_LAYOUT, { orderByFlow: true, direction: "horizontal" });
  assert.deepEqual(resolveLayout({ orderByFlow: false }, undefined, c.add), { orderByFlow: false, direction: "horizontal" });
  assert.deepEqual(resolveLayout({ orderByFlow: false }, { orderByFlow: true }, c.add), { orderByFlow: true, direction: "horizontal" });
  assert.deepEqual(c.found, []);
});

test("layout.direction: horizontal unless said, the map's own key wins over the folder's, keys are independent", () => {
  const c = collect();
  assert.equal(resolveLayout({ direction: "vertical" }, undefined, c.add).direction, "vertical");
  assert.equal(resolveLayout({ direction: "vertical" }, { direction: "horizontal" }, c.add).direction, "horizontal");
  assert.deepEqual(resolveLayout({ direction: "vertical" }, { orderByFlow: false }, c.add), { orderByFlow: false, direction: "vertical" });
  assert.deepEqual(c.found, []);
});

test("layout.direction: another value is reported and the default is used", () => {
  const c = collect();
  assert.equal(resolveLayout({ direction: "sideways" }, { direction: 3 }, c.add).direction, "horizontal");
  assert.deepEqual(c.found, [
    'warn layout.direction: must be "horizontal" or "vertical", not "sideways"',
    'warn feature layout.direction: must be "horizontal" or "vertical", not 3',
  ]);
});

test("layout: what is not understood is reported and ignored", () => {
  const c = collect();
  assert.deepEqual(resolveLayout({ orderByFlow: "yes", lanes: 3 }, "no", c.add), { orderByFlow: true, direction: "horizontal" });
  assert.deepEqual(c.found, [
    "warn layout.lanes: is not a layout setting (known: orderByFlow, direction)",
    'warn layout.orderByFlow: must be true or false, not "yes"',
    'warn feature layout: must be an object, like { "orderByFlow": true }',
  ]);
  assert.deepEqual(normalizeLayout(null, "layout", collect().add), {});
});

test("the model carries the layout it was given, and the default without one", () => {
  const vocabulary = { dimensions: [], edgeTypes: [], componentKinds: [] };
  assert.deepEqual(buildModel({ feature: { id: "f", title: "T" }, vocabulary, derived: null }).layout, { orderByFlow: true, direction: "horizontal" });
  assert.deepEqual(buildModel({ feature: { id: "f", title: "T" }, vocabulary, derived: null, layout: { orderByFlow: false, direction: "vertical" } }).layout, { orderByFlow: false, direction: "vertical" });
});

test("the shipped vocabulary says who is above whom for calls and dependencies, and for nothing else", () => {
  const v = loadVocabulary({ dir: "/nowhere" });
  const orders = Object.fromEntries(v.edgeTypes.filter((t) => t.orders).map((t) => [t.id, t.orders]));
  assert.deepEqual(orders, { calls: "down", returns_to: "up", dispatches_to: "down", imports: "down", depends_on: "down", inherits: "down" });
});
