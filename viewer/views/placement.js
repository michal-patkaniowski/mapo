/**
 * Where the details card is over the chart (the rules are viewer/place.cjs): beside the box of the selected component, following it while the
 * chart is moved, zoomed or resized; for everything else docked to the left or right edge, on the side with fewer of the boxes it lights up.
 * The reader can take the card by its header and put it anywhere over the chart, and pull its edges to make it wider, narrower, taller or shorter; it then stays where
 * it was put and as large as it was made (also for the next thing selected, and after a reload) until the header is double-clicked, which gives it back to the rules.
 * The list a rail button opens is movable the same way (by its header, remembered, a double click puts it back). Both are sized and put with inline styles; on a narrow
 * window the stylesheet makes them sheets across the page and nothing is set here.
 * Reads the page's context (viewer/app.js) and the graph's elements; draws nothing of its own.
 */
(() => {
"use strict";
const A = window.MapoApp;
const { $, S, stepComp, appState } = A;
const PL = window.MapoPlace;
const CARD_W = 460;
/** Where the reader put the card, in the chart's coordinates (its top left), or null while the rules place it. */
/** @type {{ x: number, y: number } | null} */
let manual = null;
const MANUAL_KEY = "mapo-card";
/** The width and height the reader gave the card (either may be null: not chosen), in pixels. */
/** @type {{ w: number | null, h: number | null } | null} */
let sized = null;
const SIZE_KEY = "mapo-card-size";
/** Where the reader put the list over the chart (its top left), or null while the stylesheet places it. */
/** @type {{ x: number, y: number } | null} */
let listAt = null;
const LIST_KEY = "mapo-list";
/** The width the reader gave the list, in pixels, or null while the stylesheet decides. */
/** @type {number | null} */
let listW = null;
const LIST_W_KEY = "mapo-list-width";
/** The height the reader gave the list, in pixels, or null while the stylesheet gives it the chart's height. */
/** @type {number | null} */
let listH = null;
const LIST_H_KEY = "mapo-list-height";
const LIST_MIN = 280, LIST_MAX_SHARE = 0.7, LIST_MIN_H = 160, LIST_MARGIN = 10;
/** @type {HTMLElement[]} the edges and corners of the card that are pulled to resize it */
let grips = [];
/** What takes hold of the card: its header, not what is clickable in it. */
const HANDLE = ".dhead, .chead";
const CLICKABLE = "a, button, input, select, textarea, summary, label, [role=menuitem], [role=button], .goes";

/** The component the card is about, when it is about a box: the selected component, or the one a flow's step is at. @returns {string | null} */
function anchorId() {
  const sel = S.sel;
  if (!sel) return null;
  if (sel.type === "component") return sel.id;
  if (sel.type === "step") return stepComp.get(sel.id) || null;
  return null;
}

/** A drawn box as a rectangle in the chart's coordinates. @param {string} id @param {DOMRect} chartRect @returns {import("../place.cjs").Rect | null} */
function boxRect(id, chartRect) {
  const el = A.views.graph.nodeEls.get(id);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left - chartRect.left, y: r.top - chartRect.top, w: r.width, h: r.height };
}

const isPhone = () => window.matchMedia("(max-width: 720px)").matches;

/** Puts the card, and then the grips round it and the list. */
function update() { layoutCard(); placeGrips(); placeList(); }

function layoutCard() {
  const card = $("#detail"), chart = $("#chart");
  if (!S.sel || isPhone()) { card.removeAttribute("style"); card.removeAttribute("data-place"); return; }
  const cr = chart.getBoundingClientRect();
  const size = { w: cr.width, h: cr.height };
  const margin = PL.MARGIN;
  const mine = PL.fitSize(sized, size);
  const width = mine.w ?? Math.min(CARD_W, size.w - 2 * margin), tallest = size.h - 2 * margin;
  // the card's own height: the one the reader gave it, or as tall as its content (up to what the chart has), read from the page
  Object.assign(card.style, { left: "0px", top: "0px", right: "auto", bottom: "auto", width: width + "px", height: mine.h ? mine.h + "px" : "auto", maxHeight: tallest + "px" });
  const natural = { w: width, h: mine.h ?? Math.min(card.offsetHeight, tallest) };
  const fly = $("#flyout");
  /** @type {import("../place.cjs").Rect[]} */
  const avoid = [];
  if (S.flyout && fly.offsetParent) { const f = fly.getBoundingClientRect(); avoid.push({ x: f.left - cr.left, y: f.top - cr.top, w: f.width, h: f.height }); }

  if (manual) {
    // where the reader put it, kept inside the chart (the window may have become smaller)
    const { x, y } = PL.keepInside(manual, natural, size);
    Object.assign(card.style, { left: x + "px", top: y + "px", maxHeight: Math.max(120, size.h - y - margin) + "px" });
    card.dataset.place = "free";
    return;
  }
  const id = anchorId();
  const anchor = id ? boxRect(id, cr) : null;
  const visible = anchor && anchor.x + anchor.w > 0 && anchor.y + anchor.h > 0 && anchor.x < size.w && anchor.y < size.h;
  // the space kept round the box is about the width of the space between lanes at this zoom, so the connections that leave the box stay in sight
  const gap = Math.round(Math.max(56, Math.min(120, 62 * S.zoom * 1.3)));
  const beside = anchor && visible ? PL.placeBeside({ anchor, card: natural, chart: size, avoid, gap }) : null;
  if (beside) {
    Object.assign(card.style, { left: beside.x + "px", top: beside.y + "px" });
    card.dataset.place = beside.side;
    return;
  }
  // docked: full height on the left or right edge
  /** @type {import("../place.cjs").Rect[]} */
  const lit = [];
  const hl = A.views.graph.highlightSets();
  for (const cid of [...hl.sel, ...hl.ring]) { const r = boxRect(cid, cr); if (r) lit.push(r); }
  const side = PL.dockSide({ lit, chart: size, leftTaken: !!avoid.length });
  Object.assign(card.style, { left: side === "left" ? margin + "px" : "auto", right: side === "right" ? margin + "px" : "auto", top: margin + "px", bottom: margin + "px", height: "auto", maxHeight: "none" });     // docked it has the chart's whole height; its width is the reader's
  card.dataset.place = "dock-" + side;
}

let frame = 0;
/** Puts the card where it belongs, once, before the next paint (a burst of scrolls or changes asks for one). */
function schedule() { if (!frame) frame = requestAnimationFrame(() => { frame = 0; update(); }); }

/**
 * Makes an element movable by its header: the pointer on the header (not on a button or link in it) takes it, a double click on the header gives it back.
 * @param {{ el: HTMLElement, handle: string, move: (at: { x: number, y: number }) => void, drop: () => void, reset: () => void }} o
 */
function movable({ el, handle, move, drop, reset }) {
  /** Whether the pointer is on the header and not on something clickable in it (what is under the pointer, not the event's target: an element that has captured the pointer is the target of all its events). @param {MouseEvent} ev @returns {boolean} */
  const onHandle = (ev) => { const t = document.elementFromPoint(ev.clientX, ev.clientY); return !!t && el.contains(t) && !!t.closest(handle) && !t.closest(CLICKABLE); };
  /** @type {{ dx: number, dy: number, id: number } | null} */
  let grab = null;
  el.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0 || isPhone() || !onHandle(ev)) return;
    const c = el.getBoundingClientRect();
    grab = { dx: ev.clientX - c.left, dy: ev.clientY - c.top, id: ev.pointerId };
    el.setPointerCapture(ev.pointerId);
    el.classList.add("dragging");
    ev.preventDefault();
  });
  el.addEventListener("pointermove", (ev) => {
    if (!grab || ev.pointerId !== grab.id) return;
    const cr = $("#chart").getBoundingClientRect();
    move({ x: Math.round(ev.clientX - cr.left - grab.dx), y: Math.round(ev.clientY - cr.top - grab.dy) });
  });
  /** @param {PointerEvent} ev */
  const end = (ev) => {
    if (!grab || ev.pointerId !== grab.id) return;
    grab = null;
    el.classList.remove("dragging");
    drop();
  };
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);
  el.addEventListener("dblclick", (ev) => { if (onHandle(ev)) reset(); });
}

/** @param {string} key @returns {unknown} what is remembered under the key, or null (nothing, or damaged) */
function recall(key) { try { return JSON.parse(A.store.get(key) || "null"); } catch (_) { return null; } }
/** @param {unknown} v @returns {boolean} */
const num = (v) => typeof v === "number" && Number.isFinite(v);

/** The card: taken by its header, and its edges pulled; both are remembered. */
function initCard() {
  const card = $("#detail");
  const at = /** @type {{ x?: unknown, y?: unknown } | null} */ (recall(MANUAL_KEY));
  if (at && num(at.x) && num(at.y)) manual = { x: /** @type {number} */ (at.x), y: /** @type {number} */ (at.y) };
  const sz = /** @type {{ w?: unknown, h?: unknown } | null} */ (recall(SIZE_KEY));
  if (sz && (num(sz.w) || num(sz.h))) sized = { w: num(sz.w) ? /** @type {number} */ (sz.w) : null, h: num(sz.h) ? /** @type {number} */ (sz.h) : null };
  const save = () => { A.store.set(MANUAL_KEY, JSON.stringify(manual)); A.store.set(SIZE_KEY, JSON.stringify(sized)); };
  movable({
    el: card, handle: HANDLE,
    move: (p) => { manual = p; update(); },
    drop: save,
    reset: () => { manual = null; sized = null; save(); update(); },
  });
  initGrips(save);
}

/**
 * The edges and corners of the card that the reader pulls: right, left, bottom, and the two bottom corners.
 * @param {() => void} save
 */
function initGrips(save) {
  const card = $("#detail"), chart = $("#chart");
  /** @type {[string, boolean, boolean, boolean, string][]} name, left, right, bottom, what it is for */
  const defs = [["e", false, true, false, "Make the card wider or narrower"], ["w", true, false, false, "Make the card wider or narrower"], ["s", false, false, true, "Make the card taller or shorter"],
    ["se", false, true, true, "Resize the card"], ["sw", true, false, true, "Resize the card"]];
  grips = defs.map(([name, left, right, bottom, title]) => {
    const g = document.createElement("div");
    g.className = "rz rz-" + name;
    g.hidden = true;
    g.title = title + " (double click: its own size again)";
    g.dataset.grip = name;
    chart.append(g);
    /** @type {{ x: number, y: number, box: import("../place.cjs").Rect, id: number } | null} */
    let pull = null;
    g.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      const box = { x: card.offsetLeft, y: card.offsetTop, w: card.offsetWidth, h: card.offsetHeight };
      pull = { x: ev.clientX, y: ev.clientY, box, id: ev.pointerId };
      g.setPointerCapture(ev.pointerId);
      g.classList.add("on");
      card.classList.add("dragging");
      ev.preventDefault();
    });
    g.addEventListener("pointermove", (ev) => {
      if (!pull || ev.pointerId !== pull.id) return;
      const cr = chart.getBoundingClientRect();
      const nb = PL.resizeBox({ box: pull.box, dx: ev.clientX - pull.x, dy: ev.clientY - pull.y, left, right, bottom, chart: { w: cr.width, h: cr.height } });
      // pulled by hand, the card stays where it is: it is the reader's now, as if it had been moved
      manual = { x: Math.round(nb.x), y: Math.round(nb.y) };
      sized = { w: left || right ? Math.round(nb.w) : (sized && sized.w), h: bottom ? Math.round(nb.h) : (sized && sized.h) };
      update();
    });
    /** @param {PointerEvent} ev */
    const end = (ev) => {
      if (!pull || ev.pointerId !== pull.id) return;
      pull = null;
      g.classList.remove("on");
      card.classList.remove("dragging");
      save();
    };
    g.addEventListener("pointerup", end);
    g.addEventListener("pointercancel", end);
    g.addEventListener("dblclick", () => { sized = null; save(); update(); });
    return g;
  });
}

/** Puts the grips on the card's edges (chart coordinates), and hides them when the card is not there or is a sheet. */
function placeGrips() {
  const card = $("#detail");
  const on = !!S.sel && !isPhone() && card.offsetParent !== null;
  const L = card.offsetLeft, T = card.offsetTop, W = card.offsetWidth, H = card.offsetHeight;
  /** @type {Record<string, [number, number, number, number]>} left, top, width, height */
  const boxes = { e: [L + W - 5, T + 28, 10, H - 56], w: [L - 5, T + 28, 10, H - 56], s: [L + 28, T + H - 5, W - 56, 10], se: [L + W - 16, T + H - 16, 20, 20], sw: [L - 4, T + H - 16, 20, 20] };
  for (const g of grips) {
    g.hidden = !on;
    const b = boxes[/** @type {string} */ (g.dataset.grip)];
    if (on && b) Object.assign(g.style, { left: b[0] + "px", top: b[1] + "px", width: b[2] + "px", height: b[3] + "px" });
  }
}

/** The list a rail button opens: taken by its header, put anywhere over the chart, remembered. */
function initList() {
  const at = /** @type {{ x?: unknown, y?: unknown } | null} */ (recall(LIST_KEY));
  if (at && num(at.x) && num(at.y)) listAt = { x: /** @type {number} */ (at.x), y: /** @type {number} */ (at.y) };
  const save = () => A.store.set(LIST_KEY, JSON.stringify(listAt));
  movable({ el: $("#flyout"), handle: ".fhead", move: (p) => { listAt = p; update(); }, drop: save, reset: () => { listAt = null; save(); update(); } });
  initListGrip();
}

/** The widest the list may be: most of the chart, never past its edges. @param {number} chartW */
const listMax = (chartW) => Math.max(LIST_MIN, Math.min(chartW - 20, Math.round(chartW * LIST_MAX_SHARE)));

/**
 * The handles on the list's edges, as the details card has them: the right, the left (it keeps the right side where it is), the bottom and the two bottom corners.
 * Pulled to make it wider, narrower, taller or shorter; remembered; a double click puts back what that handle pulls (a corner: both).
 */
function initListGrip() {
  const w = recall(LIST_W_KEY), hh = recall(LIST_H_KEY);
  if (num(w)) listW = /** @type {number} */ (w);
  if (num(hh)) listH = /** @type {number} */ (hh);
  const fly = $("#flyout");
  const save = () => { A.store.set(LIST_W_KEY, JSON.stringify(listW)); A.store.set(LIST_H_KEY, JSON.stringify(listH)); A.store.set(LIST_KEY, JSON.stringify(listAt)); };
  /** @type {[string, boolean, boolean, boolean, string][]} name, left, right, bottom, what it is for */
  const defs = [["right", false, true, false, "Make the list wider or narrower"], ["left", true, false, false, "Make the list wider or narrower"], ["bottom", false, false, true, "Make the list taller or shorter"],
    ["br", false, true, true, "Resize the list"], ["bl", true, false, true, "Resize the list"]];
  for (const [name, left, right, bottom, what] of defs) {
    const g = document.createElement("div");
    g.className = "flygrip " + name; g.title = what + " (double click: as it was)";
    g.setAttribute("role", "separator"); g.setAttribute("aria-orientation", bottom && !left && !right ? "horizontal" : "vertical"); g.setAttribute("aria-label", "Resize the list from its " + (name === "br" ? "bottom right corner" : name === "bl" ? "bottom left corner" : name + (bottom ? "" : " side")));
    fly.append(g);
    g.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      g.setPointerCapture(ev.pointerId);
      g.classList.add("on");
      const cr = $("#chart").getBoundingClientRect(), box = fly.getBoundingClientRect(), top = fly.offsetTop;
      // where on the handle it was taken: the edge does not jump to the pointer
      const grabX = right ? box.right - ev.clientX : ev.clientX - box.left, grabY = box.bottom - ev.clientY;
      /** @param {PointerEvent} e */
      const move = (e) => {
        const max = listMax(cr.width);
        if (right) listW = Math.round(Math.max(LIST_MIN, Math.min(max, e.clientX + grabX - box.left)));
        if (left) {
          listW = Math.round(Math.max(LIST_MIN, Math.min(max, box.right - e.clientX + grabX, box.right - cr.left - PL.MARGIN)));     // never past the chart's margin, or the right side would move
          listAt = { x: Math.round(box.right - cr.left - listW), y: top };     // the right side stays where it was
        }
        if (bottom) listH = Math.round(Math.max(LIST_MIN_H, Math.min(cr.height - top - LIST_MARGIN, e.clientY + grabY - box.top)));
        update();
      };
      const end = () => { g.classList.remove("on"); g.removeEventListener("pointermove", move); g.removeEventListener("pointerup", end); g.removeEventListener("pointercancel", end); save(); };
      g.addEventListener("pointermove", move); g.addEventListener("pointerup", end); g.addEventListener("pointercancel", end);
    });
    g.addEventListener("dblclick", () => { if (left || right) listW = null; if (bottom) listH = null; save(); update(); });
  }
}

/** Puts the list where the reader left it (kept inside the chart), or leaves it to the stylesheet. */
function placeList() {
  const fly = $("#flyout");
  const chart = $("#chart").getBoundingClientRect();
  if (listW === null || isPhone()) fly.style.removeProperty("width");
  else fly.style.width = Math.min(listW, listMax(chart.width)) + "px";
  // a height the reader gave: the list is that tall (and not past the chart's bottom, from wherever its top is); otherwise the stylesheet stretches it from top to bottom
  if (listH === null || isPhone()) { fly.style.removeProperty("height"); fly.style.removeProperty("bottom"); }
  else Object.assign(fly.style, { bottom: "auto", height: Math.min(listH, Math.max(LIST_MIN_H, chart.height - (listAt ? listAt.y : LIST_MARGIN) - LIST_MARGIN)) + "px" });
  if (!listAt || isPhone()) { fly.style.removeProperty("left"); fly.style.removeProperty("top"); return; }
  if (fly.hidden) return;
  const cr = chart;
  const { x, y } = PL.keepInside(listAt, { w: fly.offsetWidth, h: fly.offsetHeight }, { w: cr.width, h: cr.height });
  Object.assign(fly.style, { left: x + "px", top: y + "px" });
}

function init() {
  initCard();
  initList();
  appState.subscribe((changed) => { if (changed.some((k) => k === "sel" || k === "flyout" || k === "flow" || k === "step" || k === "dtab")) schedule(); });
  $("#canvas").addEventListener("scroll", schedule);
  A.views.graph.zoomListeners.push(schedule);
  window.addEventListener("resize", schedule);
  new MutationObserver(schedule).observe($("#detail"), { childList: true });       // its content, and so its height, changed
  schedule();
}

A.views.placement = { init, update: schedule };
})();
