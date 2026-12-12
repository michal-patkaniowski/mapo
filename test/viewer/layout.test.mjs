import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const L = require("../../viewer/layout.cjs");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

const stage = (v, { side, detail }) => v - side - detail - 2 * L.HANDLE;

test("limits: each panel may take what the other and the graph leave", () => {
  const lim = L.limits({ viewport: 1600, side: 360, detail: 380, overlay: false });
  assert.equal(lim.sideMax, 1600 - 380 - 14 - L.MIN_STAGE);
  assert.equal(lim.detailMax, 1600 - 360 - 14 - L.MIN_STAGE);
});

test("limits: in the overlay layout the detail panel floats and only the sidebar shares the row with the graph", () => {
  const lim = L.limits({ viewport: 900, side: 300, detail: 500, overlay: true });
  assert.equal(lim.sideMax, 900 - L.HANDLE - L.MIN_STAGE);
  assert.equal(lim.detailMax, Math.floor(900 * 0.96));
});

test("clampSide / clampDetail respect minimums and the other panel", () => {
  const ctx = { viewport: 1400, side: 300, detail: 400, overlay: false };
  assert.equal(L.clampSide(10, ctx), L.MIN_SIDE);
  assert.equal(L.clampSide(5000, ctx), 1400 - 400 - 14 - L.MIN_STAGE);
  assert.equal(L.clampDetail(10, ctx), L.MIN_DETAIL);
  assert.equal(L.clampDetail(5000, ctx), 1400 - 300 - 14 - L.MIN_STAGE);
  assert.equal(L.clampSide(333.4, ctx), 333);
});

test("dragging both panels to their limits still leaves the graph at its minimum", () => {
  const v = 1500;
  let side = 300, detail = 380;
  side = L.clampSide(9999, { viewport: v, side, detail, overlay: false });   // drag the left one all the way
  detail = L.clampDetail(9999, { viewport: v, side, detail, overlay: false }); // then the right one
  assert.ok(stage(v, { side, detail }) >= L.MIN_STAGE, `stage ${stage(v, { side, detail })}`);
  assert.ok(side >= L.MIN_SIDE && detail >= L.MIN_DETAIL);
});

test("fitToViewport leaves widths alone when they fit", () => {
  assert.deepEqual(L.fitToViewport({ viewport: 1600, side: 360, detail: 380, overlay: false }), { side: 360, detail: 380 });
});

test("fitToViewport shrinks both panels (not the graph) when the window gets narrow", () => {
  const out = L.fitToViewport({ viewport: 1200, side: 500, detail: 700, overlay: false });
  assert.ok(stage(1200, out) >= L.MIN_STAGE);
  assert.ok(out.side < 500 && out.detail < 700, "both gave something up");
  assert.ok(out.side >= L.MIN_SIDE && out.detail >= L.MIN_DETAIL);
});

test("fitToViewport: for any window the wide layout can exist in, the graph keeps its minimum (property test)", () => {
  let seed = 12345;
  const rnd = (lo, hi) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return lo + (seed % (hi - lo + 1)); };
  for (let i = 0; i < 500; i++) {
    const viewport = rnd(1101, 3000); // the wide layout starts above 1100px
    const out = L.fitToViewport({ viewport, side: rnd(0, 2000), detail: rnd(0, 2000), overlay: false });
    assert.ok(out.side >= L.MIN_SIDE && out.detail >= L.MIN_DETAIL, JSON.stringify({ viewport, out }));
    assert.ok(stage(viewport, out) >= L.MIN_STAGE, JSON.stringify({ viewport, out, stage: stage(viewport, out) }));
  }
});

test("fitToViewport in the overlay layout keeps the sidebar and the graph apart, detail may float", () => {
  const out = L.fitToViewport({ viewport: 800, side: 900, detail: 2000, overlay: true });
  assert.equal(out.side, 800 - L.HANDLE - L.MIN_STAGE);
  assert.equal(out.detail, Math.floor(800 * 0.96));
});

test("fitSide: measured tabs plus the border, within the minimum, the cap and the room", () => {
  const base = { viewport: 1600, detail: 380, overlay: false };
  assert.equal(L.fitSide({ ...base, tabsWidth: 300 }), 302, "tabs + border + a pixel of slack");
  assert.equal(L.fitSide({ ...base, tabsWidth: 100 }), L.MIN_SIDE, "never below the minimum");
  assert.equal(L.fitSide({ ...base, tabsWidth: 900 }), 420, "capped");
  assert.equal(L.fitSide({ ...base, viewport: 1100, tabsWidth: 900 }), Math.floor(1100 * 0.35), "capped by the window share");
  assert.equal(L.fitSide({ ...base, tabsWidth: 412.2 }), 415, "fractional widths round up so the tabs really fit");
});

test("initialWidths: saved widths win, otherwise the fitted sidebar and the default detail width", () => {
  const base = { viewport: 1600, overlay: false, tabsWidth: 380 };
  assert.deepEqual(L.initialWidths({ ...base }), { side: 382, detail: L.DEFAULT_DETAIL });
  assert.deepEqual(L.initialWidths({ ...base, savedSide: 250, savedDetail: 500 }), { side: 250, detail: 500 });
  const squeezed = L.initialWidths({ ...base, viewport: 1150, savedSide: 600, savedDetail: 700 });
  assert.ok(stage(1150, squeezed) >= L.MIN_STAGE);
});

test("layout.cjs contains nothing that could break an inlined script", () => {
  const src = fs.readFileSync(path.join(root, "viewer", "layout.cjs"), "utf8");
  assert.ok(!src.includes("<" + "!--"));
  assert.ok(!/<\/script/i.test(src));
});
