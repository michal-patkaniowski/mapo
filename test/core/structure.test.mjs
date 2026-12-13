// Is the structure of the map one a person can take in (core/structure.cjs): the advice an author writes on a tile, the advice mapo finds from
// the edges, the count of tiles in each lane, and the checks that keep the advice honest (core/validate.cjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { validateFeature } from "../../core/validate.cjs";
import { buildModel } from "../../core/model.cjs";
import { loadVocabulary } from "../../lib/render/build.mjs";

const require = createRequire(import.meta.url);
const { adviceFor, lanesOf, summarize, LANE_MAX, FILE_MAX, LINKS_MAX } = require("../../core/structure.cjs");

/** @param {Map<string, any[]>} m @param {string} id */
const got = (m, id) => m.get(id) || [];
/** @param {string} id @param {string} group @param {Record<string, unknown>} [extra] */
const fn = (id, group, extra = {}) => ({ id, group, kind: "function", ...extra });
const calls = (from, to) => ({ from, to, type: "calls" });

test("a helper that only one tile of its lane uses, and that uses nothing, is advised to merge into that tile", () => {
  const advice = adviceFor([fn("a", "g"), fn("helper", "g"), fn("other", "g")], [calls("a", "helper"), calls("a", "other"), calls("other", "a")]);
  assert.deepEqual(advice.get("helper"), [{ action: "merge", with: ["a"], why: got(advice, "helper")[0].why, source: "derived" }]);
  assert.equal(advice.has("a"), false, "a tile with two links is a structure, not a helper");
  assert.equal(advice.has("other"), false);
});

test("the derived advice is made only where it is true", () => {
  const a = (components, edges) => adviceFor(components, edges);
  assert.equal(a([fn("a", "g1"), fn("h", "g2")], [calls("a", "h")]).has("h"), false, "used from another lane: that is a layer, not a helper");
  assert.equal(a([fn("a", "g"), fn("h", "g")], [calls("a", "h"), { from: "h", to: "a", type: "reads" }]).has("h"), false, "it has a link of its own");
  assert.equal(a([fn("a", "g"), fn("b", "g"), fn("h", "g")], [calls("a", "h"), calls("b", "h")]).has("h"), false, "two callers");
  assert.equal(a([fn("a", "g"), { id: "t", group: "g", kind: "test" }], [calls("a", "t")]).has("t"), false, "a test is not folded into a caller");
  assert.equal(got(a([fn("a", "g"), fn("h", "g", { restructure: { action: "keep", why: "a seam on purpose" } })], [calls("a", "h")]), "h")[0].source, "authored", "`keep` is the author's decision and stands in place of the derived advice");
  assert.equal(got(a([fn("a", "g"), fn("h", "g", { restructure: { action: "keep" } })], [calls("a", "h")]), "h").length, 1);
});

test("the author's advice is passed on as written", () => {
  const advice = adviceFor([fn("a", "g", { restructure: { action: "split", why: "it parses and renders" } })], []);
  assert.deepEqual(advice.get("a"), [{ action: "split", with: [], why: "it parses and renders", source: "authored" }]);
  assert.equal(adviceFor([fn("a", "g", { restructure: { action: "nonsense" } })], []).size, 0, "an action nobody knows is not advice (validate says so)");
});

test("a lane is crowded past LANE_MAX tiles, and the model carries the counts", () => {
  const many = Array.from({ length: LANE_MAX + 1 }, (_, i) => fn(`c${i}`, "big"));
  const lanes = lanesOf([{ id: "big", label: "Big" }, { id: "small", label: "Small" }, { id: "empty", label: "Empty" }], [...many, fn("s", "small"), fn("x", "nowhere")]);
  assert.deepEqual(lanes.map((l) => [l.id, l.tiles, l.crowded]), [["big", LANE_MAX + 1, true], ["small", 1, false], ["__other", 1, false]], "empty lanes are left out, an unknown group is the Other lane");
  const feature = { id: "t", title: "T", groups: [{ id: "g", label: "G" }], components: [fn("a", "g", { name: "A" }), fn("h", "g", { name: "H" })], edges: [calls("a", "h")] };
  const model = buildModel({ feature: /** @type {any} */ (feature), vocabulary: loadVocabulary({ dir: "nonexistent" }) });
  assert.deepEqual(model.structure.advice, { merge: 1 });
  assert.equal(model.structure.laneMax, LANE_MAX);
  assert.equal(model.components.find((c) => c.id === "h")?.structure?.[0].with[0], "a");
  assert.equal(model.components.find((c) => c.id === "a")?.structure, undefined, "a tile with nothing said has no `structure` at all");
  assert.deepEqual(summarize([], [], new Map([["x", [{ action: "keep", with: [], why: "", source: "authored" }]]])).advice, {}, "`keep` is not counted as advice");
});

test("validate keeps the advice honest: a known action, the ids it names, and a reason", () => {
  const vocab = loadVocabulary({ dir: "nonexistent" });
  const check = (restructure) => validateFeature({ id: "t", title: "T", groups: [{ id: "g", label: "G" }, { id: "h", label: "H" }], components: [{ id: "a", name: "A", group: "g", planned: "new", restructure }, { id: "b", name: "B", group: "g", planned: "new" }] }, vocab);
  assert.deepEqual(check({ action: "merge", with: ["b"], why: "one job" }), { errors: [], warnings: [] });
  assert.match(check({ action: "tidy" }).errors[0], /restructure\.action must be one of merge, split, move, keep/);
  assert.match(check({ action: "merge", why: "x" }).errors[0], /needs "with"/);
  assert.match(check({ action: "merge", with: ["zzz"], why: "x" }).errors[0], /unknown component "zzz"/);
  assert.match(check({ action: "merge", with: ["a"], why: "x" }).errors[0], /names the component itself/);
  assert.match(check({ action: "move", why: "x" }).errors[0], /needs "to"/);
  assert.deepEqual(check({ action: "move", to: "h", why: "x" }).errors, []);
  assert.match(check({ action: "split" }).warnings[0], /no "why"/);
});

test("a module longer than FILE_MAX lines, or linked to more than LINKS_MAX tiles, is advised to split; the author's word comes first", () => {
  const long = new Map([["big", FILE_MAX + 1], ["fine", FILE_MAX]]);
  const a = adviceFor([fn("big", "g"), fn("fine", "g"), fn("t", "g", { kind: "test" })], [], new Map([...long, ["t", 5000]]));
  assert.equal(got(a, "big")[0].action, "split");
  assert.match(got(a, "big")[0].why, new RegExp(`${FILE_MAX + 1} lines`));
  assert.equal(a.has("fine"), false, "exactly FILE_MAX is not too long");
  assert.equal(a.has("t"), false, "a test is as long as it is");
  const hub = fn("hub", "g");
  const spokes = Array.from({ length: LINKS_MAX + 1 }, (_, i) => fn(`s${i}`, "h"));
  const b = adviceFor([hub, ...spokes], spokes.map((s) => calls("hub", s.id)));
  assert.match(got(b, "hub")[0].why, new RegExp(`linked to ${LINKS_MAX + 1} other tiles`));
  assert.equal(adviceFor([hub, ...spokes.slice(0, LINKS_MAX)], spokes.slice(0, LINKS_MAX).map((s) => calls("hub", s.id))).has("hub"), false);
  const c = adviceFor([fn("big", "g", { restructure: { action: "keep", why: "one parser, on purpose" } })], [], new Map([["big", 9000]]));
  assert.equal(got(c, "big").length, 1);
  assert.equal(got(c, "big")[0].action, "keep", "`keep` silences the derived advice");
});
