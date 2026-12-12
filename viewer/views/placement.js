/**
 * Where the details card is over the chart (the rules are viewer/place.cjs): beside the box of the selected component, following it while the
 * chart is moved, zoomed or resized; for everything else docked to the left or right edge, on the side with fewer of the boxes it lights up.
 * The card is sized and put with inline styles; on a narrow window the stylesheet makes it a sheet across the page and nothing is set here.
 * Reads the page's context (viewer/app.js) and the graph's elements; draws nothing of its own.
 */
(() => {
"use strict";
const A = window.MapoApp;
const { $, S, stepComp, appState } = A;
const PL = window.MapoPlace;
const CARD_W = 460;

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

function init() {
  appState.subscribe((changed) => { if (changed.some((k) => k === "sel" || k === "flyout" || k === "flow" || k === "step" || k === "dtab")) schedule(); });
  $("#canvas").addEventListener("scroll", schedule);
  A.views.graph.zoomListeners.push(schedule);
  window.addEventListener("resize", schedule);
  new MutationObserver(schedule).observe($("#detail"), { childList: true });       // its content, and so its height, changed
  schedule();
}

A.views.placement = { init, update: schedule };
})();
