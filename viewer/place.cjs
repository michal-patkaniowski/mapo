/**
 * Where a card goes over the chart, as pure functions (no DOM), so they can be unit tested.
 *
 * The card of a component is put beside its box: on the right of it, else on the left, else below, else above - the first side where the
 * whole card fits inside the chart, clear of what else floats over it (the list). When no side has room, or the card is about something
 * that is not a box (a question, a flow, a commit), it is docked to the left or right edge, on the side with fewer of the boxes it lights up.
 * All rectangles are in the chart's own coordinates (its top left is 0, 0).
 *
 * Works in the browser (window.MapoPlace) and in node (require).
 */
"use strict";

const MARGIN = 10;     // the card keeps this far from the edge of the chart
const GAP = 14;        // and this far from the box it is about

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

module.exports = { MARGIN, GAP, placeBeside, dockSide, overlaps };
