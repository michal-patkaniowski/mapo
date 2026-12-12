/**
 * The arrangement of the page: the two panels (Browse and Details), where each docks, their sizes and splitters, the saved choices,
 * the wrap-long-lines switch, and the Layout section of Settings.
 * Reads the page's context (viewer/app.js) and draws; Settings and the graph it asks for by name.
 */
(() => {
"use strict";
const A = window.MapoApp;
const { $, h, store, S, setState } = A;
const { sections } = A.views.settings;                                     // the settings view is loaded before this one
/** @type {Views["settings"]["addSection"]} */
const addSection = (...a) => A.views.settings.addSection(...a); // the settings view is loaded before this one; looked up when called

/** @param {boolean} on */
function setWrap(on) {
  setState({ wrap: on });
  store.set("mapo-wrap", on ? "1" : "0");
  $("#detail").classList.toggle("wrap", on);
  wrapNote();
  for (const sec of sections) if (sec.id === "reading" && S.settings) sec.refresh();
}
/** When lines overflow and wrapping is off, say so once, above the first box that scrolls sideways. */
function wrapNote() {
  const el = $("#detail");
  el.querySelectorAll(".wrap-note").forEach((n) => n.remove());
  if (S.wrap) return;
  const over = [...el.querySelectorAll(".code, .diff, .md-code")].find((b) => b.scrollWidth > b.clientWidth + 1);
  if (over) over.before(h("div", { class: "note wrap-note" }, "Long lines scroll sideways. ", h("button", { class: "link", onclick: () => setWrap(true) }, "Wrap them (W)")));
}

/** @typedef {{ axis(): "x" | "y", begin(): DOMRect, fromPointer(x: number, y: number, origin: DOMRect): number, get(): number, set(size: number, persist: boolean): void, grow(): string, shrink(): string, min(): number, max(): number, onDouble(): void }} Splitter */

/**
 * One draggable edge (a panel's handle). The caller says how a pointer position becomes a size and what the keys do;
 * the sizes themselves are decided by MapoLayout (viewer/layout.cjs).
 *   o: { axis() -> "x" | "y", begin() -> origin, fromPointer(x, y, origin) -> size, get() -> size, set(size, persist),
 *        grow() / shrink() -> the arrow key, min(), max(), onDouble() }
 * @param {HTMLElement} el
 * @param {Splitter} o
 */
function makeSplitter(el, o) {
  el.addEventListener("pointerdown", (e) => {
    el.setPointerCapture(e.pointerId);
    const flat = o.axis() === "y";
    document.body.classList.add("dragging");
    if (flat) document.body.classList.add("dragging-y");
    el.classList.add("dragging-this");
    const origin = o.begin();
    const move = (/** @type {PointerEvent} */ ev) => o.set(o.fromPointer(ev.clientX, ev.clientY, origin), false);
    const up = () => {
      document.body.classList.remove("dragging", "dragging-y");
      el.classList.remove("dragging-this");
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      o.set(o.get(), true);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    e.preventDefault();
  });
  el.addEventListener("dblclick", () => o.onDouble());
  el.addEventListener("keydown", (e) => {
    const step = e.shiftKey ? 96 : 24;
    if (e.key === o.grow()) o.set(o.get() + step, true);
    else if (e.key === o.shrink()) o.set(o.get() - step, true);
    else if (e.key === "Home") o.set(o.min(), true);
    else if (e.key === "End") o.set(o.max(), true);
    else return;
    e.preventDefault();
  });
}

/** What Settings needs from the layout: { layout(), setLayout(l), reset(), narrow() }. Set by initLayout. */
/** @type {Workspace | null} */
let workspace = null;

/**
 * Where the two panels are and how big: start-up, the layout choice, dragging, keyboard, double-click, window resize.
 * Needs the tabs to be rendered. The panels' places are a CSS grid written into custom properties (--grid-*) from the chosen
 * layout; the narrow layouts in the stylesheet set their own and ignore them.
 */
function initLayout() {
  const LAY = window.MapoLayout;
  const root = document.documentElement, app = $("#app");
  const overlay = () => getComputedStyle($("#detail")).position === "fixed";
  const phone = () => window.matchMedia("(max-width: 720px)").matches;
  /** @type {import("../layout.cjs").PanelKey[]} */
  const KEYS_ = ["side", "detail"];
  const panel = { side: $("#side"), detail: $("#detail") }, handle = { side: $("#split-side"), detail: $("#split-detail") };
  /** @type {Record<string, string>} */
  const NAMES = { side: "Browse", detail: "Details" };
  /** @param {string} k */
  const saved = (k) => parseInt(store.get(k) ?? "", 10);

  let layout = LAY.parseLayout(store.get("mapo-layout"));
  /** @type {import("../layout.cjs").Sizes} */
  const sizes = { side: { w: 0, h: 0 }, detail: { w: 0, h: 0 } };
  /** @returns {import("../layout.cjs").Context} */
  const ctx = () => ({ viewport: { w: window.innerWidth, h: window.innerHeight }, top: $("#top").offsetHeight, layout, overlay: overlay(), sizes });
  /** @param {import("../layout.cjs").Sizes} next */
  const take = (next) => { for (const k of KEYS_) { sizes[k].w = next[k].w; sizes[k].h = next[k].h; } };
  /** @param {import("../layout.cjs").PanelKey} k */
  const edgeOf = (k) => LAY.effective(ctx())[k];

  /** Natural width of the tab bar in one row. */
  const tabsWidth = () => {
    const bar = $("#tabs");
    bar.classList.add("measure");
    const width = bar.getBoundingClientRect().width; // fractional, unlike scrollWidth
    bar.classList.remove("measure");
    return width;
  };
  const paint = () => {
    const c = ctx(), g = LAY.grid(layout);
    app.style.setProperty("--grid-cols", g.columns);
    app.style.setProperty("--grid-rows", g.rows);
    app.style.setProperty("--grid-areas", g.areas);
    root.style.setProperty("--side-w", sizes.side.w + "px"); root.style.setProperty("--side-h", sizes.side.h + "px");
    root.style.setProperty("--detail-w", sizes.detail.w + "px"); root.style.setProperty("--detail-h", sizes.detail.h + "px");
    for (const k of KEYS_) {
      const d = LAY.dimOf(c, k), axis = d === "w" ? "x" : "y";
      panel[k].dataset.edge = layout[k];
      const hd = handle[k];
      hd.dataset.axis = axis;
      hd.setAttribute("aria-orientation", axis === "x" ? "vertical" : "horizontal");
      hd.setAttribute("aria-label", `Resize the ${NAMES[k]} panel`);
      hd.setAttribute("aria-valuenow", String(sizes[k][d]));
      hd.setAttribute("aria-valuemin", String(LAY.minSize(k, c)));
      hd.setAttribute("aria-valuemax", String(Math.round(LAY.maxSize(k, c))));
      hd.title = `Drag to resize · double-click to ${k === "side" && axis === "x" ? "fit the tabs" : "reset"} · arrow keys when focused`;
    }
  };
  /** @param {import("../layout.cjs").PanelKey} k @param {number} v @param {boolean} persist */
  const setSize = (k, v, persist) => {
    const c = ctx(), d = LAY.dimOf(c, k);
    sizes[k][d] = LAY.clampSize(k, v, c);
    paint();
    if (persist) store.set(`mapo-${k}-${d}`, String(sizes[k][d]));
  };
  /** @param {{ side?: Partial<import("../layout.cjs").Size>, detail?: Partial<import("../layout.cjs").Size> }} savedSizes */
  const startSizes = (savedSizes) => LAY.initialSizes({ ...ctx(), viewport: ctx().viewport, saved: savedSizes, tabsWidth: tabsWidth() });

  take(startSizes({ side: { w: saved("mapo-side-w"), h: saved("mapo-side-h") }, detail: { w: saved("mapo-detail-w"), h: saved("mapo-detail-h") } }));
  paint();

  for (const k of KEYS_) {
    makeSplitter(handle[k], {
      axis: () => (LAY.dimOf(ctx(), k) === "w" ? "x" : "y"),
      begin: () => panel[k].getBoundingClientRect(),
      fromPointer: (x, y, rect) => LAY.sizeFromPointer(edgeOf(k), rect, x, y),
      get: () => sizes[k][LAY.dimOf(ctx(), k)],
      set: (v, persist) => setSize(k, v, persist),
      grow: () => LAY.growKey(edgeOf(k)), shrink: () => LAY.shrinkKey(edgeOf(k)),
      min: () => LAY.minSize(k, ctx()), max: () => LAY.maxSize(k, ctx()),
      onDouble: () => { const c = ctx(), axis = LAY.dimOf(c, k) === "w" ? "x" : "y"; setSize(k, LAY.defaultSize(k, axis, tabsWidth(), c), true); },
    });
  }
  const refit = () => { take(LAY.fitSizes(ctx())); paint(); };
  window.addEventListener("resize", () => { if (!phone()) refit(); });

  workspace = {
    layout: () => ({ ...layout }),
    narrow: () => overlay() || phone(),
    /** @param {Layout} next */
    setLayout(next) {
      layout = LAY.normalizeLayout(next);
      store.set("mapo-layout", LAY.layoutKey(layout));
      refit();
      window.dispatchEvent(new Event("resize")); // the graph styles measure their canvas on resize
    },
    reset() {
      for (const key of ["mapo-layout", "mapo-side-w", "mapo-side-h", "mapo-detail-w", "mapo-detail-h"]) store.del(key);
      layout = { ...LAY.DEFAULT_LAYOUT };
      take(startSizes({}));
      paint();
      window.dispatchEvent(new Event("resize"));
    },
  };
  addSection("layout", "Layout", layoutSection, 5);
}

/** The Layout section of Settings: the ready-made arrangements as small diagrams drawn from the page's own grid, and a selector for each panel's edge. */
function layoutSection() {
  if (!workspace) return null;
  const LAY = window.MapoLayout;
  const ws = workspace; // (the const keeps what was checked above for the functions below)
  const cur = ws.layout();
  /** @param {Layout} next */
  const apply = (next) => { ws.setLayout(next); for (const sec of sections) if (sec.id === "layout") sec.refresh(); };
  /** @param {Layout} l */
  const mini = (l) => {
    const g = LAY.grid(l, { header: false, tracks: { sideW: "9px", detailW: "9px", sideH: "7px", detailH: "8px", handle: "1px" } });
    return h("span", { class: "lay-mini", style: `grid-template-columns:${g.columns};grid-template-rows:${g.rows};grid-template-areas:${g.areas}` },
      h("i", { class: "m-side", style: "grid-area:side" }), h("i", { class: "m-h", style: "grid-area:splits" }), h("i", { class: "m-stage", style: "grid-area:stage" }),
      h("i", { class: "m-h", style: "grid-area:splitd" }), h("i", { class: "m-detail", style: "grid-area:detail" }));
  };
  const active = LAY.presetOf(cur);
  /** @param {string} label @param {"side" | "detail"} key */
  const edgeSelect = (label, key) => {
    const sel = h("select", { "aria-label": label }, ...LAY.EDGES.map((e) => h("option", { value: e, text: e[0].toUpperCase() + e.slice(1) })));
    sel.value = cur[key];
    sel.addEventListener("change", () => apply({ ...ws.layout(), [key]: /** @type {import("../layout.cjs").Dock} */ (sel.value) }));
    return h("label", { class: "row" }, label, sel);
  };
  return [
    h("div", { class: "lay-opts", role: "group", "aria-label": "Arrangements" }, LAY.PRESETS.map((p) =>
      h("button", { class: "lay-opt", type: "button", "aria-pressed": String(active === p.id), onclick: () => apply(p.layout) }, mini(p.layout), p.label))),
    edgeSelect("Browse", "side"), edgeSelect("Details", "detail"),
    ws.narrow() ? h("p", { class: "note", text: "The layout applies to windows wider than 1100 px. This window is narrower, so the standard narrow layout is shown." }) : null,
  ];
}

A.views.layout = { initLayout, setWrap, wrapNote, get workspace() { return workspace; } };
})();
