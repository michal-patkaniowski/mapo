/**
 * The graph: the drawing of the components, lanes and edges (flat, to be dressed by the graph styles), the toolbar over it (search,
 * status filters, zoom), and what paints the selection, the highlight and the filters onto the drawn elements. Keeps the drawing's own state
 * (positions, elements, size) and shows it through the object it registers; the page and the graph styles read it from there.
 * Reads the page's context (viewer/app.js) and draws; selecting goes through the page's actions.
 */
(() => {
"use strict";
const A = window.MapoApp;
const { M, BG, $, h, s, markIcon, fill, S, setState, store, comp, reqs, qs, rks, decs, flows, stepComp, compsOf, edgesFor, UNBUILT, isBuilt, testState, openQ, openR, dimLabel, kindGlyph, STATUS_LABEL, statusVar, dimCss } = A;
// the page moves through these; they are set by viewer.js after this file has run
/** @type {Actions["select"]} */
const select = (...a) => A.actions.select(...a);
const renderTabs = () => A.views.tabs.render();         // drawn by the other views, which are loaded before this one

const SC = window.MapoScene; // geometry of the graph (viewer/scene.cjs): pure, knows nothing about colours
const LO = window.MapoLaneOrder; // the order of the boxes in a lane (core/lane-order.cjs): callers above callees unless the map says layout.orderByFlow is false
const { W, H, LANE_PAD, edgePath } = SC;
/** @type {Map<string, import("../scene.cjs").Box>} */
let pos = new Map();
let SVG_W = 0, SVG_H = 0;
/** @type {Scene | null} */
let sceneNow = null;
/** @type {Views["graph"]["laneEls"]} */
const laneEls = [];          // { rect, title } per lane, in scene order
/** @type {(() => void)[]} */
const zoomListeners = [];    // the views that follow the drawing (the cards) ask to be told when its size changes
/** @type {Map<string, SVGGElement>} */
const nodeEls = new Map();
/** @type {Views["graph"]["edgeEls"]} */
const edgeEls = [];
/** @type {SVGGElement} */
let flowG; // made by the first render

// ───────────────────────── the direction: lanes as columns (horizontal) or as rows (vertical) ─────────────────────────
// The map's own (layout.direction) is the default; the reader's choice, remembered in the browser, wins over it.
const DIRECTION_KEY = "mapo-direction";
const isDirection = (/** @type {unknown} */ v) => v === "horizontal" || v === "vertical";
/** What the reader chose: "horizontal", "vertical", or "" for the map's own. */
const readChoice = () => { const v = store.get(DIRECTION_KEY); return isDirection(v) ? /** @type {string} */ (v) : ""; };
/** @returns {import("../scene.cjs").Direction} */
const directionNow = () => { const c = readChoice(); return isDirection(c) ? /** @type {import("../scene.cjs").Direction} */ (c) : (M.layout.direction || "vertical"); };
let direction = directionNow();

/** The text a box shows under the name. */
const subOf = (/** @type {ModelComponent} */ c) => `${c.kind || "component"} · ${STATUS_LABEL[c.derived.actual] || c.derived.actual}`;
/** How wide an open-question or open-risk mark is on the top right of a box: the icon, and the count when there is more than one. */
const flagWidth = (/** @type {number} */ n) => (n > 1 ? 15 + String(n).length * 7 : 12);
/** The room the open-question and open-risk marks take on the top right of a box (the same arithmetic the drawing below uses). */
function marksWidth(/** @type {ModelComponent} */ c) {
  let w = 0;
  for (const n of [openQ(c.id).length, openR(c.id).length]) if (n) w += flagWidth(n) + 6;
  return w;
}
/** @type {CanvasRenderingContext2D | null} */
let ruler = null;
/**
 * How wide text is as the chart draws it (a name is bold 13.5px, the line under it 11px, in the page's font), so a box can be made wide enough to show it whole.
 * @param {string} text @param {number} size @param {number} weight
 */
function textWidth(text, size, weight) {
  try {
    ruler = ruler || document.createElement("canvas").getContext("2d");
    if (ruler) { ruler.font = `${weight} ${size}px ${getComputedStyle(document.body).fontFamily}`; return ruler.measureText(text).width; }
  } catch (_) { /* no canvas: estimate */ }
  return text.length * size * 0.6;
}
const NAME = { size: 13.5, weight: 600 }, SUB = { size: 11, weight: 400 };

function renderGraph() {
  hoverId = null;       // the boxes are drawn again: the old ones are gone, and with them the pointer's place
  const scene = SC.buildScene(LO.orderComponents(M.components, M.edges, M.vocabulary.edgeTypes, M.layout.orderByFlow), M.groups, (id) => {
    const c = /** @type {ModelComponent} */ (comp.get(id));
    return SC.boxWidth(textWidth(c.name, NAME.size, NAME.weight), textWidth(subOf(c), SUB.size, SUB.weight), marksWidth(c));
  }, direction);
  const lanes = scene.lanes;
  pos = scene.nodes;
  sceneNow = scene;
  SVG_W = scene.width;
  SVG_H = scene.height;
  const svg = $("#graph");
  svg.replaceChildren();
  nodeEls.clear();       // the chart can be drawn again (the direction changed): the old elements are gone
  edgeEls.length = 0;
  svg.setAttribute("viewBox", `0 0 ${SVG_W} ${SVG_H}`);

  const defs = s("defs");
  const usedDims = new Set(M.edges.map((e) => e.dimension));
  for (const d of usedDims) {
    defs.append(s("marker", { id: `ar-${d}`, markerWidth: 8, markerHeight: 8, refX: 7, refY: 4, orient: "auto", markerUnits: "userSpaceOnUse" },
      s("path", { d: "M0,0 L8,4 L0,8 z", fill: dimCss(d) })));
  }
  svg.append(defs);

  laneEls.length = 0;
  const laneInfo = new Map(M.structure.lanes.map((x) => [x.id, x]));
  for (const l of lanes) {
    // a column is as high as the chart, a row as wide as the chart (the scene gave every row the widest width)
    const top = direction === "vertical" ? l.y : 4;
    const rect = s("rect", { class: "lane-bg", x: l.x, y: top, width: l.w, height: direction === "vertical" ? l.h : SVG_H - 12, rx: 10 });
    const title = s("text", { class: "lane-title", x: l.x + LANE_PAD, y: top + 24 }, l.label);
    svg.append(rect, title);
    // how many tiles the lane holds; past the limit a person stops reading the lane and starts counting it, so it says so, with the icon of merging
    const sl = laneInfo.get(l.id);
    if (sl) {
      const n = s("g", { class: "lane-n" + (sl.crowded ? " crowded" : "") });
      const word = sl.crowded ? `crowded · ${sl.tiles}` : `${sl.tiles}`;
      n.append(s("text", { x: l.x + l.w - LANE_PAD, y: top + 24, "text-anchor": "end" }, word));
      if (sl.crowded) n.append(markIcon("merge", 13, { x: l.x + l.w - LANE_PAD - 22 - word.length * 6, y: top + 13 }));
      n.append(s("title", {}, sl.crowded ? `${sl.tiles} tiles: more than ${M.structure.laneMax}. Merge tiles, or split the lane.` : `${sl.tiles} tile${sl.tiles === 1 ? "" : "s"}`));
      svg.append(n);
    }
    laneEls.push({ rect, title });
  }

  const gEdges = s("g");
  for (const e of M.edges) {
    if (!comp.has(e.from) || !comp.has(e.to)) continue;
    const a = /** @type {import("../scene.cjs").Box} */ (pos.get(e.from)), b = /** @type {import("../scene.cjs").Box} */ (pos.get(e.to));
    const planned = !isBuilt(/** @type {ModelComponent} */ (comp.get(e.from))) || !isBuilt(/** @type {ModelComponent} */ (comp.get(e.to)));
    const p = s("path", {
      class: "edge" + (planned ? " planned" : ""), d: edgePath(a, b, direction), stroke: dimCss(e.dimension), "marker-end": `url(#ar-${e.dimension})`,
    }, s("title", {}, `${e.from} —${e.type}→ ${e.to}${e.note ? `\n${e.note}` : ""}${e.known ? "" : "\n(edge type not in vocabulary)"}`));
    gEdges.append(p);
    edgeEls.push({ el: p, e });
  }
  svg.append(gEdges);
  defs.append(s("marker", { id: "ar-flow", markerWidth: 9, markerHeight: 9, refX: 8, refY: 4.5, orient: "auto", markerUnits: "userSpaceOnUse" },
    s("path", { d: "M0,0 L9,4.5 L0,9 z", style: "fill: var(--accent)" })));
  flowG = s("g");
  svg.append(flowG);

  const gNodes = s("g");
  for (const c of M.components) {
    const p = /** @type {import("../scene.cjs").Box} */ (pos.get(c.id));
    const W = p.w || SC.W;       // this box's width: wide enough for its name
    const actual = c.derived.actual;
    const dmk = BG.driftMark(c.drift);
    const g = s("g", { class: "node" + (UNBUILT.has(actual) ? " unbuilt" : ""), transform: `translate(${p.x},${p.y})`, tabindex: 0, role: "button", "aria-label": `${c.name}, ${STATUS_LABEL[actual] || actual}${dmk ? `, ${dmk.label}` : ""}` });
    g.append(s("rect", { class: "box", width: W, height: H, rx: 8 }));
    g.append(s("rect", { class: "stripe", x: 0, y: 0, width: 5, height: H, rx: 2, fill: statusVar(actual) }));
    g.append(s("text", { class: "glyph", x: 15, y: 23 }, kindGlyph.get(c.kind) || "•"));
    // the whole name is always shown: the box is made as wide as it needs; only past SC.MAX_W is it squeezed (never cut)
    const marks = marksWidth(c), room = W - SC.NAME_X - 10;
    const fitted = (/** @type {string} */ text, /** @type {{size:number, weight:number}} */ f, /** @type {number} */ avail) => (textWidth(text, f.size, f.weight) > avail ? { textLength: Math.floor(avail), lengthAdjust: "spacingAndGlyphs" } : {});
    g.append(s("text", { class: "name", x: SC.NAME_X, y: 23, ...fitted(c.name, NAME, room - (marks ? marks + 10 : 0)) }, c.name));
    g.append(s("text", { class: "sub", x: SC.NAME_X, y: 41, ...fitted(subOf(c), SUB, room) }, subOf(c)));
    g.append(s("title", {}, `${c.name}\n${c.path || "(no code yet)"}`));

    // top right: what is open on it, as icons that differ without colour (a circle with ? for questions, a triangle for risks), with the count when there is more than one
    let bx = W - 8;
    /** @param {string} kind @param {number} n @param {string} label */
    const flag = (kind, n, label) => {
      if (!n) return;
      bx -= flagWidth(n);
      const m = s("g", { class: `flag ${kind}` });
      m.append(markIcon(kind, 12, { x: bx, y: 6 }));
      if (n > 1) m.append(s("text", { class: "mk-n", x: bx + 15, y: 16 }, String(n)));
      m.append(s("title", {}, `${n} open ${label}${n === 1 ? "" : "s"}`));
      g.append(m);
      bx -= 6;
    };
    flag("question", openQ(c.id).length, "question");
    flag("risk", openR(c.id).length, "risk");

    // bottom row: how much of it the feature wrote, whether a requirement it serves has a test, and where it differs from the design
    if (isBuilt(c)) {
      const size = BG.sizeOf(BG.changeLines(c.derived));
      if (size.level) {
        const sg = s("g", { class: "sz" });
        for (let i = 0; i < 3; i++) sg.append(s("circle", { class: i < size.level ? "on" : "", cx: 34 + i * 9, cy: 56, r: 2.8 }));
        sg.append(s("title", {}, `The feature wrote about ${size.lines} line${size.lines === 1 ? "" : "s"} here (${size.word} change)`));
        g.append(sg);
      }
      const t = testState.get(c.id);
      if (t) {
        const tg = s("g", { class: `tm ${t.state}` });
        tg.append(markIcon(t.state === "covered" ? "tested" : "untested", 12, { x: 60, y: 50 }));
        tg.append(s("title", {}, t.state === "covered" ? `Linked test for ${t.covered.join(", ")}` : `No linked test for ${t.uncovered.join(", ")}`));
        g.append(tg);
      }
    }
    // what is said about its shape: should it be one tile with others, split, or in another lane (the first advice; the card lists them all)
    const adv = (c.structure || []).find((a) => a.action !== "keep");
    if (adv) {
      const ag = s("g", { class: "adv" });
      ag.append(markIcon(adv.action, 14, { x: 78, y: 48 }));
      ag.append(s("title", {}, `${(BG.markOf(adv.action) || { label: adv.action }).label}${adv.with.length ? `: ${adv.with.map((w) => (comp.get(w) || { name: w }).name).join(", ")}` : ""}\n${adv.why}${adv.source === "derived" ? "\n(found by mapo from the edges)" : ""}`));
      g.append(ag);
    }
    const dm = BG.driftMark(c.drift);
    if (dm) {
      const dg = s("g", { class: "dm" });
      dg.append(markIcon(c.drift || "", 15, { x: W - 24, y: 46 }));
      dg.append(s("title", {}, `${dm.label}: planned ${c.planned || "?"}, git shows ${STATUS_LABEL[actual] || actual}`));
      g.append(dg);
    }

    // the pointer on a box lights it with its connections, as a click would, and takes the light away when it leaves
    g.addEventListener("pointerenter", (ev) => { if (ev.buttons) return; hoverId = c.id; paintLight(); });
    g.addEventListener("pointerleave", () => { if (hoverId === c.id) { hoverId = null; paintLight(); } });
    g.addEventListener("focus", () => { if (g.matches(":focus-visible")) { hoverId = c.id; paintLight(); } });
    g.addEventListener("blur", () => { if (hoverId === c.id) { hoverId = null; paintLight(); } });
    g.addEventListener("click", () => select("component", c.id));
    g.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); select("component", c.id); } });
    gNodes.append(g);
    nodeEls.set(c.id, g);
  }
  svg.append(gNodes);
  setZoom(1);
}

// ───────────────────────── the view: zoom and pan, remembered ─────────────────────────
// The chart is moved by the wheel (or a swipe) and by dragging it, and zoomed with Ctrl + wheel or a pinch (no scrollbars); the reader may make the plain
// wheel zoom instead (the toggle in the toolbar, a row in Settings). Where the reader left it is kept for the next visit to this map.
const WHEEL_KEY = "mapo-wheel";
/** True when the plain wheel zooms (the reader chose it, in this browser); otherwise it scrolls the chart, and Ctrl + wheel zooms. */
const wheelZooms = () => store.get(WHEEL_KEY) === "zoom";
/** @param {boolean} on */
function setWheelZooms(on) {
  if (on) store.set(WHEEL_KEY, "zoom"); else store.del(WHEEL_KEY);
  showWheelMode();
}
function showWheelMode() {
  const b = document.getElementById("wheelMode"), zooms = wheelZooms();
  if (!b) return;
  b.setAttribute("aria-pressed", String(zooms));
  b.title = zooms ? "The mouse wheel zooms the chart. Click to make it scroll (Ctrl + wheel then zooms)." : "The mouse wheel scrolls the chart; Ctrl + wheel zooms. Click to make the wheel zoom.";
}
const viewKeyOf = () => `mapo-view:${M.feature.id || M.feature.title}${direction === "vertical" ? ":vertical" : ""}`;     // a view of the columns means nothing in the rows
let viewFit = true;          // the view is "fit to screen" (and is fitted again on the next visit) until the reader zooms or pans
/** @type {ReturnType<typeof setTimeout> | undefined} */
let saveTimer;
function saveViewSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const c = $("#canvas");
    store.set(viewKeyOf(), JSON.stringify(viewFit ? { fit: true } : { z: S.zoom, x: Math.round(c.scrollLeft), y: Math.round(c.scrollTop) }));
  }, 250);
}
/** Puts the chart where the reader left it; false when there is nothing (or nothing usable) saved, and the caller fits it. */
function restoreView() {
  let v = null;
  try { v = JSON.parse(store.get(viewKeyOf()) || "null"); } catch (_) { /* damaged: fit */ }
  if (!v || v.fit || !(v.z > 0)) return false;
  viewFit = false;
  setZoom(v.z);
  const c = $("#canvas");
  c.scrollLeft = Number(v.x) || 0; c.scrollTop = Number(v.y) || 0;       // the browser keeps these inside the drawing
  return true;
}
/** Dragging pans; the wheel scrolls (or zooms, by the reader's choice), and Ctrl + wheel (a pinch is one) always zooms about the pointer. */
function initView() {
  const c = $("#canvas");
  /** @type {{ id: number, x: number, y: number, left: number, top: number, moved: boolean } | null} */
  let drag = null;
  c.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: c.scrollLeft, top: c.scrollTop, moved: false };
  });
  c.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return;      // a click that wobbled is still a click
    if (!drag.moved) { drag.moved = true; c.setPointerCapture(e.pointerId); c.classList.add("panning"); viewFit = false; }
    c.scrollLeft = drag.left - (e.clientX - drag.x); c.scrollTop = drag.top - (e.clientY - drag.y);
  });
  const end = (/** @type {PointerEvent} */ e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.moved) {                         // the drag ends on the canvas, but never as a click on a box under the pointer
      const swallow = (/** @type {Event} */ ev) => ev.stopPropagation();
      c.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => c.removeEventListener("click", swallow, { capture: true }), 0);
      c.classList.remove("panning");
    }
    drag = null;
  };
  c.addEventListener("pointerup", end);
  c.addEventListener("pointercancel", end);
  c.addEventListener("wheel", (e) => {
    if (!e.ctrlKey && !wheelZooms()) { if (c.scrollWidth > c.clientWidth || c.scrollHeight > c.clientHeight) viewFit = false; return; }       // the browser scrolls the canvas itself; where it stops is saved with the scroll
    e.preventDefault();
    const r = c.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, before = S.zoom;
    const px = (c.scrollLeft + mx) / before, py = (c.scrollTop + my) / before;       // the drawing's point under the pointer
    viewFit = false;
    setZoom(before * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
    const k = S.zoom;
    c.scrollLeft = px * k - mx; c.scrollTop = py * k - my;
  }, { passive: false });
  c.addEventListener("scroll", saveViewSoon);
}

/** @param {number} z */
function setZoom(z) {
  setState({ zoom: Math.max(0.35, Math.min(2, z)) });
  const svg = $("#graph");
  svg.setAttribute("width", String(Math.round(SVG_W * S.zoom)));
  svg.setAttribute("height", String(Math.round(SVG_H * S.zoom)));
  for (const f of zoomListeners) f();
  saveViewSoon();
}
function fit() {
  const c = $("#canvas");
  viewFit = true;
  // never fit below 0.72: smaller text is unreadable, so the reader scrolls instead.
  // Rows (vertical) fit the width only and are read downwards from the top; columns fit both ways.
  const byHeight = direction === "vertical" ? Infinity : (c.clientHeight - 8) / SVG_H;
  setZoom(Math.max(0.72, Math.min((c.clientWidth - 8) / SVG_W, byHeight, 1.2)));
  c.scrollLeft = 0; c.scrollTop = 0;
}

/**
 * The reader's choice of direction ("horizontal", "vertical", or "" for the map's own): remembered, and the chart is drawn again when it changes what is drawn.
 * What is selected, filtered or open as a flow stays; the view is fitted, since a place in the columns means nothing in the rows.
 * @param {string} choice
 */
function setDirection(choice) {
  if (isDirection(choice)) store.set(DIRECTION_KEY, choice); else store.del(DIRECTION_KEY);
  const next = directionNow();
  if (next === direction) return;
  direction = next;
  renderGraph();
  applyState();
  fit();
  $("#graph").dispatchEvent(new Event("mapo-redraw"));       // a graph style that holds elements (the lights) takes them again
}

function renderToolbar() {
  const present = [...new Set(M.components.map((c) => c.derived.actual))].filter((a) => STATUS_LABEL[a]);
  const order = ["new", "modified", "deleted", "untouched", "unbuilt", "missing"];
  $("#statusChips").replaceChildren(...order.filter((a) => present.includes(a)).map((a) => {
    const b = h("button", { class: "chip", "aria-pressed": "true", title: "Show/hide by actual status" },
      h("span", { class: "dot", style: `background:${statusVar(a)}` }), STATUS_LABEL[a]);
    b.addEventListener("click", () => {
      S.statusOff.has(a) ? S.statusOff.delete(a) : S.statusOff.add(a);
      b.setAttribute("aria-pressed", String(!S.statusOff.has(a)));
      applyState();
    });
    return b;
  }));
  const search = /** @type {HTMLInputElement} */ ($("#search")), onlyOpen = /** @type {HTMLInputElement} */ ($("#onlyOpen"));
  search.addEventListener("input", () => { setState({ q: search.value.trim().toLowerCase() }); applyState(); });
  onlyOpen.addEventListener("change", () => { setState({ onlyOpen: onlyOpen.checked }); applyState(); });
  $("#zoomIn").addEventListener("click", () => { viewFit = false; setZoom(S.zoom + 0.15); });
  $("#zoomOut").addEventListener("click", () => { viewFit = false; setZoom(S.zoom - 0.15); });
  $("#zoomFit").addEventListener("click", fit);
  $("#wheelMode").addEventListener("click", () => setWheelZooms(!wheelZooms()));
  showWheelMode();

  const dims = [...new Set(M.edges.filter((e) => comp.has(e.from) && comp.has(e.to)).map((e) => e.dimension))];
  $("#legend").replaceChildren(h("span", { text: "Edges:" }), ...dims.map((d) => {
    const cb = h("input", { type: "checkbox", checked: true });
    cb.addEventListener("change", () => { cb.checked ? S.dimsOff.delete(d) : S.dimsOff.add(d); applyState(); });
    const item = h("label", {}, cb, h("span", { class: "swatch", style: `background:${dimCss(d)}` }), dimLabel.get(d) || d);
    item.style.setProperty("--c", dimCss(d));      // the checkbox, the tick and the border take the colour of what the item switches
    return item;
  }), h("span", { class: "note", text: "dashed = planned, not built" }));
}

/**
 * What is lit for a selection (the selected thing by default): the boxes it is about, and the ones around them.
 * @param {{ type: string, id: string } | null} [cur]
 * @returns {Lit}
 */
function highlightSets(cur = S.sel) {
  /** @type {Set<string>} */
  const sel = new Set(), ring = new Set(), edgeIds = new Set();
  if (!cur) return { sel, ring, any: false };
  /** @param {Set<string>} set @param {string[]} ids */
  const add = (set, ids) => ids.forEach((i) => compsOf(i).forEach((c) => set.add(c)));
  const e = edgesFor(cur.id);
  switch (cur.type) {
    case "component": sel.add(cur.id); [...e.out, ...e.in].forEach((x) => { ring.add(x.from); ring.add(x.to); }); break;
    case "question": case "risk": add(ring, (/** @type {{ affects?: string[] }} */ (qs.get(cur.id) || rks.get(cur.id))).affects || []); break;
    case "requirement": { const r = /** @type {import("../../types/data.js").Requirement} */ (reqs.get(cur.id)); add(ring, [...(r.satisfiedBy || []), ...(r.verifiedBy || [])]); break; }
    case "decision": {
      const d = /** @type {import("../../types/data.js").Decision} */ (decs.get(cur.id));
      for (const qid of d.resolves || []) add(ring, (qs.get(qid) || {}).affects || []);
      for (const q of M.questions) if (q.resolvedBy === d.id) add(ring, q.affects || []);
      break;
    }
    case "flow": add(ring, (/** @type {import("../../types/data.js").Flow} */ (flows.get(cur.id))).steps.map((st) => st.component)); break;
    case "commit": add(ring, M.components.filter((c) => (c.derived.featureCommits || []).includes(cur.id)).map((c) => c.id)); break;
    case "step": {
      const f = /** @type {import("../../types/data.js").Flow} */ (flows.get(/** @type {string} */ (S.flow)));
      add(ring, f.steps.map((st) => st.component));
      sel.add(/** @type {string} */ (stepComp.get(cur.id)));
      break;
    }
  }
  sel.forEach((c) => ring.delete(c));
  return { sel, ring, any: true, edgeIds };
}

/**
 * @param {ModelComponent} c
 * @returns {boolean}
 */
function matchesFilter(c) {
  if (S.statusOff.has(c.derived.actual)) return false;
  if (S.onlyOpen && openQ(c.id).length === 0) return false;
  if (S.q) {
    const hay = `${c.id} ${c.name} ${c.path || ""} ${c.symbol || ""} ${c.role || ""}`.toLowerCase();
    if (!hay.includes(S.q)) return false;
  }
  return true;
}

/** The box under the pointer (or with the keyboard focus): it lights up with its connections as a click would, without opening its card. */
/** @type {string | null} */
let hoverId = null;
/** What is lit now: what the pointer is on, else what is selected. */
const litNow = () => (hoverId ? { type: "component", id: hoverId } : S.sel);
/** Enter with the pointer on a box opens its details, as a click does (a box that has the keyboard focus handles its own Enter; a field being typed in, a list or an open dialog keeps its own: with the pointer on a box, the box is what Enter is meant for, not a button that happens to keep the focus). */
document.addEventListener("keydown", (ev) => {
  if (ev.key !== "Enter" || !hoverId || ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const t = /** @type {Element | null} */ (ev.target instanceof Element ? ev.target : null);
  if (t && t.closest("input, textarea, select, .node, dialog[open]")) return;
  ev.preventDefault();
  select("component", hoverId);
});
/** Paints the light (the box and what it is linked to stay, the rest dim) and the connections of what is lit onto the drawn elements. */
function paintLight() {
  const cur = litNow();
  const hl = highlightSets(cur);
  for (const c of M.components) {
    const el = /** @type {SVGGElement} */ (nodeEls.get(c.id));
    el.classList.toggle("sel", hl.sel.has(c.id));
    el.classList.toggle("ring", !!(hl.ring.has(c.id) && cur && cur.type !== "component"));
    el.classList.toggle("dim", !matchesFilter(c) || (hl.any && !hl.sel.has(c.id) && !hl.ring.has(c.id)));
  }
  for (const { el, e } of edgeEls) {
    const touches = hl.any && cur && cur.type === "component" && (e.from === cur.id || e.to === cur.id);
    el.classList.toggle("hl", !!touches);
    el.classList.toggle("dim", hl.any && !touches);
  }
}
function applyState() {
  const hl = highlightSets();
  const flow = S.flow ? flows.get(S.flow) : null;
  /** @type {Map<string, number[]>} */
  const stepNums = new Map();
  if (flow) flow.steps.forEach((st, i) => { const a = stepNums.get(st.component) || []; a.push(i + 1); stepNums.set(st.component, a); });

  for (const c of M.components) {
    const el = /** @type {SVGGElement} */ (nodeEls.get(c.id));
    el.querySelectorAll(".step, .step-tx").forEach((n) => n.remove());
    const nums = stepNums.get(c.id);
    if (nums) {
      const label = nums.join("·");
      const r = Math.max(10, 4 + label.length * 4);
      const bw = (pos.get(c.id) || {}).w || W;
      el.append(s("circle", { class: "step", cx: bw - 14, cy: H - 4, r }));
      el.append(s("text", { class: "step-tx", x: bw - 14, y: H - 0.5, "text-anchor": "middle" }, label));
    }
  }
  for (const { el, e } of edgeEls) {
    const off = S.dimsOff.has(e.dimension);
    el.classList.toggle("off", off);
  }
  paintLight();
  flowG.replaceChildren();
  if (flow) {
    flow.steps.forEach((st, i) => {
      const prev = flow.steps[i - 1];
      if (!prev || prev.component === st.component) return;
      const cur = i === S.step;
      flowG.append(s("path", {
        d: edgePath(/** @type {import("../scene.cjs").Box} */ (pos.get(prev.component)), /** @type {import("../scene.cjs").Box} */ (pos.get(st.component)), direction), fill: "none", "marker-end": "url(#ar-flow)",
        style: `stroke: var(--accent); stroke-width: ${cur ? 3.4 : 1.8}; opacity: ${cur ? 1 : 0.55}`, "stroke-dasharray": cur ? null : "6 4",
      }));
    });
  }
  $("#app").classList.toggle("has-sel", !!S.sel);
  renderTabs();
}


/** @param {string} id */
function scrollToNode(id) {
  const p = pos.get(id), c = $("#canvas");
  if (!p) return;
  const x = (p.x + (p.w || W) / 2) * S.zoom, y = (p.y + H / 2) * S.zoom;
  // the middle of what the list leaves free (the details card goes beside the box, wherever it is)
  const left = S.flyout ? $("#flyout").offsetWidth + 20 : 0;
  c.scrollTo({ left: Math.max(0, x - (left + (c.clientWidth - left) / 2)), top: Math.max(0, y - c.clientHeight / 2), behavior: "smooth" });
}

A.views.graph = {
  render: renderGraph, renderToolbar, setZoom, fit, restoreView, initView, applyState, scrollToNode, highlightSets, setDirection, setWheelZooms,
  get wheelZooms() { return wheelZooms(); },                      // true when the plain wheel zooms; false (the default) when it scrolls
  nodeEls, edgeEls, laneEls, zoomListeners,
  get direction() { return direction; },                         // "horizontal" or "vertical", as drawn
  get directionChoice() { return readChoice(); },                // what the reader chose: a direction, or "" for the map's own
  get pos() { return pos; },                                     // component id -> { x, y }, as laid out
  get size() { return { width: SVG_W, height: SVG_H }; },        // the drawing's own size, before zoom
  get scene() { return sceneNow; },                              // the scene the drawing was made from (lanes, nodes)
};
})();
