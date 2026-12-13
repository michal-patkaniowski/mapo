import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const P = require("../../viewer/place.cjs");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

const chart = { w: 1200, h: 700 }, card = { w: 460, h: 400 };

test("placeBeside: on the right of the box when it fits, level with the box's middle", () => {
  const anchor = { x: 100, y: 300, w: 206, h: 66 };
  const p = P.placeBeside({ anchor, card, chart });
  assert.equal(p?.side, "right");
  assert.equal(p?.x, 100 + 206 + P.GAP);
  assert.equal(p?.y, 333 - 200, "its middle is the box's middle");
});

test("placeBeside: the space between card and box is kept when it can be, and shrinks, a step at a time, only when the card would not fit", () => {
  const anchor = { x: 100, y: 300, w: 206, h: 66 };
  assert.equal(P.placeBeside({ anchor, card, chart: { w: 1200, h: 700 } })?.x, 100 + 206 + P.GAP, "all the room it needs: the whole space");
  assert.equal(P.placeBeside({ anchor, card, chart: { w: 1200, h: 700 }, gap: 100 })?.x, 100 + 206 + 100, "a bigger space was asked for");
  const tight = P.placeBeside({ anchor, card, chart: { w: 800, h: 700 } });
  assert.equal(tight?.side, "right");
  assert.equal(tight?.x, 100 + 206 + P.MIN_GAP, "only the least space fits here");
  const half = P.placeBeside({ anchor, card, chart: { w: 830, h: 700 } });
  assert.equal(half?.x, 100 + 206 + Math.round((P.GAP + P.MIN_GAP) / 2), "half the space fits");
});

test("placeBeside: near the bottom or top the card slides along the box to stay inside the chart", () => {
  const low = P.placeBeside({ anchor: { x: 100, y: 640, w: 206, h: 66 }, card, chart });
  assert.equal(low?.y, 700 - 400 - P.MARGIN);
  const high = P.placeBeside({ anchor: { x: 100, y: 0, w: 206, h: 66 }, card, chart });
  assert.equal(high?.y, P.MARGIN);
});

test("placeBeside: a box at the right edge gets the card on its left; one in the middle of a narrow chart gets it below or above", () => {
  const right = P.placeBeside({ anchor: { x: 900, y: 300, w: 206, h: 66 }, card, chart });
  assert.equal(right?.side, "left");
  assert.equal(right?.x, 900 - P.GAP - 460);
  const narrow = { w: 700, h: 900 };
  const below = P.placeBeside({ anchor: { x: 240, y: 100, w: 206, h: 66 }, card: { w: 460, h: 300 }, chart: narrow });
  assert.equal(below?.side, "below");
  const above = P.placeBeside({ anchor: { x: 240, y: 640, w: 206, h: 66 }, card: { w: 460, h: 300 }, chart: narrow });
  assert.equal(above?.side, "above");
});

test("placeBeside: nothing fits, or the only room is under something else, gives null", () => {
  assert.equal(P.placeBeside({ anchor: { x: 300, y: 300, w: 206, h: 66 }, card: { w: 900, h: 600 }, chart: { w: 1000, h: 650 } }), null);
  const list = { x: 0, y: 0, w: 380, h: 700 };
  const onLeft = P.placeBeside({ anchor: { x: 700, y: 300, w: 206, h: 66 }, card: { w: 460, h: 400 }, chart: { w: 1000, h: 700 }, avoid: [list] });
  assert.equal(onLeft, null, "right is too narrow and left is the list");
});

test("placeBeside: the card never covers the box it is about, nor a rectangle to avoid", () => {
  for (let x = 0; x < 1000; x += 90) for (let y = 0; y < 640; y += 70) {
    const anchor = { x, y, w: 206, h: 66 }, avoid = [{ x: 0, y: 0, w: 300, h: 700 }];
    const p = P.placeBeside({ anchor, card, chart, avoid });
    if (!p) continue;
    const r = { x: p.x, y: p.y, w: card.w, h: card.h };
    assert.ok(!P.overlaps(r, anchor) && !P.overlaps(r, avoid[0]) && r.x >= P.MARGIN && r.y >= P.MARGIN && r.x + r.w <= chart.w - P.MARGIN && r.y + r.h <= chart.h - P.MARGIN, JSON.stringify([anchor, p]));
  }
});

test("dockSide: the side with fewer lit boxes, the right one on a tie, and always the right one while the list is on the left", () => {
  const at = (x) => ({ x, y: 100, w: 206, h: 66 });
  assert.equal(P.dockSide({ lit: [at(900), at(950), at(100)], chart }), "left", "two on the right, one on the left: the card goes left");
  assert.equal(P.dockSide({ lit: [at(100), at(150), at(900)], chart }), "right");
  assert.equal(P.dockSide({ lit: [at(100), at(900)], chart }), "right");
  assert.equal(P.dockSide({ lit: [], chart }), "right");
  assert.equal(P.dockSide({ lit: [at(900), at(950)], chart, leftTaken: true }), "right");
});

test("keepInside: a card the reader put anywhere stays reachable - inside the chart, at least its top in view", () => {
  assert.deepEqual(P.keepInside({ x: 50, y: 60 }, { w: 400, h: 500 }, chart), { x: 50, y: 60 });
  assert.deepEqual(P.keepInside({ x: -300, y: -20 }, { w: 400, h: 500 }, chart), { x: P.MARGIN, y: P.MARGIN });
  assert.deepEqual(P.keepInside({ x: 5000, y: 5000 }, { w: 400, h: 500 }, chart), { x: 1200 - 400 - P.MARGIN, y: 700 - 56 - P.MARGIN }, "far outside: its right edge and the top of it stay in");
});

test("resizeBox: the right, left and bottom edges move, the card keeps its least size and stays in the chart", () => {
  const box = { x: 300, y: 100, w: 460, h: 400 };
  assert.deepEqual(P.resizeBox({ box, dx: 80, dy: 0, right: true, chart }), { x: 300, y: 100, w: 540, h: 400 });
  assert.deepEqual(P.resizeBox({ box, dx: -80, dy: 0, left: true, chart }), { x: 220, y: 100, w: 540, h: 400 }, "the right edge stays where it was");
  assert.deepEqual(P.resizeBox({ box, dx: 0, dy: 120, bottom: true, chart }), { x: 300, y: 100, w: 460, h: 520 });
  assert.deepEqual(P.resizeBox({ box, dx: 30, dy: 40, right: true, bottom: true, chart }), { x: 300, y: 100, w: 490, h: 440 }, "a corner moves two edges");
  const small = P.resizeBox({ box, dx: -900, dy: -900, right: true, bottom: true, chart });
  assert.deepEqual([small.w, small.h], [P.MIN_W, P.MIN_H], "never smaller than the least");
  const left = P.resizeBox({ box, dx: 900, dy: 0, left: true, chart });
  assert.deepEqual([left.x, left.w], [300 + 460 - P.MIN_W, P.MIN_W], "the left edge cannot pass the least width");
  const big = P.resizeBox({ box, dx: 5000, dy: 5000, right: true, bottom: true, chart });
  assert.deepEqual([big.x + big.w, big.y + big.h], [1200 - P.MARGIN, 700 - P.MARGIN], "nor leave the chart");
  assert.deepEqual(P.resizeBox({ box, dx: -5000, dy: 0, left: true, chart }).x, P.MARGIN);
});

test("fitSize: a size that was remembered is made to fit the chart it is now in, and nothing remembered stays nothing", () => {
  assert.deepEqual(P.fitSize({ w: 500, h: 420 }, chart), { w: 500, h: 420 });
  assert.deepEqual(P.fitSize({ w: 5000, h: 5000 }, chart), { w: 1180, h: 680 });
  assert.deepEqual(P.fitSize({ w: 10, h: 10 }, chart), { w: P.MIN_W, h: P.MIN_H });
  assert.deepEqual(P.fitSize(null, chart), { w: null, h: null });
  assert.deepEqual(P.fitSize({ w: NaN, h: 300 }, chart), { w: null, h: 300 }, "a damaged value is not used");
});

test("the placement rules know nothing of the page: no DOM, no colours", () => {
  const src = fs.readFileSync(path.join(root, "viewer", "place.cjs"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(src, /document\.|window\.|#[0-9a-fA-F]{3,8}\b/);
});
