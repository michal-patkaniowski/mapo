(() => {
"use strict";
// The shared context (helpers, indexes, selectors, the store) is made in viewer/app.js; the details panel is drawn by views/detail.js.
const A = window.MapoApp;
const { M, NS, store, MDP, HL, BG, $, h, s, trunc, fill, fmtDate, S, setState, comp, reqs, qs, rks, decs, flows, commitsBySha, stepComp, kindOf, compsOf, edgesFor, UNBUILT, isBuilt, testState,
  affecting, openQ, openR, coverage, dimLabel, kindGlyph, links, headSha, STATUS_LABEL, statusVar, dimCss } = A;
const { render: renderDetail } = A.views.detail;
const { render: renderTabs } = A.views.tabs;
const { render: renderFlowbar, stepFlow } = A.views.flowbar;
const { render: renderHeader } = A.views.header;
const { addSection, open: openSettings, close: closeSettings, readingSection, keysSection } = A.views.settings;
const { initLayout, setWrap, wrapNote } = A.views.layout;
const G = A.views.graph;
const { render: renderGraph, renderToolbar, setZoom, fit, applyState, scrollToNode, highlightSets, nodeEls, edgeEls, laneEls, zoomListeners, stateListeners } = G;

function select(type, id, opts = {}) {
  if (!type) { setState({ sel: null }); setState({ flow: null }); }
  else {
    if (type === "flow") { setState({ flow: id }); setState({ step: -1 }); }
    if (type === "step") { setState({ flow: id.split(".")[0] }); setState({ step: flows.get(S.flow).steps.findIndex((st) => `${S.flow}.${st.id}` === id) }); }
    if (type !== "flow" && type !== "step") setState({ flow: opts.keepFlow ? S.flow : null });
    if (type === "component" && !(S.sel && S.sel.type === "component" && S.sel.id === id)) setState({ dtab: "overview" });
    if (opts.dtab) setState({ dtab: opts.dtab });
    setState({ sel: { type, id, comp: opts.comp } });
  }
  if (!opts.restore) record(); // going back or forward restores a stop; it is not a new one
  applyState();
  renderDetail();
  if (type === "component" || type === "step") scrollToNode(type === "step" ? stepComp.get(id) : id);
}
function jump(id) { const t = kindOf(id); if (t) select(t, id); }

// ───────────────────────── the trail: back, forward, and the browser's history ─────────────────────────
// viewer/nav.cjs decides what a stop is and when there is a new one; this section mirrors it into the browser's history
// (pushState / replaceState, with the stop's seq as the state) and reads it back through popstate, so the browser's own
// Back and Forward, Alt+arrows and a mouse's side buttons all work.
const NAV = window.MapoNav, KEYS = window.MapoKeys;
const trail = NAV.create();
const trailKey = `mapo-trail:${M.feature.id || M.feature.title}`;
let mirror = true; // false when the browser refuses history entries (some file:// setups): the buttons then work on the trail alone
const sstore = {
  get(k) { try { return sessionStorage.getItem(k); } catch (_) { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch (_) { /* the trail then only lasts until a reload */ } },
};

const emptyEntry = () => ({ type: null, id: null });
const entryNow = () => (S.sel ? { type: S.sel.type, id: S.sel.id, dtab: S.dtab, comp: S.sel.comp } : emptyEntry());
const validEntry = (e) => !e.type || kindOf(e.id) === e.type;
function entryFromHash() {
  const p = NAV.fromHash(location.hash);
  return p && validEntry(p) ? { type: p.type, id: p.id, dtab: p.dtab || "overview", comp: p.comp } : emptyEntry();
}
function saveTrail() { sstore.set(trailKey, JSON.stringify(trail.snapshot())); }
function writeHistory(kind) {
  if (!mirror) return;
  const cur = trail.current();
  try { history[kind === "push" ? "pushState" : "replaceState"]({ seq: cur.seq }, "", NAV.toHash(cur.entry) || location.pathname + location.search); }
  catch (_) { mirror = false; }
}
/** The reader opened something (or switched tab): a new stop, or an update of the current one. */
function record() { writeHistory(trail.visit(entryNow())); saveTrail(); }
/** Shows a stop again without recording anything. */
function restoreEntry(e) {
  if (!validEntry(e)) e = emptyEntry();
  if (!e.type) select(null, null, { restore: true });
  else select(e.type, e.id, { restore: true, comp: e.comp, dtab: e.dtab });
  if (e.scroll) $("#detail").scrollTop = e.scroll;
}
/** delta stops back (negative) or forward. With history entries behind it this is history.go and popstate does the rest. */
function goTrail(delta) {
  if (!trail.can(delta)) return;
  if (mirror) { history.go(delta); return; }
  restoreEntry(trail.goBy(delta).entry);
  saveTrail();
}
window.addEventListener("popstate", (ev) => {
  const stop = ev.state && ev.state.seq != null ? trail.goToSeq(ev.state.seq) : null;
  if (stop) { restoreEntry(stop.entry); saveTrail(); return; }
  // an address the trail does not know (typed in, or a stop that was dropped as too old): it becomes a stop of its own
  const e = entryFromHash();
  trail.visit(e); writeHistory("replace"); restoreEntry(e); saveTrail();
});
window.addEventListener("pagehide", saveTrail); // the scroll positions are only patched into the entries

/** A line for a stop, for the recent list. */
function labelOf(e) {
  if (!e.type) return "Nothing selected";
  if (e.type === "component") return comp.has(e.id) ? comp.get(e.id).name : e.id;
  if (e.type === "flow" || e.type === "step") { const f = flows.get(e.type === "flow" ? e.id : e.id.split(".")[0]); return f ? f.title : e.id; }
  if (e.type === "commit") { const k = commitsBySha.get(e.id); return k ? `${k.short} ${trunc(k.subject, 44)}` : e.id; }
  const x = { question: qs, risk: rks, requirement: reqs, decision: decs }[e.type];
  const t = x && x.get(e.id) && x.get(e.id).text;
  return t ? `${e.id}: ${trunc(t, 44)}` : e.id;
}
const typeLabel = (e) => (e.type === "step" ? "flow" : e.type || "none");

function closeMenu() { const m = $("#recent"); if (m) m.remove(); setState({ menu: false }); const t = $("#recent-btn"); if (t) t.setAttribute("aria-expanded", "false"); }
function openMenu() {
  closeMenu();
  const items = trail.recent(10).map((st) => h("button", { role: "menuitem", class: "recent-item", "aria-current": String(st.current), disabled: st.current,
    onclick: () => { closeMenu(); goTrail(st.delta); } }, h("span", { class: "tag", text: typeLabel(st.entry) }), " ", labelOf(st.entry)));
  $("#detail .dhead").append(h("div", { id: "recent", role: "menu", "aria-label": "Recent items" }, items));
  setState({ menu: true });
  $("#recent-btn").setAttribute("aria-expanded", "true");
}

/** The row at the top of the details panel: back, forward, the recent list, close. It stays in view while the panel scrolls. */
function detailHead() {
  const cur = trail.current();
  return h("div", { class: "dhead" },
    h("button", { class: "icon-btn", "aria-label": "Back to the previous item", title: "Back (Backspace)", disabled: !trail.canBack(), onclick: () => goTrail(-1) }, "←"),
    h("button", { class: "icon-btn", "aria-label": "Forward to the next item", title: "Forward (Shift+Backspace)", disabled: !trail.canForward(), onclick: () => goTrail(1) }, "→"),
    h("button", { id: "recent-btn", class: "icon-btn", "aria-label": "Recent items", "aria-haspopup": "menu", "aria-expanded": "false", title: "Recent items", disabled: !trail.canBack(),
      onclick: (ev) => { ev.stopPropagation(); if (S.menu) closeMenu(); else openMenu(); } }, "▾"),
    h("span", { class: "dtitle", text: cur ? labelOf(cur.entry) : "" }),
    S.sel ? h("button", { class: "icon-btn close", "aria-label": "Close details", title: "Clear the selection (Esc)", onclick: () => select(null) }, "✕") : null);
}

function keyContext(t) {
  const tag = t && t.tagName;
  const typing = S.settings || (!!t && (tag === "TEXTAREA" || tag === "SELECT" || t.isContentEditable === true
    || (tag === "INPUT" && !/^(checkbox|radio|button|submit)$/.test(t.type)) || !!(t.closest && t.closest('[role="dialog"]'))));
  return { typing, splitter: !!(t && t.getAttribute && t.getAttribute("role") === "separator"), flow: !!S.flow, overlay: S.settings || S.menu };
}
const run = {
  closeOverlay: () => { if (S.menu) closeMenu(); else closeSettings(true); },
  deselect: () => select(null),
  stepPrev: () => stepFlow(-1),
  stepNext: () => stepFlow(1),
  back: () => goTrail(-1),
  forward: () => goTrail(1),
  wrap: () => setWrap(!S.wrap),
  search: () => { const el = $("#search"); el.focus(); el.select(); },
  help: () => openSettings("keys"),
};

Object.assign(A.actions, { select, jump, record, detailHead, wrapNote, closeMenu }); // what views/ may ask of the page (function declarations: already defined)

// ───────────────────────── boot ─────────────────────────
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
  $("#settings-btn").addEventListener("click", () => (S.settings ? closeSettings() : openSettings()));
  addSection("reading", "Reading", readingSection, 10);
  addSection("keys", "Keyboard", keysSection, 40);
  renderHeader();
  renderToolbar();
  renderGraph();
  applyState();
  initLayout(); // after the tabs exist: their width decides the sidebar's default
  renderDetail();
  fit();
  window.addEventListener("keydown", (e) => {
    const action = KEYS.resolve(e, keyContext(e.target));
    if (!action) return;
    e.preventDefault();
    run[action]();
  });
  $("#detail").addEventListener("scroll", (e) => trail.patch({ scroll: e.target.scrollTop }));
  // Where the page was opened: after a reload, the trail saved for this tab and this map; otherwise a new trail from the address.
  const seq = history.state && history.state.seq;
  let known = false;
  try { known = seq != null && trail.restore(JSON.parse(sstore.get(trailKey) || "null")) && !!trail.goToSeq(seq); } catch (_) { /* a damaged copy: start again */ }
  if (!known) trail.init(entryFromHash());
  writeHistory("replace");
  restoreEntry(trail.current().entry);
  saveTrail();
}
boot();

// What the graph styles (styles.js) are given: the data and the real elements, never the page's structure.
if (window.MapoStyles) {
  const drawn = M.edges.filter((e) => comp.has(e.from) && comp.has(e.to));       // the edges renderGraph drew, in the same order
  window.MapoStyles.start({
    get scene() { return { width: G.size.width, height: G.size.height, lanes: G.scene ? G.scene.lanes : [], nodes: G.pos }; },
    components: M.components, edges: drawn, vocabulary: M.vocabulary,
    nodeElement: (id) => nodeEls.get(id),
    edgeElement: (i) => (edgeEls[i] ? edgeEls[i].el : null),
    edgeVisible: (i) => !!edgeEls[i] && !edgeEls[i].el.classList.contains("off"),
    highlight: highlightSets,
    selected: () => S.sel,          // what the reader chose: { type, id } or null
    select,
    settings: { section: addSection },   // a section of the Settings panel: section(id, title, build(box) -> nodes, order) -> { refresh() }
    onState: (f) => stateListeners.push(f),
    openCounts: (id) => ({ questions: openQ(id).length, risks: openR(id).length }),
    zoom: () => S.zoom,
    // for styles that lay the chart out in layers
    canvas: $("#canvas"), graph: $("#graph"),
    laneElements: (i) => laneEls[i],
    graphSize: () => ({ width: G.size.width * S.zoom, height: G.size.height * S.zoom }),
    onZoom: (f) => zoomListeners.push(f),
    redraw: () => { const z = S.zoom; renderGraph(); setZoom(z); applyState(); },       // a clean flat drawing again, same zoom and selection
  });
}
})();
