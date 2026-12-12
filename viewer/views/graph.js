/**
 * The graph: the drawing of the components, lanes and edges (flat, to be dressed by the graph styles), the toolbar over it (search,
 * status filters, zoom), and what paints the selection, the highlight and the filters onto the drawn elements. Keeps the drawing's own state
 * (positions, elements, size) and shows it through the object it registers; the page and the graph styles read it from there.
 * Reads the page's context (viewer/app.js) and draws; selecting goes through the page's actions.
 */
(() => {
"use strict";
const A = window.MapoApp;
const { M, BG, $, h, s, trunc, fill, S, setState, comp, reqs, qs, rks, decs, flows, stepComp, compsOf, edgesFor, UNBUILT, isBuilt, testState, openQ, openR, dimLabel, kindGlyph, STATUS_LABEL, statusVar, dimCss } = A;
// the page moves through these; they are set by viewer.js after this file has run
/** @type {Actions["select"]} */
const select = (...a) => A.actions.select(...a);
const renderTabs = () => A.views.tabs.render();         // drawn by the other views, which are loaded before this one
const renderFlowbar = () => A.views.flowbar.render();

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
const zoomListeners = [];    // the graph styles ask to be told when the drawing's size changes
/** @type {Map<string, SVGGElement>} */
const nodeEls = new Map();
/** @type {Views["graph"]["edgeEls"]} */
const edgeEls = [];
/** @type {SVGGElement} */
let flowG; // made by the first render

function renderGraph() {
  const scene = SC.buildScene(LO.orderComponents(M.components, M.edges, M.vocabulary.edgeTypes, M.layout.orderByFlow), M.groups);
  const lanes = scene.lanes;
  pos = scene.nodes;
  sceneNow = scene;
  SVG_W = scene.width;
  SVG_H = scene.height;
  const svg = $("#graph");
  svg.replaceChildren();
  svg.setAttribute("viewBox", `0 0 ${SVG_W} ${SVG_H}`);

  const defs = s("defs");
  const usedDims = new Set(M.edges.map((e) => e.dimension));
  for (const d of usedDims) {
    defs.append(s("marker", { id: `ar-${d}`, markerWidth: 8, markerHeight: 8, refX: 7, refY: 4, orient: "auto", markerUnits: "userSpaceOnUse" },
      s("path", { d: "M0,0 L8,4 L0,8 z", fill: dimCss(d) })));
  }
  svg.append(defs);

  laneEls.length = 0;
  for (const l of lanes) {
    const rect = s("rect", { class: "lane-bg", x: l.x, y: 4, width: W + LANE_PAD * 2, height: SVG_H - 12, rx: 10 });
    const title = s("text", { class: "lane-title", x: l.x + LANE_PAD, y: 28 }, l.label);
    svg.append(rect, title);
    laneEls.push({ rect, title });
  }

  const gEdges = s("g");
  for (const e of M.edges) {
    if (!comp.has(e.from) || !comp.has(e.to)) continue;
    const a = /** @type {import("../scene.cjs").Box} */ (pos.get(e.from)), b = /** @type {import("../scene.cjs").Box} */ (pos.get(e.to));
    const planned = !isBuilt(/** @type {ModelComponent} */ (comp.get(e.from))) || !isBuilt(/** @type {ModelComponent} */ (comp.get(e.to)));
    const p = s("path", {
      class: "edge" + (planned ? " planned" : ""), d: edgePath(a, b), stroke: dimCss(e.dimension), "marker-end": `url(#ar-${e.dimension})`,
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
    const actual = c.derived.actual;
    const dmk = BG.driftMark(c.drift);
    const g = s("g", { class: "node" + (UNBUILT.has(actual) ? " unbuilt" : ""), transform: `translate(${p.x},${p.y})`, tabindex: 0, role: "button", "aria-label": `${c.name}, ${STATUS_LABEL[actual] || actual}${dmk ? `, ${dmk.label}` : ""}` });
    g.append(s("rect", { class: "box", width: W, height: H, rx: 8 }));
    g.append(s("rect", { class: "stripe", x: 0, y: 0, width: 5, height: H, rx: 2, fill: statusVar(actual) }));
    g.append(s("text", { class: "glyph", x: 15, y: 23 }, kindGlyph.get(c.kind) || "•"));
    const nb = (openQ(c.id).length ? 1 : 0) + (openR(c.id).length ? 1 : 0);
    g.append(s("text", { class: "name", x: 30, y: 23 }, trunc(c.name, nb ? 17 : 24)));
    g.append(s("text", { class: "sub", x: 30, y: 41 }, trunc(`${c.kind || "component"} · ${STATUS_LABEL[actual] || actual}`, 34)));
    g.append(s("title", {}, `${c.name}\n${c.path || "(no code yet)"}`));

    // top right: what is open on it, as shapes that differ without colour (a bubble for questions, a triangle for risks)
    let bx = W - 8;
    /** @param {string} kind @param {number} n @param {string} label */
    const flag = (kind, n, label) => {
      if (!n) return;
      const w = 18 + String(n).length * 7;
      bx -= w;
      const m = s("g", { class: `mk ${kind}`, transform: `translate(${bx},7)` });
      m.append(s("path", { class: "mk-shape", d: BG.SHAPES[kind].d }));
      m.append(s("text", { class: "mk-glyph", x: BG.SHAPES[kind].gx, y: BG.SHAPES[kind].gy }, BG.SHAPES[kind].glyph));
      m.append(s("text", { class: "mk-n", x: 17, y: 11 }, String(n)));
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
        const tg = s("g", { class: `tm ${t.state}`, transform: "translate(66,56)" });
        tg.append(t.state === "covered" ? s("text", { class: "tick", x: 0, y: 4 }, "✓") : s("circle", { class: "notest", cx: 3, cy: 0, r: 3.2 }));
        tg.append(s("title", {}, t.state === "covered" ? `Linked test for ${t.covered.join(", ")}` : `No linked test for ${t.uncovered.join(", ")}`));
        g.append(tg);
      }
    }
    const dm = BG.driftMark(c.drift);
    if (dm) {
      const dg = s("g", { class: `dm ${dm.tone}`, transform: `translate(${W - 16},54)` });
      dg.append(s("circle", { r: 7.5 }));
      dg.append(s("text", { class: "dm-g", x: 0, y: 4 }, dm.glyph));
      dg.append(s("title", {}, `${dm.label}: planned ${c.planned || "?"}, git shows ${STATUS_LABEL[actual] || actual}`));
      g.append(dg);
    }

    g.addEventListener("click", () => select("component", c.id));
    g.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); select("component", c.id); } });
    gNodes.append(g);
    nodeEls.set(c.id, g);
  }
  svg.append(gNodes);
  setZoom(1);
}

/** @param {number} z */
function setZoom(z) {
  setState({ zoom: Math.max(0.35, Math.min(2, z)) });
  const svg = $("#graph");
  svg.setAttribute("width", String(Math.round(SVG_W * S.zoom)));
  svg.setAttribute("height", String(Math.round(SVG_H * S.zoom)));
  for (const f of zoomListeners) f();
}
function fit() {
  const c = $("#canvas");
  // never fit below 0.72: smaller text is unreadable, so the canvas scrolls instead
  setZoom(Math.max(0.72, Math.min((c.clientWidth - 8) / SVG_W, (c.clientHeight - 8) / SVG_H, 1.2)));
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
  $("#zoomIn").addEventListener("click", () => setZoom(S.zoom + 0.15));
  $("#zoomOut").addEventListener("click", () => setZoom(S.zoom - 0.15));
  $("#zoomFit").addEventListener("click", fit);

  const dims = [...new Set(M.edges.filter((e) => comp.has(e.from) && comp.has(e.to)).map((e) => e.dimension))];
  $("#legend").replaceChildren(h("span", { text: "Edges:" }), ...dims.map((d) => {
    const cb = h("input", { type: "checkbox", checked: true });
    cb.addEventListener("change", () => { cb.checked ? S.dimsOff.delete(d) : S.dimsOff.add(d); applyState(); });
    const item = h("label", {}, cb, h("span", { class: "swatch", style: `background:${dimCss(d)}` }), dimLabel.get(d) || d);
    item.style.setProperty("--c", dimCss(d));      // the checkbox, the tick and the border take the colour of what the item switches
    return item;
  }), h("span", { class: "note", text: "dashed = planned, not built" }));
}

/** @returns {Lit} */
function highlightSets() {
  /** @type {Set<string>} */
  const sel = new Set(), ring = new Set(), edgeIds = new Set();
  const cur = S.sel;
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

/** @type {(() => void)[]} */
const stateListeners = [];   // the graph styles ask to be told when the highlight or a filter changes
function applyState() {
  const hl = highlightSets();
  const flow = S.flow ? flows.get(S.flow) : null;
  /** @type {Map<string, number[]>} */
  const stepNums = new Map();
  if (flow) flow.steps.forEach((st, i) => { const a = stepNums.get(st.component) || []; a.push(i + 1); stepNums.set(st.component, a); });

  for (const c of M.components) {
    const el = /** @type {SVGGElement} */ (nodeEls.get(c.id));
    el.classList.toggle("sel", hl.sel.has(c.id));
    el.classList.toggle("ring", !!(hl.ring.has(c.id) && S.sel && S.sel.type !== "component"));
    const dimmed = !matchesFilter(c) || (hl.any && !hl.sel.has(c.id) && !hl.ring.has(c.id));
    el.classList.toggle("dim", dimmed);
    el.querySelectorAll(".step, .step-tx").forEach((n) => n.remove());
    const nums = stepNums.get(c.id);
    if (nums) {
      const label = nums.join("·");
      const r = Math.max(10, 4 + label.length * 4);
      el.append(s("circle", { class: "step", cx: W - 14, cy: H - 4, r }));
      el.append(s("text", { class: "step-tx", x: W - 14, y: H - 0.5, "text-anchor": "middle" }, label));
    }
  }
  for (const { el, e } of edgeEls) {
    const off = S.dimsOff.has(e.dimension);
    el.classList.toggle("off", off);
    const touches = hl.any && S.sel && S.sel.type === "component" && (e.from === S.sel.id || e.to === S.sel.id);
    el.classList.toggle("hl", !!touches);
    el.classList.toggle("dim", hl.any && !touches);
  }
  flowG.replaceChildren();
  if (flow) {
    flow.steps.forEach((st, i) => {
      const prev = flow.steps[i - 1];
      if (!prev || prev.component === st.component) return;
      const cur = i === S.step;
      flowG.append(s("path", {
        d: edgePath(/** @type {import("../scene.cjs").Box} */ (pos.get(prev.component)), /** @type {import("../scene.cjs").Box} */ (pos.get(st.component))), fill: "none", "marker-end": "url(#ar-flow)",
        style: `stroke: var(--accent); stroke-width: ${cur ? 3.4 : 1.8}; opacity: ${cur ? 1 : 0.55}`, "stroke-dasharray": cur ? null : "6 4",
      }));
    });
  }
  $("#app").classList.toggle("has-sel", !!S.sel);
  renderFlowbar();
  renderTabs();
  for (const f of stateListeners) f();
}


/** @param {string} id */
function scrollToNode(id) {
  const p = pos.get(id), c = $("#canvas");
  if (!p) return;
  const x = (p.x + W / 2) * S.zoom, y = (p.y + H / 2) * S.zoom;
  c.scrollTo({ left: Math.max(0, x - c.clientWidth / 2), top: Math.max(0, y - c.clientHeight / 2), behavior: "smooth" });
}

A.views.graph = {
  render: renderGraph, renderToolbar, setZoom, fit, applyState, scrollToNode, highlightSets,
  nodeEls, edgeEls, laneEls, zoomListeners, stateListeners,
  get pos() { return pos; },                                     // component id -> { x, y }, as laid out
  get size() { return { width: SVG_W, height: SVG_H }; },        // the drawing's own size, before zoom
  get scene() { return sceneNow; },                              // the scene the drawing was made from (lanes, nodes)
};
})();
