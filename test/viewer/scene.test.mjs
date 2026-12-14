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

// ── vertical: the lanes as rows ──

test("buildScene vertical: a lane is a row, rows stack top to bottom, the boxes of a row run left to right", () => {
  const sc = S.buildScene(comps, groups, undefined, "vertical");
  assert.equal(sc.direction, "vertical");
  assert.deepEqual(sc.lanes.map((l) => [l.id, l.items]), [["a", ["c1", "c2"]], ["b", ["c3"]], ["__other", ["c4", "c5"]]]);
  const [c1, c2, c3] = /** @type {import("../../viewer/scene.cjs").Box[]} */ (["c1", "c2", "c3"].map((id) => sc.nodes.get(id)));
  assert.deepEqual(c1, { x: 16 + 12, y: 4 + S.ROW_TOP, lane: 0, w: S.W });
  assert.equal(c2.y, c1.y, "same row, same height");
  assert.equal(c2.x - c1.x, S.W + S.ROW_GAP, "left to right, a gap between");
  const rowH = S.ROW_TOP + S.H + S.ROW_PAD;
  assert.equal(c3.y - c1.y, rowH + S.ROW_LANE_GAP, "the next lane is the next row");
  assert.equal(c3.x, c1.x, "every row starts at the left");
  assert.deepEqual(sc.lanes.map((l) => l.y), [4, 4 + rowH + S.ROW_LANE_GAP, 4 + 2 * (rowH + S.ROW_LANE_GAP)]);
});

test("buildScene vertical: each box has its own width, and every row is as wide as the widest row", () => {
  const wide = { c1: 300, c2: 240, c3: 100 };
  const sc = S.buildScene(comps, groups, (id) => wide[id] || S.W, "vertical");
  assert.equal(sc.nodes.get("c1")?.w, 300);
  assert.equal(sc.nodes.get("c2")?.w, 240, "not the widest of the row: its own");
  assert.equal(sc.nodes.get("c3")?.w, S.W, "never narrower than W");
  const widest = 2 * S.LANE_PAD + 300 + S.ROW_GAP + 240;
  assert.deepEqual(sc.lanes.map((l) => l.w), [widest, widest, widest]);
  assert.equal(sc.width, widest + 2 * S.MARGIN);
});

test("buildScene vertical: the drawing ends under the last row; no components, a small empty drawing", () => {
  const sc = S.buildScene(comps, groups, undefined, "vertical");
  const last = sc.lanes[sc.lanes.length - 1];
  assert.equal(sc.height, last.y + last.h + 8);
  const empty = S.buildScene([], groups, undefined, "vertical");
  assert.equal(empty.lanes.length, 0);
  assert.ok(empty.width > 0 && empty.height > 0);
});

test("buildScene: the lanes of a horizontal scene are where they were, with or without saying so", () => {
  const plain = S.buildScene(comps, groups), said = S.buildScene(comps, groups, undefined, "horizontal");
  assert.deepEqual([...plain.nodes], [...said.nodes]);
  assert.equal(plain.direction, "horizontal");
  assert.deepEqual([plain.width, plain.height], [said.width, said.height]);
});

test("edgePath vertical: down leaves the bottom and enters the top, up the reverse, within a lane loops under the row", () => {
  const a = { x: 28, y: 50, lane: 0 }, b = { x: 28 + 100, y: 50 + 174, lane: 1 };
  const midA = 28 + S.W / 2, midB = 28 + 100 + S.W / 2;
  const down = S.edgePath(a, b, "vertical");
  assert.match(down, new RegExp(`^M${midA},${50 + S.H} C`));        // leaves a's bottom middle
  assert.match(down, new RegExp(`${midB},224$`));                    // enters b's top middle
  const up = S.edgePath(b, a, "vertical");
  assert.match(up, new RegExp(`^M${midB},224 C`));                   // leaves b's top
  assert.match(up, new RegExp(`${midA},${50 + S.H}$`));              // enters a's bottom
  const next = { x: 28 + S.W + S.ROW_GAP, y: 50, lane: 0 };
  const same = S.edgePath(a, next, "vertical");
  assert.match(same, new RegExp(`^M${midA},${50 + S.H} C`));
  assert.match(same, new RegExp(`${28 + S.W + S.ROW_GAP + S.W / 2},${50 + S.H}$`));
  const ys = [...same.matchAll(/,(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
  assert.ok(Math.max(...ys) > 50 + S.H, "the loop goes under the boxes");
});

test("edgePath vertical: a wide box moves where its connections leave and enter", () => {
  const a = { x: 28, y: 50, lane: 0, w: 300 }, b = { x: 28, y: 224, lane: 1, w: 300 };
  assert.match(S.edgePath(a, b, "vertical"), /^M178,116 C/);
  assert.match(S.edgePath(a, b, "vertical"), /178,224$/);
});
