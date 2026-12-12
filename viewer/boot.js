/**
 * Starts the page: the theme the reader chose, the Settings button, the first drawing of every view in the order they depend on each other,
 * the events, and then the door the graph styles (styles.js) are given - the data and the real elements, never the page's structure.
 * The last script of the page.
 */
(() => {
"use strict";
const A = window.MapoApp;
const { M, $, S, setState, comp, openQ, openR, store } = A;
const V = A.views;
const G = V.graph;

/** @param {string | null} t */
function applyTheme(t) {
  if (t) document.documentElement.setAttribute("data-theme", t); else document.documentElement.removeAttribute("data-theme");
}

function boot() {
  { const t = store.get("mapo-theme"); if (t) applyTheme(t); }
  setState({ wrap: store.get("mapo-wrap") === "1" });
  $("#theme").addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const next = cur === "dark" ? "light" : "dark";
    applyTheme(next);
    store.set("mapo-theme", next);
  });
  $("#settings-btn").addEventListener("click", () => (S.settings ? V.settings.close() : V.settings.open()));
  V.settings.addSection("reading", "Reading", V.settings.readingSection, 10);
  V.settings.addSection("keys", "Keyboard", V.settings.keysSection, 40);
  V.header.render();
  G.renderToolbar();
  G.render();
  G.applyState();
  V.layout.initLayout(); // after the tabs exist: their width decides the sidebar's default
  V.detail.render();
  G.initView();
  if (!G.restoreView()) G.fit();
  A.events.start();
}
boot();

// What the graph styles (styles.js) are given: the data and the real elements, never the page's structure.
if (window.MapoStyles) {
  const drawn = M.edges.filter((e) => comp.has(e.from) && comp.has(e.to));       // the edges the graph drew, in the same order
  window.MapoStyles.start({
    get scene() { return { width: G.size.width, height: G.size.height, lanes: G.scene ? G.scene.lanes : [], nodes: G.pos }; },
    components: M.components, edges: drawn, vocabulary: M.vocabulary,
    nodeElement: (id) => G.nodeEls.get(id),
    edgeElement: (i) => (G.edgeEls[i] ? G.edgeEls[i].el : null),
    edgeVisible: (i) => !!G.edgeEls[i] && !G.edgeEls[i].el.classList.contains("off"),
    highlight: G.highlightSets,
    selected: () => S.sel,          // what the reader chose: { type, id } or null
    select: A.actions.select,
    settings: { section: V.settings.addSection },   // a section of the Settings panel: section(id, title, build(box) -> nodes, order) -> { refresh() }
    onState: (f) => G.stateListeners.push(f),
    openCounts: (id) => ({ questions: openQ(id).length, risks: openR(id).length }),
    zoom: () => S.zoom,
    // for styles that lay the chart out in layers
    canvas: $("#canvas"), graph: /** @type {SVGSVGElement} */ (/** @type {unknown} */ ($("#graph"))), // ($ says HTMLElement; this one is the svg)
    laneElements: (i) => G.laneEls[i],
    graphSize: () => ({ width: G.size.width * S.zoom, height: G.size.height * S.zoom }),
    onZoom: (f) => G.zoomListeners.push(f),
    redraw: () => { const z = S.zoom; G.render(); G.setZoom(z); G.applyState(); },       // a clean flat drawing again, same zoom and selection
  });
}
})();
