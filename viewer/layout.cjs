/**
 * Width rules for the two resizable panels of the viewer, as pure functions (no DOM), so they can be unit tested.
 * The browser code measures the window and the tab bar, asks these functions what is allowed, and applies the answer.
 *
 * Two panels, Browse ("side") and Details ("detail"), each dock to an edge of the window (left, right, top, bottom); the
 * graph takes what is left. Details is wrapped around the graph first, then Browse around that, so Browse is outermost.
 * Today's layout is Browse left, Details right:  [ side | handle | graph | handle | detail ]
 * In the overlay layout (narrow windows) Browse is a left column and the detail panel floats over the right edge.
 *
 * The rule that keeps the graph usable is the same on both axes: the panels docked on an axis, their handles and the
 * graph's minimum must fit the window along that axis (limitsOn, fitOn). The older width-only functions below are that
 * rule for the horizontal axis.
 *
 * Works in the browser (window.MapoLayout) and in node (require).
 */
"use strict";

const HANDLE = 7;            // width of one splitter
const MIN_STAGE = 260;       // the graph area is never narrower than this
const MIN_SIDE = 220;
const MIN_DETAIL = 300;
const DEFAULT_DETAIL = 380;
const FIT_CAP = 420;         // the fitted sidebar never exceeds this ...
const FIT_SHARE = 0.35;      // ... nor this share of the window
const OVERLAY_SHARE = 0.96;  // a floating detail panel may cover almost the whole window

/** @typedef {"left" | "right" | "top" | "bottom"} Dock an edge of the window a panel sits against */
/** @typedef {"side" | "detail"} PanelKey Browse is "side", Details is "detail" */
/** @typedef {"x" | "y"} Axis x: a panel docked left or right has a width; y: one docked top or bottom has a height */
/** @typedef {{ side: Dock, detail: Dock }} Layout where each panel is docked */
/** @typedef {{ key: PanelKey, size: number, min: number }} Item a panel on an axis */
/** @typedef {{ w: number, h: number }} Size */
/** @typedef {{ side: Size, detail: Size }} Sizes */
/** @typedef {{ viewport: Size, top?: number, layout: Layout, sizes: Sizes, overlay?: boolean }} Context what the rules below are asked about: the window, the header's height, the layout and the sizes */
/** @typedef {{ viewport: number, side: number, detail: number, overlay?: boolean }} Widths the horizontal-only rules' input */

/** @param {number} w @param {number} lo @param {number} hi @returns {number} */
const clamp = (w, lo, hi) => Math.round(Math.max(lo, Math.min(Math.max(lo, hi), w)));

/**
 * Along one axis: the largest size each panel may take. items: [{ key, size }], the panels docked on that axis;
 * total: the window's length on that axis; minStage: the least the graph may keep.
 * @param {number} total
 * @param {{ key: string, size: number }[]} items
 * @param {number} minStage
 * @returns {Record<string, number>}
 */
function limitsOn(total, items, minStage) {
  const sum = items.reduce((a, i) => a + i.size, 0);
  /** @type {Record<string, number>} */
  const out = {};
  for (const i of items) out[i.key] = total - HANDLE * items.length - minStage - (sum - i.size);
  return out;
}

/**
 * Along one axis: bring the panels inside the window. items: [{ key, size, min }]. Every panel gives up room in
 * proportion to how much it has above its minimum, so none is crushed first; the graph is never the one to shrink.
 * @param {number} total
 * @param {Item[]} items
 * @param {number} minStage
 * @returns {Item[]}
 */
function fitOn(total, items, minStage) {
  const out = items.map((i) => ({ ...i, size: Math.max(i.min, Math.round(i.size)) }));
  const budget = total - HANDLE * out.length - minStage;
  const excess = out.reduce((a, i) => a + i.size, 0) - budget;
  const room = out.reduce((a, i) => a + i.size - i.min, 0);
  if (excess <= 0 || room <= 0) return out;
  const f = Math.min(1, excess / room);
  for (const i of out) i.size -= Math.round((i.size - i.min) * f);
  // rounding can leave a pixel or two over budget: take it from whichever panel still has room
  let rest = out.reduce((a, i) => a + i.size, 0) - budget;
  for (const i of out) { if (rest <= 0) break; const t = Math.min(rest, i.size - i.min); i.size -= t; rest -= t; }
  return out;
}

/**
 * Largest width each panel may take, given the other one.
 * @param {Widths} input
 * @returns {{ sideMax: number, detailMax: number }}
 */
function limits({ viewport, side, detail, overlay }) {
  if (overlay) {
    return { sideMax: viewport - HANDLE - MIN_STAGE, detailMax: Math.floor(viewport * OVERLAY_SHARE) };
  }
  const m = limitsOn(viewport, [{ key: "side", size: side }, { key: "detail", size: detail }], MIN_STAGE);
  return { sideMax: m.side, detailMax: m.detail };
}

/**
 * @param {number} w
 * @param {Widths} ctx
 * @returns {number}
 */
const clampSide = (w, ctx) => clamp(w, MIN_SIDE, limits(ctx).sideMax);
/**
 * @param {number} w
 * @param {Widths} ctx
 * @returns {number}
 */
const clampDetail = (w, ctx) => clamp(w, MIN_DETAIL, limits(ctx).detailMax);

/**
 * Bring both widths inside the window. Used at start-up and when the window is resized (a drag only moves
 * one panel and uses clampSide / clampDetail). Both panels give up room in proportion to how much room
 * above its minimum each one has, so neither is crushed first.
 * @param {Widths} input
 * @returns {{ side: number, detail: number }}
 */
function fitToViewport({ viewport, side, detail, overlay }) {
  side = Math.max(MIN_SIDE, Math.round(side));
  detail = Math.max(MIN_DETAIL, Math.round(detail));
  if (overlay) {
    return { side: clamp(side, MIN_SIDE, viewport - HANDLE - MIN_STAGE), detail: clamp(detail, MIN_DETAIL, viewport * OVERLAY_SHARE) };
  }
  const [a, b] = fitOn(viewport, [{ key: "side", size: side, min: MIN_SIDE }, { key: "detail", size: detail, min: MIN_DETAIL }], MIN_STAGE);
  return { side: a.size, detail: b.size };
}

/**
 * The sidebar width at which the tabs fit in one row: the measured width of the tab bar plus the panel's
 * border and a pixel of slack (browsers round measured widths), capped so it cannot take over the window.
 * @param {{ tabsWidth: number, viewport: number, detail: number, overlay?: boolean, border?: number, slack?: number }} input
 * @returns {number}
 */
function fitSide({ tabsWidth, viewport, detail, overlay, border = 1, slack = 1 }) {
  const cap = Math.min(FIT_CAP, Math.floor(viewport * FIT_SHARE));
  const room = limits({ viewport, side: MIN_SIDE, detail, overlay }).sideMax;
  return clamp(Math.ceil(tabsWidth) + border + slack, MIN_SIDE, Math.min(cap, room));
}

/**
 * Widths at page load: what was saved, else the fitted sidebar and the default detail width, then fitted to the window.
 * @param {{ viewport: number, overlay?: boolean, savedSide?: number, savedDetail?: number, tabsWidth: number }} input
 * @returns {{ side: number, detail: number }}
 */
function initialWidths({ viewport, overlay, savedSide, savedDetail, tabsWidth }) {
  const detail = savedDetail !== undefined && savedDetail > 0 ? savedDetail : DEFAULT_DETAIL;
  const side = savedSide !== undefined && savedSide > 0 ? savedSide : fitSide({ tabsWidth, viewport, detail, overlay });
  return fitToViewport({ viewport, side, detail, overlay });
}

// ───────────────────────── docking ─────────────────────────

/** @type {Dock[]} */
const EDGES = ["left", "right", "top", "bottom"];
/** @type {Record<Dock, Axis>} */
const AXIS = { left: "x", right: "x", top: "y", bottom: "y" };   // x: the panel has a width; y: it has a height
/** @type {Layout} */
const DEFAULT_LAYOUT = { side: "left", detail: "right" };         // Browse left, Details right: the three columns
/** @type {Record<Axis, Record<PanelKey, number>>} */
const MINS = { x: { side: MIN_SIDE, detail: MIN_DETAIL }, y: { side: 120, detail: 140 } };
/** @type {Record<Axis, number>} */
const MIN_STAGE_AXIS = { x: MIN_STAGE, y: 300 };
/** @type {{ x: { detail: number }, y: { side: number, detail: number } }} */
const DEFAULT_SIZE = { x: { detail: DEFAULT_DETAIL }, y: { side: 200, detail: 260 } };  // the Browse width is fitted to its tabs
/** @type {{ id: string, label: string, layout: Layout }[]} */
const PRESETS = [
  { id: "columns", label: "Columns", layout: { side: "left", detail: "right" } },
  { id: "mirrored", label: "Mirrored", layout: { side: "right", detail: "left" } },
  { id: "below", label: "Details below", layout: { side: "left", detail: "bottom" } },
  { id: "above", label: "Details above", layout: { side: "left", detail: "top" } },
  { id: "rows", label: "Rows", layout: { side: "top", detail: "bottom" } },
  { id: "bar", label: "Browse on top", layout: { side: "top", detail: "right" } },
];

/**
 * @param {unknown} e
 * @returns {e is Dock}
 */
const isEdge = (e) => EDGES.includes(/** @type {Dock} */ (e));
/**
 * @param {Dock} edge
 * @returns {Axis}
 */
const axisOf = (edge) => AXIS[edge];
/**
 * @param {{ side?: unknown, detail?: unknown } | null | undefined} l
 * @returns {Layout}
 */
const normalizeLayout = (l) => (l && isEdge(l.side) && isEdge(l.detail) ? { side: l.side, detail: l.detail } : { ...DEFAULT_LAYOUT });
/**
 * "left,right" (Browse's edge, then Details') <-> { side, detail }. Anything else is the default layout.
 * @param {Layout} l
 * @returns {string}
 */
const layoutKey = (l) => l.side + "," + l.detail;
/**
 * @param {unknown} text
 * @returns {Layout}
 */
function parseLayout(text) {
  const [side, detail, ...rest] = String(text || "").split(",");
  return !rest.length && isEdge(side) && isEdge(detail) ? { side, detail } : { ...DEFAULT_LAYOUT };
}
/**
 * The preset that has exactly these edges, or null.
 * @param {Layout} l
 * @returns {string | null}
 */
function presetOf(l) { const p = PRESETS.find((x) => x.layout.side === l.side && x.layout.detail === l.detail); return p ? p.id : null; }

/**
 * The CSS grid for a layout. Details is wrapped around the graph first, then Browse around the result; a handle track
 * lies between each panel and what it wraps. A panel on the left or right adds a column that spans every row so far, one
 * on the top or bottom a row that spans every column so far. Area names: top (the header), side, splits (its handle),
 * stage (the graph), splitd, detail. opts.tracks overrides a track size (the small diagrams in Settings use it);
 * opts.header false leaves out the header row.
 * @param {Layout} layout
 * @param {{ tracks?: Record<string, string>, header?: boolean }} [opts]
 * @returns {{ columns: string, rows: string, areas: string, cells: string[][] }}
 */
function grid(layout, opts = {}) {
  const T = { sideW: "var(--side-w)", detailW: "var(--detail-w)", sideH: "var(--side-h)", detailH: "var(--detail-h)", handle: HANDLE + "px", stage: "minmax(0, 1fr)", top: "auto", ...(opts.tracks || {}) };
  let cols = [T.stage], rows = [T.stage], cells = [["stage"]];
  /** @param {PanelKey} key @param {Dock} edge @param {string} handle */
  const wrap = (key, edge, handle) => {
    const size = AXIS[edge] === "x" ? (key === "side" ? T.sideW : T.detailW) : (key === "side" ? T.sideH : T.detailH);
    /** @param {string} name */
    const across = (name) => Array(cols.length).fill(name);
    if (edge === "left") { cols = [size, T.handle, ...cols]; cells = cells.map((r) => [key, handle, ...r]); }
    else if (edge === "right") { cols = [...cols, T.handle, size]; cells = cells.map((r) => [...r, handle, key]); }
    else if (edge === "top") { rows = [size, T.handle, ...rows]; cells = [across(key), across(handle), ...cells]; }
    else { rows = [...rows, T.handle, size]; cells = [...cells, across(handle), across(key)]; }
  };
  const docked = normalizeLayout(layout);
  wrap("detail", docked.detail, "splitd");
  wrap("side", docked.side, "splits");
  if (opts.header !== false) { rows = [T.top, ...rows]; cells = [Array(cols.length).fill("top"), ...cells]; }
  return { columns: cols.join(" "), rows: rows.join(" "), areas: cells.map((r) => '"' + r.join(" ") + '"').join(" "), cells };
}

/**
 * What the panel's size becomes when its handle is dragged to (x, y); rect is the panel's box when the drag began.
 * @param {Dock} edge
 * @param {{ left: number, right: number, top: number, bottom: number }} rect
 * @param {number} x
 * @param {number} y
 * @returns {number}
 */
function sizeFromPointer(edge, rect, x, y) {
  const half = 3; // the pointer is on the middle of a 7 px handle
  if (edge === "left") return x - half - rect.left;
  if (edge === "right") return rect.right - x - half;
  if (edge === "top") return y - half - rect.top;
  return rect.bottom - y - half;
}
/**
 * The arrow keys that make a panel docked at this edge bigger and smaller.
 * @param {Dock} edge
 * @returns {string}
 */
const growKey = (edge) => ({ left: "ArrowRight", right: "ArrowLeft", top: "ArrowDown", bottom: "ArrowUp" })[edge];
/**
 * @param {Dock} edge
 * @returns {string}
 */
const shrinkKey = (edge) => ({ left: "ArrowLeft", right: "ArrowRight", top: "ArrowUp", bottom: "ArrowDown" })[edge];

// ctx for everything below: { viewport: { w, h }, top: header height, layout, sizes: { side: { w, h }, detail: { w, h } }, overlay }
/**
 * @param {Context} ctx
 * @returns {Layout}
 */
const effective = (ctx) => (ctx.overlay ? DEFAULT_LAYOUT : normalizeLayout(ctx.layout)); // narrow windows ignore the choice
/**
 * @param {Context} ctx
 * @param {Axis} axis
 * @returns {number}
 */
const lengthOn = (ctx, axis) => (axis === "x" ? ctx.viewport.w : ctx.viewport.h - (ctx.top || 0));
/**
 * @param {Context} ctx
 * @param {PanelKey} key
 * @param {Axis} axis
 * @returns {number}
 */
const sizeIn = (ctx, key, axis) => ctx.sizes[key][axis === "x" ? "w" : "h"];
/**
 * The panels that share an axis: [{ key, size, min }]. A floating detail panel takes no room.
 * @param {Context} ctx
 * @param {Axis} axis
 * @returns {Item[]}
 */
function itemsOn(ctx, axis) {
  const eff = effective(ctx);
  return /** @type {PanelKey[]} */ (["side", "detail"]).filter((k) => AXIS[eff[k]] === axis && !(ctx.overlay && k === "detail"))
    .map((k) => ({ key: k, size: sizeIn(ctx, k, axis), min: MINS[axis][k] }));
}
/**
 * Which dimension of a panel the layout uses: "w" or "h".
 * @param {Context} ctx
 * @param {PanelKey} key
 * @returns {"w" | "h"}
 */
const dimOf = (ctx, key) => (AXIS[effective(ctx)[key]] === "x" ? "w" : "h");

/**
 * @param {PanelKey} key
 * @param {Context} ctx
 * @returns {number}
 */
function maxSize(key, ctx) {
  if (ctx.overlay && key === "detail") return Math.floor(ctx.viewport.w * OVERLAY_SHARE);
  const axis = AXIS[effective(ctx)[key]];
  return limitsOn(lengthOn(ctx, axis), itemsOn(ctx, axis), MIN_STAGE_AXIS[axis])[key];
}
/**
 * @param {PanelKey} key
 * @param {Context} ctx
 * @returns {number}
 */
const minSize = (key, ctx) => MINS[AXIS[effective(ctx)[key]]][key];
/**
 * @param {PanelKey} key
 * @param {number} value
 * @param {Context} ctx
 * @returns {number}
 */
const clampSize = (key, value, ctx) => clamp(value, minSize(key, ctx), maxSize(key, ctx));

/**
 * Both panels' sizes brought inside the window on both axes. Returns a new sizes object; the other dimension of a panel is left alone.
 * @param {Context} ctx
 * @returns {Sizes}
 */
function fitSizes(ctx) {
  const out = { side: { ...ctx.sizes.side }, detail: { ...ctx.sizes.detail } };
  for (const axis of /** @type {Axis[]} */ (["x", "y"])) {
    const d = axis === "x" ? "w" : "h";
    for (const i of fitOn(lengthOn(ctx, axis), itemsOn(ctx, axis), MIN_STAGE_AXIS[axis])) out[i.key][d] = i.size;
  }
  if (ctx.overlay) out.detail.w = clamp(out.detail.w, MIN_DETAIL, ctx.viewport.w * OVERLAY_SHARE);
  return out;
}

/**
 * The Browse width at which the tabs fit in one row (see fitSide), however Details is docked.
 * @param {number} tabsWidth
 * @param {Context} ctx
 * @param {{ border?: number, slack?: number }} [options]
 * @returns {number}
 */
function fitSideWidth(tabsWidth, ctx, { border = 1, slack = 1 } = {}) {
  const others = itemsOn(ctx, "x").filter((i) => i.key !== "side");
  const room = limitsOn(lengthOn(ctx, "x"), [{ key: "side", size: MIN_SIDE }, ...others], MIN_STAGE).side;
  const cap = Math.min(FIT_CAP, Math.floor(ctx.viewport.w * FIT_SHARE));
  return clamp(Math.ceil(tabsWidth) + border + slack, MIN_SIDE, Math.min(cap, room));
}

/**
 * The size a panel resets to along its axis. Browse's width is the fitted one, which only the page can measure.
 * @param {PanelKey} key
 * @param {Axis} axis
 * @param {number} tabsWidth
 * @param {Context} ctx
 * @returns {number}
 */
const defaultSize = (key, axis, tabsWidth, ctx) => (key === "side" && axis === "x" ? fitSideWidth(tabsWidth, ctx) : /** @type {Record<string, number>} */ (DEFAULT_SIZE[axis])[key]);

/**
 * Sizes at page load: what was saved (saved.side.w, ...), else the defaults, then fitted to the window.
 * @param {{ viewport: Size, top?: number, layout: Layout, overlay?: boolean, saved?: { side?: Partial<Size>, detail?: Partial<Size> }, tabsWidth: number }} input
 * @returns {Sizes}
 */
function initialSizes({ viewport, top, layout, overlay, saved = {}, tabsWidth }) {
  /** @param {number | undefined} v @param {number} d */
  const pick = (v, d) => (v !== undefined && v > 0 ? v : d);
  /** @type {Sizes} */
  const sizes = {
    side: { w: 0, h: pick(saved.side && saved.side.h, DEFAULT_SIZE.y.side) },
    detail: { w: pick(saved.detail && saved.detail.w, DEFAULT_DETAIL), h: pick(saved.detail && saved.detail.h, DEFAULT_SIZE.y.detail) },
  };
  const ctx = { viewport, top, layout, overlay, sizes };
  sizes.side.w = pick(saved.side && saved.side.w, fitSideWidth(tabsWidth, ctx));
  return fitSizes({ ...ctx, sizes });
}

module.exports = {
  HANDLE, MIN_STAGE, MIN_SIDE, MIN_DETAIL, DEFAULT_DETAIL,
  clamp, limits, clampSide, clampDetail, fitToViewport, fitSide, initialWidths,
  EDGES, DEFAULT_LAYOUT, PRESETS, MINS, MIN_STAGE_AXIS, DEFAULT_SIZE,
  isEdge, axisOf, normalizeLayout, layoutKey, parseLayout, presetOf, grid, sizeFromPointer, growKey, shrinkKey,
  limitsOn, fitOn, effective, dimOf, maxSize, minSize, clampSize, fitSizes, fitSideWidth, defaultSize, initialSizes,
};
