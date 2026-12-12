import { test } from "node:test";
import assert from "node:assert/strict";
import { partial } from "../fakes.mjs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const L = require("../../viewer/layout.cjs");

const ALL = L.EDGES.flatMap((side) => L.EDGES.map((detail) => ({ side, detail })));

/** The rectangle each area name covers in a grid's cell matrix, or throws when an area is not one rectangle. */
function rects(cells) {
  const out = {};
  cells.forEach((row, r) => row.forEach((name, c) => {
    const b = out[name] || (out[name] = { r0: r, r1: r, c0: c, c1: c, n: 0 });
    b.r0 = Math.min(b.r0, r); b.r1 = Math.max(b.r1, r); b.c0 = Math.min(b.c0, c); b.c1 = Math.max(b.c1, c); b.n++;
  }));
  for (const [name, b] of Object.entries(out)) assert.equal(b.n, (b.r1 - b.r0 + 1) * (b.c1 - b.c0 + 1), `${name} is not a rectangle`);
  return out;
}

test("grid: the default layout is exactly today's template", () => {
  const g = L.grid(L.DEFAULT_LAYOUT);
  assert.equal(g.columns, "var(--side-w) 7px minmax(0, 1fr) 7px var(--detail-w)");
  assert.equal(g.rows, "auto minmax(0, 1fr)");
  assert.equal(g.areas, '"top top top top top" "side splits stage splitd detail"');
});

test("grid: Browse left with Details below the graph only", () => {
  const g = L.grid({ side: "left", detail: "bottom" });
  assert.equal(g.columns, "var(--side-w) 7px minmax(0, 1fr)");
  assert.equal(g.rows, "auto minmax(0, 1fr) 7px var(--detail-h)");
  assert.equal(g.areas, '"top top top" "side splits stage" "side splits splitd" "side splits detail"');
});

test("grid: Browse on top spans the full width, Details beside the graph under it", () => {
  const g = L.grid({ side: "top", detail: "left" });
  assert.equal(g.areas, '"top top top" "side side side" "splits splits splits" "detail splitd stage"');
});

test("grid: both panels on one side, Browse outermost", () => {
  const g = L.grid({ side: "left", detail: "left" });
  assert.equal(g.areas, '"top top top top top" "side splits detail splitd stage"');
});

test("grid: all 16 layouts are well formed", () => {
  for (const layout of ALL) {
    const g = L.grid(layout);
    const cols = g.columns.split(/ (?![^(]*\))/).length; // split on spaces outside parentheses
    const r = rects(g.cells);
    const name = JSON.stringify(layout);
    assert.deepEqual(Object.keys(r).sort(), ["detail", "side", "splitd", "splits", "stage", "top"], name);
    assert.equal(g.cells[0].length, cols, name + " column tracks match the cells");
    assert.equal(g.rows.split(/ (?![^(]*\))/).length, g.cells.length, name + " row tracks match the cells");
    assert.deepEqual(r.stage, { r0: r.stage.r0, r1: r.stage.r0, c0: r.stage.c0, c1: r.stage.c0, n: 1 }, name + " the graph is one cell");
    assert.deepEqual([r.top.r0, r.top.r1, r.top.c0, r.top.c1], [0, 0, 0, cols - 1], name + " the header spans the top");
    // each handle lies directly between its panel and what the panel wraps, along the panel's axis
    for (const [key, handle] of [["side", "splits"], ["detail", "splitd"]]) {
      const p = r[key], h = r[handle], edge = layout[key];
      if (edge === "left") assert.deepEqual([h.c0, h.r0, h.r1], [p.c1 + 1, p.r0, p.r1], `${name} ${key}`);
      if (edge === "right") assert.deepEqual([h.c1, h.r0, h.r1], [p.c0 - 1, p.r0, p.r1], `${name} ${key}`);
      if (edge === "top") assert.deepEqual([h.r0, h.c0, h.c1], [p.r1 + 1, p.c0, p.c1], `${name} ${key}`);
      if (edge === "bottom") assert.deepEqual([h.r1, h.c0, h.c1], [p.r0 - 1, p.c0, p.c1], `${name} ${key}`);
    }
    // Browse is the outer one: it touches the window edge it is docked to
    const b = r.side;
    if (layout.side === "left") assert.equal(b.c0, 0, name);
    if (layout.side === "right") assert.equal(b.c1, cols - 1, name);
    if (layout.side === "top") assert.equal(b.r0, 1, name);
    if (layout.side === "bottom") assert.equal(b.r1, g.cells.length - 1, name);
  }
});

test("grid: small diagrams can override the tracks and leave out the header", () => {
  const g = L.grid({ side: "left", detail: "right" }, { header: false, tracks: { sideW: "10px", detailW: "10px", handle: "1px" } });
  assert.equal(g.columns, "10px 1px minmax(0, 1fr) 1px 10px");
  assert.equal(g.rows, "minmax(0, 1fr)");
  assert.equal(g.areas, '"side splits stage splitd detail"');
});

test("layout choice: parse, key, presets, and anything unusable is the default", () => {
  assert.deepEqual(L.parseLayout("top,bottom"), { side: "top", detail: "bottom" });
  assert.deepEqual(L.parseLayout(L.layoutKey({ side: "right", detail: "left" })), { side: "right", detail: "left" });
  for (const bad of [null, "", "left", "left,sideways", "left,right,top", "up,down"]) assert.deepEqual(L.parseLayout(bad), L.DEFAULT_LAYOUT, String(bad));
  assert.deepEqual(L.normalizeLayout({ side: "x" }), L.DEFAULT_LAYOUT);
  assert.equal(L.presetOf({ side: "left", detail: "bottom" }), "below");
  assert.equal(L.presetOf({ side: "right", detail: "bottom" }), null, "no diagram for this one");
  assert.equal(L.PRESETS.length, 6);
  for (const p of L.PRESETS) assert.equal(L.presetOf(p.layout), p.id);
});

test("sizeFromPointer and the keys agree on which way is bigger", () => {
  const rect = { left: 0, right: 1000, top: 60, bottom: 900 };
  assert.equal(L.sizeFromPointer("left", { ...rect, right: 300 }, 363, 0), 360);
  assert.equal(L.sizeFromPointer("right", { ...rect, left: 600 }, 603, 0), 394);
  assert.equal(L.sizeFromPointer("top", { ...rect, bottom: 300 }, 0, 263), 200);
  assert.equal(L.sizeFromPointer("bottom", { ...rect, top: 600 }, 0, 700), 197);
  for (const e of L.EDGES) assert.notEqual(L.growKey(e), L.shrinkKey(e));
  assert.equal(L.growKey("left"), "ArrowRight");
  assert.equal(L.growKey("right"), "ArrowLeft");
  assert.equal(L.growKey("top"), "ArrowDown");
  assert.equal(L.growKey("bottom"), "ArrowUp");
});

const ctx = (layout, over = {}) => ({ viewport: { w: 1600, h: 900 }, top: 62, layout, overlay: false, sizes: { side: { w: 360, h: 200 }, detail: { w: 380, h: 260 } }, ...over });
const stageOn = (c, sizes, axis) => {
  const eff = L.effective(c);
  const on = ["side", "detail"].filter((k) => L.axisOf(eff[k]) === axis && !(c.overlay && k === "detail"));
  const total = axis === "x" ? c.viewport.w : c.viewport.h - c.top;
  return total - on.reduce((a, k) => a + sizes[k][axis === "x" ? "w" : "h"] + L.HANDLE, 0);
};

test("limits on one axis: horizontal rule is unchanged, vertical has its own minimum", () => {
  const c = ctx({ side: "left", detail: "right" });
  assert.equal(L.maxSize("side", c), 1600 - 380 - 14 - L.MIN_STAGE);
  assert.equal(L.maxSize("detail", c), 1600 - 360 - 14 - L.MIN_STAGE);
  const rows = ctx({ side: "top", detail: "bottom" });
  assert.equal(L.maxSize("side", rows), 900 - 62 - 260 - 14 - L.MIN_STAGE_AXIS.y);
  assert.equal(L.maxSize("detail", rows), 900 - 62 - 200 - 14 - L.MIN_STAGE_AXIS.y);
});

test("limits: panels on different axes do not take room from each other", () => {
  const c = ctx({ side: "left", detail: "bottom" });
  assert.equal(L.maxSize("side", c), 1600 - L.HANDLE - L.MIN_STAGE, "alone on the horizontal axis");
  assert.equal(L.maxSize("detail", c), 900 - 62 - L.HANDLE - L.MIN_STAGE_AXIS.y, "alone on the vertical axis");
});

test("clampSize respects the minimum of the axis the panel is on", () => {
  assert.equal(L.clampSize("detail", 5, ctx({ side: "left", detail: "right" })), L.MIN_DETAIL);
  assert.equal(L.clampSize("detail", 5, ctx({ side: "left", detail: "bottom" })), L.MINS.y.detail);
  assert.equal(L.clampSize("side", 5, ctx({ side: "top", detail: "right" })), L.MINS.y.side);
});

test("a panel moved to another axis keeps the size it had on the first", () => {
  const c = ctx({ side: "left", detail: "bottom" }, { sizes: { side: { w: 360, h: 200 }, detail: { w: 700, h: 260 } } });
  const out = L.fitSizes(c);
  assert.equal(out.detail.w, 700, "its width is not on any axis in this layout, so nothing touched it");
  assert.equal(out.detail.h, 260);
});

test("fitSizes: for every layout and window the graph keeps its minimum on both axes (property test)", () => {
  let seed = 99;
  const rnd = (lo, hi) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return lo + (seed % (hi - lo + 1)); };
  for (let i = 0; i < 800; i++) {
    const layout = ALL[rnd(0, 15)];
    const c = ctx(layout, { viewport: { w: rnd(1101, 3000), h: rnd(700, 1800) }, sizes: { side: { w: rnd(0, 2000), h: rnd(0, 1500) }, detail: { w: rnd(0, 2000), h: rnd(0, 1500) } } });
    const out = L.fitSizes(c);
    for (const key of ["side", "detail"]) {
      const axis = L.axisOf(layout[key]), d = axis === "x" ? "w" : "h";
      assert.ok(out[key][d] >= L.MINS[axis][key], JSON.stringify({ layout, key, out }));
    }
    for (const axis of ["x", "y"]) assert.ok(stageOn(c, out, axis) >= L.MIN_STAGE_AXIS[axis], JSON.stringify({ layout, axis, vp: c.viewport, out, stage: stageOn(c, out, axis) }));
  }
});

test("dragging both panels to their limits, in any layout, leaves the graph at its minimum", () => {
  for (const layout of ALL) {
    let c = ctx(layout);
    for (const key of /** @type {("side" | "detail")[]} */ (["side", "detail"])) {
      const d = L.dimOf(c, key);
      const sizes = { side: { ...c.sizes.side }, detail: { ...c.sizes.detail } };
      sizes[key][d] = L.clampSize(key, 99999, c);
      c = { ...c, sizes };
    }
    for (const axis of ["x", "y"]) assert.ok(stageOn(c, c.sizes, axis) >= L.MIN_STAGE_AXIS[axis], JSON.stringify({ layout, axis }));
  }
});

test("overlay: the chosen layout is ignored, Browse is a left column and Details floats", () => {
  const c = ctx({ side: "top", detail: "bottom" }, { overlay: true, viewport: { w: 900, h: 800 } });
  assert.deepEqual(L.effective(c), L.DEFAULT_LAYOUT);
  assert.equal(L.dimOf(c, "side"), "w");
  assert.equal(L.maxSize("side", c), 900 - L.HANDLE - L.MIN_STAGE);
  assert.equal(L.maxSize("detail", c), Math.floor(900 * 0.96));
  const out = L.fitSizes({ ...c, sizes: { side: { w: 900, h: 200 }, detail: { w: 2000, h: 260 } } });
  assert.equal(out.side.w, 900 - L.HANDLE - L.MIN_STAGE);
  assert.equal(out.detail.w, Math.floor(900 * 0.96));
});

test("fitSideWidth: the tabs plus the border, within the cap and the room, however Details is docked", () => {
  assert.equal(L.fitSideWidth(300, ctx({ side: "left", detail: "right" })), 302);
  assert.equal(L.fitSideWidth(900, ctx({ side: "left", detail: "bottom" })), 420, "capped");
  assert.equal(L.fitSideWidth(100, ctx({ side: "left", detail: "bottom" })), L.MIN_SIDE);
  const narrow = ctx({ side: "left", detail: "left" }, { viewport: { w: 1101, h: 900 }, sizes: { side: { w: 300, h: 200 }, detail: { w: 600, h: 260 } } });
  assert.ok(L.fitSideWidth(900, narrow) <= 1101 - 600 - 2 * L.HANDLE - L.MIN_STAGE, "leaves room for the other panel on the same side");
});

test("initialSizes: saved sizes win, otherwise the defaults, then everything is fitted", () => {
  const base = { viewport: { w: 1600, h: 900 }, top: 62, layout: { side: "left", detail: "right" }, overlay: false, tabsWidth: 380 };
  const fresh = L.initialSizes(partial(base));
  assert.deepEqual(fresh, { side: { w: 382, h: 200 }, detail: { w: L.DEFAULT_DETAIL, h: 260 } });
  const saved = L.initialSizes(partial({ ...base, saved: { side: { w: 250, h: 150 }, detail: { w: 500, h: 220 } } }));
  assert.deepEqual(saved, { side: { w: 250, h: 150 }, detail: { w: 500, h: 220 } });
  const squeezed = L.initialSizes({ ...base, viewport: { w: 1150, h: 700 }, layout: { side: "top", detail: "bottom" }, saved: { side: { w: 250, h: 600 }, detail: { w: 500, h: 600 } } });
  for (const axis of ["x", "y"]) assert.ok(stageOn({ ...base, viewport: { w: 1150, h: 700 }, layout: { side: "top", detail: "bottom" } }, squeezed, axis) >= L.MIN_STAGE_AXIS[axis]);
});

test("defaultSize: Browse's width is fitted to its tabs, every other default is a constant", () => {
  const c = ctx({ side: "left", detail: "right" });
  assert.equal(L.defaultSize("side", "x", 300, c), 302);
  assert.equal(L.defaultSize("side", "y", 300, c), L.DEFAULT_SIZE.y.side);
  assert.equal(L.defaultSize("detail", "x", 300, c), L.DEFAULT_DETAIL);
  assert.equal(L.defaultSize("detail", "y", 300, c), L.DEFAULT_SIZE.y.detail);
});
