import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const R = require("../../core/style-rules.cjs");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

const effectsOn = (r) => Object.entries(r.effects).filter(([, on]) => on).map(([k]) => k).sort();

test("motionAllowed: reduced motion, print and 'off' always stop it; a large map stops it only on auto", () => {
  assert.equal(R.motionAllowed({ components: 30 }), true);
  assert.equal(R.motionAllowed({ reducedMotion: true }), false);
  assert.equal(R.motionAllowed({ print: true }), false);
  assert.equal(R.motionAllowed({ motion: "off" }), false);
  assert.equal(R.motionAllowed({ components: R.LIMITS.motionComponents }), true);
  assert.equal(R.motionAllowed({ components: R.LIMITS.motionComponents + 1 }), false);
  assert.equal(R.motionAllowed({ motion: "off", components: 3 }), false);
});

test("normalizeChoice keeps what is valid and drops everything else, including garbage", () => {
  assert.deepEqual(R.normalizeChoice({ style: "modern", motion: "off", effects: { cards: false, glow: true, nonsense: true, floor: "yes" }, orbs: { caption: "below", look: "weird", orbit: false, extra: 1 } }),
    { style: "modern", motion: "off", effects: { cards: false, glow: true }, orbs: { caption: "below", orbit: false } });
  for (const bad of [null, undefined, 5, "modern", [], [{ style: "modern" }], { style: "neon", motion: "fast", depth: 101, effects: [], orbs: 3 }]) assert.deepEqual(R.normalizeChoice(bad), {}, JSON.stringify(bad));
  assert.deepEqual(R.normalizeChoice({ depth: 40, effects: { parallax: true, fade: true, fly: true } }), {}, "the removed camera's settings are dropped");
  assert.deepEqual(R.normalizeChoice({ style: "flat" }), { style: "flat" }, "an older name is kept: it still means something");
});

test("resolveGraph: nothing set gives the modern style with its effects on", () => {
  const r = R.resolveGraph({}, null, { components: 10 });
  assert.equal(r.style, "modern");
  assert.deepEqual(effectsOn(r), ["cards", "entrance", "flow", "glow", "lights", "panels"]);
  assert.equal(r.picker, true);
  assert.ok(!("depth" in r), "there is no depth any more");
});

test("resolveGraph: the theme and the reader switch each effect", () => {
  const themed = R.resolveGraph({ style: "modern", effects: { cards: false, lights: false } }, null);
  assert.deepEqual(effectsOn(themed), ["entrance", "flow", "glow", "panels"]);
  const chosen = R.resolveGraph({ style: "modern", effects: { cards: false } }, { effects: { cards: true, panels: false } });
  assert.deepEqual(effectsOn(chosen), ["cards", "entrance", "flow", "glow", "lights"]);
});

test("resolveGraph: flat and spectacular are older names for modern; flat starts with every effect off, and the reader can switch one on", () => {
  assert.equal(R.resolveGraph({ style: "spectacular" }, null).style, "modern");
  assert.deepEqual(effectsOn(R.resolveGraph({ style: "spectacular" }, null)), ["cards", "entrance", "flow", "glow", "lights", "panels"]);
  const flat = R.resolveGraph({ style: "flat" }, null);
  assert.equal(flat.style, "modern");
  assert.deepEqual(effectsOn(flat), []);
  assert.deepEqual(effectsOn(R.resolveGraph({ style: "flat" }, { effects: { cards: true } })), ["cards"]);
  assert.equal(R.resolveGraph({ style: "flat" }, { style: "modern" }).effects.cards, true, "a reader who picks modern gets modern's effects");
  assert.equal(R.resolveGraph({ style: "modern" }, { style: "flat" }).effects.cards, false, "and one whose stored choice is flat keeps it plain");
});

test("resolveGraph: the reader's choice wins over the theme, per setting", () => {
  const r = R.resolveGraph({ style: "immersive", motion: "auto" }, { style: "modern", motion: "off" });
  assert.equal(r.style, "modern");
  assert.equal(r.motion, "off");
  assert.equal(R.resolveGraph({ style: "modern" }, { motion: "off" }).style, "modern");   // a choice that does not mention the style leaves it alone
});

test("resolveGraph: with the picker off a stored choice is ignored", () => {
  const r = R.resolveGraph({ style: "immersive", picker: false }, { style: "modern" });
  assert.equal(r.style, "immersive");
  assert.equal(r.picker, false);
});

test("resolveGraph: a stored value that is not valid, or not drawable here, falls back to the theme", () => {
  assert.equal(R.resolveGraph({ style: "modern" }, { style: "neon" }).style, "modern");
  assert.equal(R.resolveGraph({ style: "modern" }, "not even an object").style, "modern");
  // a style that exists but is not implemented in this version is not used
  const notYet = R.STYLES.find((s) => !R.IMPLEMENTED.includes(s));
  if (notYet) assert.equal(R.resolveGraph({ style: notYet }, null).style, "modern");
});

test("resolveGraph: without motion, movement and animation effects are off and the others stay", () => {
  const r = R.resolveGraph({ style: "modern", effects: { flow: true, glow: true } }, null, { reducedMotion: true });
  assert.equal(r.moving, false);
  assert.ok(!r.effects.flow && !r.effects.entrance && !r.effects.lights);
  assert.ok(r.effects.glow && r.effects.cards && r.effects.panels);
  assert.equal(r.orbs.orbit, false);
});

test("resolveGraph: a large map turns motion off on auto but not when the theme says nothing else and the map is small", () => {
  assert.equal(R.resolveGraph({ style: "modern" }, null, { components: 200 }).moving, false);
  assert.equal(R.resolveGraph({ style: "modern" }, null, { components: 40 }).moving, true);
});

test("resolveGraph: orb options merge the theme and the choice and ignore bad values", () => {
  const r = R.resolveGraph({ orbs: { caption: "below", look: "bogus" } }, { orbs: { size: "connections" } });
  assert.deepEqual({ caption: r.orbs.caption, look: r.orbs.look, size: r.orbs.size }, { caption: "below", look: "quiet", size: "connections" });
  assert.equal(R.resolveGraph({}, null).orbs.caption, "below", "the caption is below the orb unless said otherwise");
  assert.equal(R.resolveGraph({ orbs: { look: "solid" } }, null).orbs.look, "solid");
});

test("orb looks: the older names are read as what they became, in a theme and in a stored choice", () => {
  assert.deepEqual(["glossy", "glass", "flat", "quiet", "solid", "weird", undefined].map((v) => R.orbValue("look", v)), ["quiet", "quiet", "solid", "quiet", "solid", undefined, undefined]);
  assert.equal(R.orbValue("caption", "glossy"), undefined, "an alias belongs to its own option");
  assert.equal(R.resolveGraph({ orbs: { look: "glossy" } }, null).orbs.look, "quiet");
  assert.equal(R.resolveGraph({ orbs: { look: "quiet" } }, { orbs: { look: "flat" } }).orbs.look, "solid");
  assert.deepEqual(R.normalizeChoice({ orbs: { look: "glass" } }), { orbs: { look: "quiet" } });
});

test("the effects of the removed camera are not effects any more", () => {
  for (const gone of ["parallax", "fade", "fly", "floor"]) assert.ok(!R.EFFECTS.includes(gone), gone);
  const r = R.resolveGraph({ style: "modern", effects: { parallax: true, fly: true } }, null);
  assert.ok(!("parallax" in r.effects) && !("fly" in r.effects));
});

// ── immersive: layout, captions, emphasis, projection ────────────────

const lanesOf = (...sizes) => sizes.map((n, i) => ({ label: `Lane ${i}`, items: Array.from({ length: n }, (_, j) => `l${i}c${j}`) }));

test("orbLayout: the lanes keep their order left to right and every component gets a place", () => {
  const lanes = lanesOf(3, 12, 1, 5);
  for (const caption of ["inside", "below", "beside"]) {
    const { centres, boxes } = R.orbLayout(lanes, caption);
    assert.equal(centres.size, 21, caption);
    assert.equal(boxes.length, 4);
    const rightEdge = (li) => Math.max(...lanes[li].items.map((id) => Number(centres.get(id)?.x)));
    const leftEdge = (li) => Math.min(...lanes[li].items.map((id) => Number(centres.get(id)?.x)));
    for (let li = 1; li < lanes.length; li++) assert.ok(leftEdge(li) > rightEdge(li - 1), `${caption}: lane ${li} starts after lane ${li - 1}`);
    for (let li = 1; li < boxes.length; li++) assert.ok(boxes[li].x0 > boxes[li - 1].x1, `${caption}: the slabs do not overlap`);
  }
});

test("orbLayout: a long lane wraps into columns instead of one tall strip, and no two orbs are closer than a cell", () => {
  const g = R.ORB_GRID.inside;
  const { centres, extent } = R.orbLayout(lanesOf(25), "inside");
  const cols = new Set([...centres.values()].map((c) => c.x));
  assert.equal(cols.size, Math.ceil(25 / g.rows));
  assert.ok(extent.h <= g.rows * g.cellY + 120);
  const pts = [...centres.values()];
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) assert.ok(Math.abs(pts[i].x - pts[j].x) >= g.cellX - 1 || Math.abs(pts[i].y - pts[j].y) >= g.cellY - 1);
});

test("orbLayout: the middle lane is nearest, no layer is behind the plane of the outer lanes, and the layout is centred", () => {
  const { centres } = R.orbLayout(lanesOf(2, 2, 2), "inside");
  const z = (id) => Number(centres.get(id)?.z);
  assert.ok(z("l1c0") > z("l0c0") && z("l1c0") > z("l2c0"));
  assert.equal(z("l0c0"), 0);
  assert.ok([...centres.values()].every((c) => c.z >= 0));
  const xs = [...centres.values()].map((c) => c.x);
  assert.ok(Math.abs((Math.min(...xs) + Math.max(...xs)) / 2) < R.ORB_GRID.inside.cellX);
  assert.deepEqual(R.orbLayout([], "inside").extent, { w: 60, h: 120 });
});

test("nameLines: breaks at camelCase, spaces, dots and dashes, at most three lines, and says when it cut", () => {
  assert.deepEqual(R.nameLines("detailComponent", 11, 3), ["detail", "Component"]);
  assert.deepEqual(R.nameLines("Collapse the sidebar", 11, 3), ["Collapse", "the sidebar"]);
  assert.deepEqual(R.nameLines("highlight.test.mjs", 11, 3), ["highlight.", "test.mjs"]);
  assert.deepEqual(R.nameLines("tabsWidth", 11, 3), ["tabsWidth"]);
  const long = R.nameLines("Graph styles modern and spectacular and immersive", 11, 3);
  assert.equal(long.length, 3);
  assert.ok(long[2].endsWith("…"));
  assert.ok(R.nameLines("a_very_long_unbroken_identifier_name", 11, 3).every((l) => l.length <= 11));
});

test("neighbours: what a component depends on and what depends on it, each once", () => {
  const edges = [{ from: "a", to: "b" }, { from: "c", to: "a" }, { from: "a", to: "d" }, { from: "d", to: "a" }, { from: "a", to: "a" }, { from: "b", to: "a" }, { from: "x", to: "y" }];
  const n = R.neighbours(edges, "a");
  assert.deepEqual(n.outs.sort(), ["b", "d"]);
  assert.deepEqual(n.ins, ["c"]);          // d and b both ways: counted as what it connects to, once
  assert.deepEqual(R.neighbours(edges, "z"), { ins: [], outs: [] });
});

test("emphasisOf: hover first, then what is selected, then what a filter leaves; nothing otherwise", () => {
  const edges = [{ from: "a", to: "b" }, { from: "b", to: "c" }, { from: "d", to: "a" }];
  const ids = ["a", "b", "c", "d", "e"];
  const none = { selected: null, sel: new Set(), ring: new Set() };
  assert.equal(R.emphasisOf(none, edges, ids), null);
  const hovered = R.emphasisOf({ ...none, hover: "b" }, edges, ids);
  assert.equal(hovered?.focus, "b"); assert.deepEqual([...hovered.set].sort(), ["a", "b", "c"]);
  // a selected component: the viewer's ring already holds its neighbours; the focus is the component, the set comes from the edges
  const selected = R.emphasisOf({ selected: { type: "component", id: "a" }, sel: new Set(["a"]), ring: new Set(["b", "d"]) }, edges, ids);
  assert.equal(selected?.focus, "a"); assert.deepEqual([...selected.set].sort(), ["a", "b", "d"]);
  // hover wins over the selection while it lasts
  assert.equal(R.emphasisOf({ selected: { type: "component", id: "a" }, sel: new Set(["a"]), ring: new Set(), hover: "c" }, edges, ids)?.focus, "c");
  // a question, a risk, a flow or a commit concerns several components: no single focus
  const group = R.emphasisOf({ selected: { type: "question", id: "q1" }, sel: new Set(), ring: new Set(["b", "e"]) }, edges, ids);
  assert.equal(group?.focus, null); assert.deepEqual([...group.set].sort(), ["b", "e"]);
  // a flow step highlights one component as selected and the rest of the flow as ring: that is a group, not one component's neighbourhood
  const step = R.emphasisOf({ selected: { type: "step", id: "f.s1" }, sel: new Set(["a"]), ring: new Set(["b", "c"]) }, edges, ids);
  assert.equal(step?.focus, null); assert.deepEqual([...step.set].sort(), ["a", "b", "c"]);
  // a filter that leaves some
  assert.deepEqual([...(R.emphasisOf({ ...none, filtered: new Set(["a", "e"]) }, edges, ids)?.set ?? [])].sort(), ["a", "e"]);
  assert.equal(R.emphasisOf({ ...none, filtered: new Set(ids) }, edges, ids), null, "a filter that leaves everything emphasises nothing");
  // ids that are not components are ignored
  assert.equal(R.emphasisOf({ ...none, hover: "ghost" }, edges, ids), null);
  assert.equal(R.emphasisOf({ selected: { type: "component", id: "ghost" }, sel: new Set(["ghost"]), ring: new Set() }, edges, ids), null);
});

test("project: the point at the centre looks at the middle of the stage; nearer is bigger; behind the camera is flagged", () => {
  const cam = { lx: 0, ly: 0, tx: 0, ty: 0, k: 1, uz: 1, yaw: 0, pitch: 0 }, view = { w: 800, h: 600 };
  const c = R.project(cam, view, 0, 0, 0);
  assert.deepEqual([c.x, c.y, c.f], [400, 300, 1]);
  assert.ok(R.project(cam, view, 100, 0, 300).f > 1 && R.project(cam, view, 100, 0, -300).f < 1);
  assert.equal(R.project(cam, view, 0, 0, 2000).behind, true);
  assert.equal(R.project(cam, view, 0, 0, 0).behind, false);
  // zoom scales the distance from the middle, the look-at point is moved to the middle
  assert.equal(R.project({ ...cam, uz: 2 }, view, 100, 0, 0).x, 600);
  assert.equal(R.project({ ...cam, lx: 100 }, view, 100, 0, 0).x, 400);
});

test("immersive is drawable and the limit is the rules' own number", () => {
  assert.ok(R.IMPLEMENTED.includes("immersive"));
  assert.equal(R.resolveGraph({ style: "immersive" }, null, { components: 120 }).style, "immersive");
  const big = R.resolveGraph({ style: "immersive" }, null, { components: 121 });
  assert.equal(big.style, "modern");
  assert.equal(big.sizeLimited, true);
  assert.ok(!big.available.includes("immersive"));
  assert.equal(R.resolveGraph({ style: "modern" }, { style: "immersive" }, { components: 500 }).style, "modern", "a stored choice for a map that is too big is ignored");
  assert.deepEqual(effectsOn(R.resolveGraph({ style: "immersive" }, null, { components: 30 })), ["entrance", "glow", "panels"].sort());
});

test("the rules file knows nothing about the page: no document, window, storage or colours", () => {
  const src = fs.readFileSync(path.join(root, "core", "style-rules.cjs"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(src, /document\.|window\.|localStorage|sessionStorage|#[0-9a-fA-F]{3,8}\b|rgb\(|var\(--/);
});
