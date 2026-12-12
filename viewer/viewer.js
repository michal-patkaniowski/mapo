(() => {
"use strict";
// The shared context (helpers, indexes, selectors, the store) is made in viewer/app.js; the details panel is drawn by views/detail.js.
const A = window.MapoApp;
const { M, NS, MDP, HL, BG, $, h, s, trunc, fill, fmtDate, S, setState, comp, reqs, qs, rks, decs, flows, commitsBySha, stepComp, kindOf, compsOf, edgesFor, UNBUILT, isBuilt, testState,
  affecting, openQ, openR, coverage, dimLabel, kindGlyph, links, headSha, STATUS_LABEL, statusVar, dimCss } = A;
const { render: renderDetail } = A.views.detail;
const { render: renderTabs } = A.views.tabs;
const { render: renderFlowbar, stepFlow } = A.views.flowbar;
const G = A.views.graph;
const { render: renderGraph, renderToolbar, setZoom, fit, applyState, scrollToNode, highlightSets, nodeEls, edgeEls, laneEls, zoomListeners, stateListeners } = G;

// ───────────────────────── header ─────────────────────────
function renderHeader() {
  $("#title").textContent = M.feature.title;
  const bits = [M.feature.status, M.feature.spec && M.feature.spec.tool && `spec: ${M.feature.spec.tool}`];
  if (headSha) bits.push(`code @ ${headSha.slice(0, 8)}`);
  if (M.derived.generatedAt) bits.push(`derived ${fmtDate(M.derived.generatedAt)}`);
  $("#meta").textContent = bits.filter(Boolean).join("  ·  ");
  $("#meta").title = M.feature.summary || "";
}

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

// ───────────────────────── resizable detail panel ─────────────────────────
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* storage blocked: the setting just does not persist */ } },
  del(k) { try { localStorage.removeItem(k); } catch (_) { /* nothing was stored */ } },
};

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

/**
 * One draggable edge (a panel's handle). The caller says how a pointer position becomes a size and what the keys do;
 * the sizes themselves are decided by MapoLayout (viewer/layout.cjs).
 *   o: { axis() -> "x" | "y", begin() -> origin, fromPointer(x, y, origin) -> size, get() -> size, set(size, persist),
 *        grow() / shrink() -> the arrow key, min(), max(), onDouble() }
 */
function makeSplitter(el, o) {
  el.addEventListener("pointerdown", (e) => {
    el.setPointerCapture(e.pointerId);
    const flat = o.axis() === "y";
    document.body.classList.add("dragging");
    if (flat) document.body.classList.add("dragging-y");
    el.classList.add("dragging-this");
    const origin = o.begin();
    const move = (ev) => o.set(o.fromPointer(ev.clientX, ev.clientY, origin), false);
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
  const KEYS_ = ["side", "detail"];
  const panel = { side: $("#side"), detail: $("#detail") }, handle = { side: $("#split-side"), detail: $("#split-detail") };
  const NAMES = { side: "Browse", detail: "Details" };
  const saved = (k) => parseInt(store.get(k), 10);

  let layout = LAY.parseLayout(store.get("mapo-layout"));
  const sizes = { side: { w: 0, h: 0 }, detail: { w: 0, h: 0 } };
  const ctx = () => ({ viewport: { w: window.innerWidth, h: window.innerHeight }, top: $("#top").offsetHeight, layout, overlay: overlay(), sizes });
  const take = (next) => { for (const k of KEYS_) { sizes[k].w = next[k].w; sizes[k].h = next[k].h; } };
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
  const setSize = (k, v, persist) => {
    const c = ctx(), d = LAY.dimOf(c, k);
    sizes[k][d] = LAY.clampSize(k, v, c);
    paint();
    if (persist) store.set(`mapo-${k}-${d}`, String(sizes[k][d]));
  };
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
  const cur = workspace.layout();
  const apply = (next) => { workspace.setLayout(next); for (const sec of sections) if (sec.id === "layout") sec.refresh(); };
  const mini = (l) => {
    const g = LAY.grid(l, { header: false, tracks: { sideW: "9px", detailW: "9px", sideH: "7px", detailH: "8px", handle: "1px" } });
    return h("span", { class: "lay-mini", style: `grid-template-columns:${g.columns};grid-template-rows:${g.rows};grid-template-areas:${g.areas}` },
      h("i", { class: "m-side", style: "grid-area:side" }), h("i", { class: "m-h", style: "grid-area:splits" }), h("i", { class: "m-stage", style: "grid-area:stage" }),
      h("i", { class: "m-h", style: "grid-area:splitd" }), h("i", { class: "m-detail", style: "grid-area:detail" }));
  };
  const active = LAY.presetOf(cur);
  const edgeSelect = (label, key) => {
    const sel = h("select", { "aria-label": label }, ...LAY.EDGES.map((e) => h("option", { value: e, text: e[0].toUpperCase() + e.slice(1) })));
    sel.value = cur[key];
    sel.addEventListener("change", () => apply({ ...workspace.layout(), [key]: sel.value }));
    return h("label", { class: "row" }, label, sel);
  };
  return [
    h("div", { class: "lay-opts", role: "group", "aria-label": "Arrangements" }, LAY.PRESETS.map((p) =>
      h("button", { class: "lay-opt", type: "button", "aria-pressed": String(active === p.id), onclick: () => apply(p.layout) }, mini(p.layout), p.label))),
    edgeSelect("Browse", "side"), edgeSelect("Details", "detail"),
    workspace.narrow() ? h("p", { class: "note", text: "The layout applies to windows wider than 1100 px. This window is narrower, so the standard narrow layout is shown." }) : null,
  ];
}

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

// ───────────────────────── settings ─────────────────────────
// One panel in the header. Its content is sections (Reading, Graph style, Keyboard...); a section is a function that returns
// nodes, so the graph styles add theirs through the same call (api.settings.section) and the viewer knows nothing of their options.
const sections = [];
function addSection(id, title, build, order = 50) {
  const box = h("section", { class: "set-sec", id: `set-${id}` });
  const sec = {
    id, order, box,
    /** Draws the section again; false (and nothing drawn) when it has nothing to show. */
    refresh() {
      const kids = [build(box)].flat(2).filter(Boolean);
      box.replaceChildren(h("h3", { text: title }), ...kids);
      return kids.length > 0;
    },
  };
  sections.push(sec);
  sections.sort((a, b) => a.order - b.order);
  if (S.settings) fillSettings();
  return sec;
}
function fillSettings() {
  const panel = $("#settings-panel");
  const shown = sections.filter((sec) => sec.refresh()).map((sec) => sec.box);
  panel.replaceChildren(h("h2", { text: "Settings" }), ...shown,
    h("button", { class: "reset", onclick: resetWorkspace }, "Reset layout and reading options"));
}
function openSettings(sectionId) {
  closeMenu();
  const panel = $("#settings-panel");
  panel.style.top = ($("#top").getBoundingClientRect().bottom + 4) + "px";
  setState({ settings: true });
  panel.hidden = false;
  $("#settings-btn").setAttribute("aria-expanded", "true");
  fillSettings();
  panel.focus({ preventScroll: true });
  const box = sectionId && $(`#set-${sectionId}`);
  if (box) { const d = box.querySelector("details"); if (d) d.open = true; box.scrollIntoView({ block: "start" }); }
}
function closeSettings(refocus) {
  if (!S.settings) return;
  setState({ settings: false });
  $("#settings-panel").hidden = true;
  const btn = $("#settings-btn");
  btn.setAttribute("aria-expanded", "false");
  if (refocus) btn.focus();
}
document.addEventListener("mousedown", (ev) => {
  if (S.settings && !ev.target.closest("#settings-panel, #settings-btn")) closeSettings();
  if (S.menu && !ev.target.closest("#recent, #recent-btn")) closeMenu();
});

function checkRow(label, checked, onChange, hint) {
  const cb = h("input", { type: "checkbox" });
  cb.checked = checked;
  cb.addEventListener("change", () => onChange(cb.checked));
  return h("label", { class: "check" }, cb, label, hint ? h("kbd", { text: hint }) : null);
}
const readingSection = () => checkRow("Wrap long lines in code and diffs", S.wrap, setWrap, "W");
function keysSection(box) {
  const kbds = (keys) => keys.flatMap((k, i) => (i ? [" + ", h("kbd", { text: k })] : [h("kbd", { text: k })]));
  const d = h("details", {}, h("summary", { text: "Keys the page understands" }),
    h("table", { class: "keytable" }, ...KEYS.TABLE.map((r) => h("tr", {}, h("td", {}, ...kbds(r.keys)), h("td", {}, r.label, h("div", { class: "note", text: r.where }))))));
  d.open = box.dataset.open === "1";
  d.addEventListener("toggle", () => { box.dataset.open = d.open ? "1" : "0"; });
  return d;
}
function resetWorkspace() { setWrap(false); if (workspace) workspace.reset(); if (S.settings) fillSettings(); }

/** What the focus is on, in the terms keys.cjs asks for. */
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

Object.assign(A.actions, { select, jump, record, detailHead, wrapNote }); // what views/ may ask of the page (function declarations: already defined)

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
