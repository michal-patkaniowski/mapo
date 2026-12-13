/**
 * Where a card goes over the chart, as pure functions (no DOM), so they can be unit tested.
 *
 * The card of a component is put beside its box, with a space between them (the connections run through it): on the right of it, else on
 * the left, else below, else above - the first side where the whole card fits inside the chart, clear of what else floats over it (the list).
 * When no side has room with the whole space, the space is halved, and then reduced to the least, before the card gives up and docks. When no side has room, or the card is about something
 * that is not a box (a question, a flow, a commit), it is docked to the left or right edge, on the side with fewer of the boxes it lights up.
 * All rectangles are in the chart's own coordinates (its top left is 0, 0).
 *
 * Works in the browser (window.MapoPlace) and in node (require).
 */
"use strict";

const MARGIN = 10;     // the card keeps this far from the edge of the chart
const GAP = 64;        // and this far from the box it is about, so the connections that leave the box can be seen
const MIN_GAP = 14;    // the least it keeps from the box, when nothing fits with more

/** @typedef {{ x: number, y: number, w: number, h: number }} Rect */
/** @typedef {{ w: number, h: number }} Size */
/** @typedef {"right" | "left" | "below" | "above"} Side */

/** @param {number} v @param {number} lo @param {number} hi @returns {number} */
const clamp = (v, lo, hi) => Math.max(lo, Math.min(Math.max(lo, hi), v));
/** @param {Rect} a @param {Rect} b @returns {boolean} */
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * Beside the anchor: { side, x, y } for the first side where the card fits, or null.
 * @param {{ anchor: Rect, card: Size, chart: Size, avoid?: Rect[], margin?: number, gap?: number }} o
 * @returns {{ side: Side, x: number, y: number } | null}
 */
function placeBeside({ anchor, card, chart, avoid = [], margin = MARGIN, gap = GAP }) {
  const gaps = [gap, Math.round((gap + MIN_GAP) / 2), MIN_GAP].filter((g, i, all) => g >= MIN_GAP && all.indexOf(g) === i);
  for (const g of gaps) { const p = placeWithGap({ anchor, card, chart, avoid, margin, gap: g }); if (p) return p; }
  return null;
}

/** @param {{ anchor: Rect, card: Size, chart: Size, avoid: Rect[], margin: number, gap: number }} o @returns {{ side: Side, x: number, y: number } | null} */
function placeWithGap({ anchor, card, chart, avoid, margin, gap }) {
  const midX = anchor.x + anchor.w / 2, midY = anchor.y + anchor.h / 2;
  const alongY = clamp(midY - card.h / 2, margin, chart.h - card.h - margin);
  const alongX = clamp(midX - card.w / 2, margin, chart.w - card.w - margin);
  /** @type {[Side, number, number][]} */
  const tries = [
    ["right", anchor.x + anchor.w + gap, alongY],
    ["left", anchor.x - gap - card.w, alongY],
    ["below", alongX, anchor.y + anchor.h + gap],
    ["above", alongX, anchor.y - gap - card.h],
  ];
  for (const [side, x, y] of tries) {
    const r = { x, y, w: card.w, h: card.h };
    const inside = x >= margin && y >= margin && x + card.w <= chart.w - margin && y + card.h <= chart.h - margin;
    if (inside && !avoid.some((a) => overlaps(r, a)) && !overlaps(r, anchor)) return { side, x, y };
  }
  return null;
}

/**
 * The edge a docked card takes: the side with fewer of the lit boxes (the right one when they are equal, or when the left is taken by the list).
 * @param {{ lit: Rect[], chart: Size, leftTaken?: boolean }} o
 * @returns {"left" | "right"}
 */
function dockSide({ lit, chart, leftTaken = false }) {
  if (leftTaken) return "right";
  let left = 0, right = 0;
  for (const r of lit) (r.x + r.w / 2 < chart.w / 2 ? left++ : right++);
  return left < right ? "left" : "right";
}

const MIN_W = 300;     // a card the reader makes smaller than this cannot show its header
const MIN_H = 160;
const GRIP = 56;       // when a card is kept inside the chart this much of its top stays in view, so it can always be taken by its header again

/**
 * Where a card taken by the reader may stand: its top left kept inside the chart, with at least the top of the card in view.
 * @param {{ x: number, y: number }} at
 * @param {Size} card
 * @param {Size} chart
 * @param {number} [margin]
 * @returns {{ x: number, y: number }}
 */
function keepInside(at, card, chart, margin = MARGIN) {
  return { x: clamp(at.x, margin, chart.w - card.w - margin), y: clamp(at.y, margin, chart.h - Math.min(card.h, GRIP) - margin) };
}

/**
 * The card's rectangle while the reader pulls one of its edges: the right edge, the left edge (the right one stays) or the bottom edge, any of them together.
 * The card is never smaller than MIN_W by MIN_H and never goes outside the chart.
 * @param {{ box: Rect, dx: number, dy: number, left?: boolean, right?: boolean, bottom?: boolean, chart: Size, margin?: number }} o
 * @returns {Rect}
 */
function resizeBox({ box, dx, dy, left = false, right = false, bottom = false, chart, margin = MARGIN }) {
  let { x, y, w, h } = box;
  if (right) w = clamp(box.w + dx, MIN_W, chart.w - margin - box.x);
  if (left) { x = clamp(box.x + dx, margin, box.x + box.w - MIN_W); w = box.x + box.w - x; }
  if (bottom) h = clamp(box.h + dy, MIN_H, chart.h - margin - y);
  return { x, y, w, h };
}

/**
 * A size the reader chose, made to fit this chart: at least MIN_W by MIN_H, at most what the chart has less its margins.
 * @param {{ w?: number | null, h?: number | null } | null} size  null where none was chosen
 * @param {Size} chart
 * @param {number} [margin]
 * @returns {{ w: number | null, h: number | null }}
 */
function fitSize(size, chart, margin = MARGIN) {
  const ok = (/** @type {unknown} */ v) => typeof v === "number" && Number.isFinite(v);
  return {
    w: size && ok(size.w) ? clamp(/** @type {number} */ (size.w), MIN_W, chart.w - 2 * margin) : null,
    h: size && ok(size.h) ? clamp(/** @type {number} */ (size.h), MIN_H, chart.h - 2 * margin) : null,
  };
}

module.exports = { MARGIN, GAP, MIN_GAP, MIN_W, MIN_H, placeBeside, dockSide, overlaps, keepInside, resizeBox, fitSize };
