/**
 * Width rules for the two resizable panels of the viewer, as pure functions (no DOM), so they can be unit tested.
 * The browser code measures the window and the tab bar, asks these functions what is allowed, and applies the answer.
 *
 * Layout (wide):    [ side | handle | graph | handle | detail ]
 * Layout (overlay): [ side | handle | graph ]   and the detail panel floats over the right edge
 *
 * Works in the browser (window.MapoLayout) and in node (require).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MapoLayout = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const HANDLE = 7;            // width of one splitter
  const MIN_STAGE = 260;       // the graph area is never narrower than this
  const MIN_SIDE = 220;
  const MIN_DETAIL = 300;
  const DEFAULT_DETAIL = 380;
  const FIT_CAP = 420;         // the fitted sidebar never exceeds this ...
  const FIT_SHARE = 0.35;      // ... nor this share of the window
  const OVERLAY_SHARE = 0.96;  // a floating detail panel may cover almost the whole window

  const clamp = (w, lo, hi) => Math.round(Math.max(lo, Math.min(Math.max(lo, hi), w)));

  /** Largest width each panel may take, given the other one. */
  function limits({ viewport, side, detail, overlay }) {
    if (overlay) {
      return { sideMax: viewport - HANDLE - MIN_STAGE, detailMax: Math.floor(viewport * OVERLAY_SHARE) };
    }
    return {
      sideMax: viewport - detail - 2 * HANDLE - MIN_STAGE,
      detailMax: viewport - side - 2 * HANDLE - MIN_STAGE,
    };
  }

  const clampSide = (w, ctx) => clamp(w, MIN_SIDE, limits(ctx).sideMax);
  const clampDetail = (w, ctx) => clamp(w, MIN_DETAIL, limits(ctx).detailMax);

  /**
   * Bring both widths inside the window. Used at start-up and when the window is resized (a drag only moves
   * one panel and uses clampSide / clampDetail). Both panels give up room in proportion to how much room
   * above its minimum each one has, so neither is crushed first.
   */
  function fitToViewport({ viewport, side, detail, overlay }) {
    side = Math.max(MIN_SIDE, Math.round(side));
    detail = Math.max(MIN_DETAIL, Math.round(detail));
    if (overlay) {
      return { side: clamp(side, MIN_SIDE, viewport - HANDLE - MIN_STAGE), detail: clamp(detail, MIN_DETAIL, viewport * OVERLAY_SHARE) };
    }
    const budget = viewport - 2 * HANDLE - MIN_STAGE; // what side + detail may use together
    const excess = side + detail - budget;
    if (excess <= 0) return { side, detail };
    const roomS = side - MIN_SIDE, roomD = detail - MIN_DETAIL;
    const room = roomS + roomD;
    if (room <= 0) return { side, detail };
    const f = Math.min(1, excess / room);
    side -= Math.round(roomS * f);
    detail -= Math.round(roomD * f);
    // rounding can leave a pixel or two over budget: take it from whichever panel still has room
    let rest = side + detail - budget;
    if (rest > 0) { const t = Math.min(rest, side - MIN_SIDE); side -= t; rest -= t; }
    if (rest > 0) { const t = Math.min(rest, detail - MIN_DETAIL); detail -= t; }
    return { side, detail };
  }

  /**
   * The sidebar width at which the tabs fit in one row: the measured width of the tab bar plus the panel's
   * border and a pixel of slack (browsers round measured widths), capped so it cannot take over the window.
   */
  function fitSide({ tabsWidth, viewport, detail, overlay, border = 1, slack = 1 }) {
    const cap = Math.min(FIT_CAP, Math.floor(viewport * FIT_SHARE));
    const room = limits({ viewport, side: MIN_SIDE, detail, overlay }).sideMax;
    return clamp(Math.ceil(tabsWidth) + border + slack, MIN_SIDE, Math.min(cap, room));
  }

  /** Widths at page load: what was saved, else the fitted sidebar and the default detail width, then fitted to the window. */
  function initialWidths({ viewport, overlay, savedSide, savedDetail, tabsWidth }) {
    const detail = savedDetail > 0 ? savedDetail : DEFAULT_DETAIL;
    const side = savedSide > 0 ? savedSide : fitSide({ tabsWidth, viewport, detail, overlay });
    return fitToViewport({ viewport, side, detail, overlay });
  }

  return {
    HANDLE, MIN_STAGE, MIN_SIDE, MIN_DETAIL, DEFAULT_DETAIL,
    clamp, limits, clampSide, clampDetail, fitToViewport, fitSide, initialWidths,
  };
});
