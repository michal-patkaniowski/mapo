/**
 * Where the details card is over the chart (the rules are viewer/place.cjs): beside the box of the selected component, following it while the
 * chart is moved, zoomed or resized; for everything else docked to the left or right edge, on the side with fewer of the boxes it lights up.
 * The reader can take the card by its header and put it anywhere over the chart; it then stays where it was put (also for the next thing selected)
 * until the header is double-clicked, which gives it back to the rules. The card is sized and put with inline styles; on a narrow window the stylesheet makes it a sheet across the page and nothing is set here.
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

function update() {
  const card = $("#detail"), chart = $("#chart");
  const phone = window.matchMedia("(max-width: 720px)").matches;
  if (!S.sel || phone) { card.removeAttribute("style"); card.removeAttribute("data-place"); return; }
  const cr = chart.getBoundingClientRect();
  const size = { w: cr.width, h: cr.height };
  const margin = PL.MARGIN;
  const width = Math.min(CARD_W, size.w - 2 * margin), tallest = size.h - 2 * margin;
  // the card's own height: let it be as tall as its content (up to what the chart has) and read it
  Object.assign(card.style, { left: "0px", top: "0px", right: "auto", bottom: "auto", width: width + "px", height: "auto", maxHeight: tallest + "px" });
  const natural = { w: width, h: Math.min(card.offsetHeight, tallest) };
  const fly = $("#flyout");
  /** @type {import("../place.cjs").Rect[]} */
  const avoid = [];
  if (S.flyout && fly.offsetParent) { const f = fly.getBoundingClientRect(); avoid.push({ x: f.left - cr.left, y: f.top - cr.top, w: f.width, h: f.height }); }

  if (manual) {
    // where the reader put it, kept inside the chart (the window may have become smaller)
    const x = Math.max(margin, Math.min(manual.x, size.w - width - margin)), y = Math.max(margin, Math.min(manual.y, size.h - Math.min(natural.h, 120) - margin));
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
  Object.assign(card.style, { left: side === "left" ? margin + "px" : "auto", right: side === "right" ? margin + "px" : "auto", top: margin + "px", bottom: margin + "px", height: "auto", maxHeight: "none" });
  card.dataset.place = "dock-" + side;
}

let frame = 0;
/** Puts the card where it belongs, once, before the next paint (a burst of scrolls or changes asks for one). */
function schedule() { if (!frame) frame = requestAnimationFrame(() => { frame = 0; update(); }); }

/** Dragging the card by its header; a double click on it gives the placing back to the rules. */
function initDrag() {
  const card = $("#detail");
  try { const v = JSON.parse(A.store.get(MANUAL_KEY) || "null"); if (v && Number.isFinite(v.x) && Number.isFinite(v.y)) manual = { x: v.x, y: v.y }; } catch (_) { /* damaged: the rules place it */ }
  /** Whether the pointer is on the header and not on something clickable in it (what is under the pointer, not the event's target: a card that has captured the pointer is the target of all its events). @param {MouseEvent} ev @returns {boolean} */
  const onHandle = (ev) => { const t = document.elementFromPoint(ev.clientX, ev.clientY); return !!t && card.contains(t) && !!t.closest(HANDLE) && !t.closest(CLICKABLE); };
  /** @type {{ dx: number, dy: number, id: number } | null} */
  let grab = null;
  card.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0 || window.matchMedia("(max-width: 720px)").matches || !onHandle(ev)) return;
    const c = card.getBoundingClientRect();
    grab = { dx: ev.clientX - c.left, dy: ev.clientY - c.top, id: ev.pointerId };
    card.setPointerCapture(ev.pointerId);
    card.classList.add("dragging");
    ev.preventDefault();
  });
  card.addEventListener("pointermove", (ev) => {
    if (!grab || ev.pointerId !== grab.id) return;
    const cr = $("#chart").getBoundingClientRect();
    manual = { x: Math.round(ev.clientX - cr.left - grab.dx), y: Math.round(ev.clientY - cr.top - grab.dy) };
    update();
  });
  /** @param {PointerEvent} ev */
  const drop = (ev) => {
    if (!grab || ev.pointerId !== grab.id) return;
    grab = null;
    card.classList.remove("dragging");
    if (manual) A.store.set(MANUAL_KEY, JSON.stringify(manual));
  };
  card.addEventListener("pointerup", drop);
  card.addEventListener("pointercancel", drop);
  card.addEventListener("dblclick", (ev) => {
    if (!manual || !onHandle(ev)) return;
    manual = null;
    A.store.set(MANUAL_KEY, "null");
    update();
  });
}

function init() {
  initDrag();
  appState.subscribe((changed) => { if (changed.some((k) => k === "sel" || k === "flyout" || k === "flow" || k === "step" || k === "dtab")) schedule(); });
  $("#canvas").addEventListener("scroll", schedule);
  A.views.graph.zoomListeners.push(schedule);
  window.addEventListener("resize", schedule);
  new MutationObserver(schedule).observe($("#detail"), { childList: true });       // its content, and so its height, changed
  schedule();
}

A.views.placement = { init, update: schedule };
})();
