import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const S = require("../../viewer/scene.cjs");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

const groups = [{ id: "a", label: "A" }, { id: "b", label: "B" }, { id: "empty", label: "Empty" }];
const comps = [{ id: "c1", group: "a" }, { id: "c2", group: "a" }, { id: "c3", group: "b" }, { id: "c4", group: "nowhere" }, { id: "c5" }];

test("buildScene: components go to their lane, rows stack, empty lanes vanish, strangers go to a trailing Other lane", () => {
  const sc = S.buildScene(comps, groups);
  assert.deepEqual(sc.lanes.map((l) => [l.id, l.items]), [["a", ["c1", "c2"]], ["b", ["c3"]], ["__other", ["c4", "c5"]]]);
  const first = sc.nodes.get("c1"), second = sc.nodes.get("c2");
  assert.deepEqual(first, { x: 16 + 12, y: 50, lane: 0, w: S.W });
  assert.equal(Number(second?.y) - first.y, S.H + S.ROW_GAP);
  assert.equal(Number(sc.nodes.get("c3")?.x) - first.x, S.W + 2 * S.LANE_PAD + S.LANE_GAP);
});

test("buildScene: a lane is as wide as its widest box, and every box in it has that width", () => {
  const wide = { c1: 300, c2: 240, c3: 100 };
  const sc = S.buildScene(comps, groups, (id) => wide[id] || S.W);
  const [a, b] = sc.lanes;
  assert.equal(a.w, 300 + 2 * S.LANE_PAD);
  assert.equal(sc.nodes.get("c1")?.w, 300);
  assert.equal(sc.nodes.get("c2")?.w, 300);
  assert.equal(b.w, S.W + 2 * S.LANE_PAD, "a box never gets narrower than W");
  assert.equal(b.x, a.x + a.w + S.LANE_GAP, "the next lane starts after the wide one");
});

test("boxWidth: wide enough for the name, the line under it and the marks; never below W or above MAX_W", () => {
  assert.equal(S.boxWidth(40, 60), S.W);
  assert.equal(S.boxWidth(250, 60), S.NAME_X + 250 + 10);
  assert.equal(S.boxWidth(250, 60, 40), S.NAME_X + 250 + 40 + 10 + 10, "the marks come after the name");
  assert.equal(S.boxWidth(100, 280), S.NAME_X + 280 + 10, "the line under the name can be the longer one");
  assert.equal(S.boxWidth(9999, 10), S.MAX_W);
});

test("buildScene: size covers the lanes plus a margin on each side", () => {
  const sc = S.buildScene(comps, groups);
  const last = sc.lanes[sc.lanes.length - 1];
  assert.equal(sc.width, last.x + last.w + S.MARGIN);
  assert.equal(sc.height, Math.max(...sc.lanes.map((l) => l.h)) + S.MARGIN);
});

test("buildScene: no components, no lanes, a small empty drawing", () => {
  const sc = S.buildScene([], groups);
  assert.equal(sc.lanes.length, 0);
  assert.ok(sc.width > 0 && sc.height > 0);
});

test("edgePath: forward, backward and same-lane edges", () => {
  const a = { x: 28, y: 50, lane: 0 }, b = { x: 28 + 280, y: 50 + 80, lane: 1 };
  assert.match(S.edgePath(a, b), /^M234,83 C/);     // leaves a's right side
  assert.match(S.edgePath(a, b), /308,163$/);       // enters b's left side
  assert.match(S.edgePath(b, a), /^M308,163 C/);    // backward: leaves b's left side
  assert.match(S.edgePath(b, a), /234,83$/);        // enters a's right side
  const same = S.edgePath(a, { x: 28, y: 200, lane: 0 });
  assert.match(same, /^M234,83 C/);
  assert.match(same, /234,233$/);
});

test("edgePath: a wide box moves where its edges leave and enter", () => {
  const a = { x: 28, y: 50, lane: 0, w: 300 }, b = { x: 28 + 380, y: 50 + 80, lane: 1, w: 300 };
  assert.match(S.edgePath(a, b), /^M328,83 C/);
  assert.match(S.edgePath(b, a), /328,83$/);
});

test("the scene knows nothing about the theme: no colours, no DOM", () => {
  const src = fs.readFileSync(path.join(root, "viewer", "scene.cjs"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(src, /#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(|var\(--|document\.|window\./);
});

test("the scene is deterministic: the same input gives the same output", () => {
  assert.deepEqual([...S.buildScene(comps, groups).nodes], [...S.buildScene(comps, groups).nodes]);
});
