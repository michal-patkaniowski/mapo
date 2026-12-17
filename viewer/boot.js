/**
 * Starts the page: the theme the reader chose, the Settings button, the first drawing of every view in the order they depend on each other,
 * the events, and then the door the graph styles (styles.js) are given - the data and the real elements, never the page's structure.
 * The last script of the page.
 */
(() => {
"use strict";
const A = window.MapoApp;
const { M, $, S, setState, comp, store } = A;
const V = A.views;
const G = V.graph;
const request = window.MapoImage.parseRequest(location.hash);       // read before the page starts: it moves the address as the reader walks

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
  V.settings.addSection("direction", "Chart direction", V.settings.directionSection, 20);
  V.settings.addSection("wheel", "Chart mouse", V.settings.wheelSection, 30);
  V.settings.addSection("notes", "Notes", V.notes.settingsSection, 35);
  V.settings.addSection("keys", "Keyboard", V.settings.keysSection, 40);
  V.header.render();
  G.renderToolbar();
  G.render();
  G.applyState();
  V.tabs.initRail();
  V.help.init();
  V.placement.init();
  V.detail.render();
  G.initView();
  if (!G.restoreView()) G.fit();
  V.export.init();
  A.events.start();
  void V.serve.start();       // looks for the process of `mapo serve`; from disk there is none and nothing changes
}
boot();
if (request) void V.export.answer(request);       // opened by `mapo image`: make the picture and write it into the page

// What the graph styles (styles.js) are given: the data and the real elements, never the page's structure.
if (window.MapoStyles) {
  const drawn = M.edges.filter((e) => comp.has(e.from) && comp.has(e.to));       // the edges the graph drew, in the same order
  window.MapoStyles.start({
    get scene() { return { width: G.size.width, height: G.size.height, lanes: G.scene ? G.scene.lanes : [], nodes: G.pos }; },
    components: M.components, edges: drawn, vocabulary: M.vocabulary,
    nodeElement: (id) => G.nodeEls.get(id),
    edgeElement: (i) => (G.edgeEls[i] ? G.edgeEls[i].el : null),
    edgeVisible: (i) => !!G.edgeEls[i] && !G.edgeEls[i].el.classList.contains("off"),
    settings: { section: V.settings.addSection },   // a section of the Settings panel: section(id, title, build(box) -> nodes, order) -> { refresh() }
    // the real elements, for a style that dresses the chart
    graph: /** @type {SVGSVGElement} */ (/** @type {unknown} */ ($("#graph"))), // ($ says HTMLElement; this one is the svg)
    laneElements: (i) => G.laneEls[i],
  });
}
})();
