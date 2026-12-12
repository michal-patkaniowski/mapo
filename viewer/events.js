/**
 * What the reader does, as the page's few events: select something (or nothing), jump to what an id names, move along the trail, press a
 * key. Each one changes the state in one step (viewer/state.cjs) and then asks the views that show it to draw again - and the others never
 * call one another. The trail (what a stop is, when a new one starts) is viewer/nav.cjs; this mirrors it into the browser's history
 * (pushState / replaceState, with the stop's seq as the state) and reads it back through popstate, so the browser's own Back and Forward,
 * Alt+arrows and a mouse's side buttons all work. The keys are viewer/keys.cjs: a table that says which action a key means.
 *
 * Reads the page's context (viewer/app.js); registers the actions the views call, and start(), which boot.js runs once the views are drawn.
 */
(() => {
"use strict";
const A = window.MapoApp;
const { $, S, setState, flows, stepComp, kindOf, trail, M } = A;
const NAV = window.MapoNav, KEYS = window.MapoKeys;
const V = A.views; // each view registers itself before this file runs; they are used only when an event happens

// ───────────────────────── selecting ─────────────────────────
/** Select something (type, id), or nothing (type null). opts: restore (it is a stop being shown again), keepFlow, dtab, comp. */
function select(type, id, opts = {}) {
  let patch;
  if (!type) patch = { sel: null, flow: null };
  else {
    let flow = S.flow, step = S.step;
    if (type === "flow") { flow = id; step = -1; }
    if (type === "step") { flow = id.split(".")[0]; step = flows.get(flow).steps.findIndex((st) => `${flow}.${st.id}` === id); }
    if (type !== "flow" && type !== "step") flow = opts.keepFlow ? S.flow : null;
    let dtab = S.dtab;
    if (type === "component" && !(S.sel && S.sel.type === "component" && S.sel.id === id)) dtab = "overview";
    if (opts.dtab) dtab = opts.dtab;
    patch = { flow, step, dtab, sel: { type, id, comp: opts.comp } };
  }
  setState(patch);
  if (!opts.restore) record(); // going back or forward restores a stop; it is not a new one
  V.graph.applyState();
  V.detail.render();
  if (type === "component" || type === "step") V.graph.scrollToNode(type === "step" ? stepComp.get(id) : id);
}
function jump(id) { const t = kindOf(id); if (t) select(t, id); }

// ───────────────────────── the trail and the browser's history ─────────────────────────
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
function onPopState(ev) {
  const stop = ev.state && ev.state.seq != null ? trail.goToSeq(ev.state.seq) : null;
  if (stop) { restoreEntry(stop.entry); saveTrail(); return; }
  // an address the trail does not know (typed in, or a stop that was dropped as too old): it becomes a stop of its own
  const e = entryFromHash();
  trail.visit(e); writeHistory("replace"); restoreEntry(e); saveTrail();
}

// ───────────────────────── keys ─────────────────────────
function keyContext(t) {
  const tag = t && t.tagName;
  const typing = S.settings || (!!t && (tag === "TEXTAREA" || tag === "SELECT" || t.isContentEditable === true
    || (tag === "INPUT" && !/^(checkbox|radio|button|submit)$/.test(t.type)) || !!(t.closest && t.closest('[role="dialog"]'))));
  return { typing, splitter: !!(t && t.getAttribute && t.getAttribute("role") === "separator"), flow: !!S.flow, overlay: S.settings || S.menu };
}
/** What each action in the key table does (keys.cjs lists the actions; a test checks that every one has a handler here). */
const run = {
  closeOverlay: () => { if (S.menu) V.trail.closeMenu(); else V.settings.close(true); },
  deselect: () => select(null),
  stepPrev: () => V.flowbar.stepFlow(-1),
  stepNext: () => V.flowbar.stepFlow(1),
  back: () => goTrail(-1),
  forward: () => goTrail(1),
  wrap: () => V.layout.setWrap(!S.wrap),
  search: () => { const el = $("#search"); el.focus(); el.select(); },
  help: () => V.settings.open("keys"),
};

// what the views may ask of the page
Object.assign(A.actions, { select, jump, record, goTrail, detailHead: V.trail.detailHead, closeMenu: V.trail.closeMenu, wrapNote: V.layout.wrapNote });

/** Listens for keys and for the browser's history, and shows where the page was opened: the trail saved for this tab and map, or the address. */
function start() {
  window.addEventListener("popstate", onPopState);
  window.addEventListener("pagehide", saveTrail); // the scroll positions are only patched into the entries
  window.addEventListener("keydown", (e) => {
    const action = KEYS.resolve(e, keyContext(e.target));
    if (!action) return;
    e.preventDefault();
    run[action]();
  });
  $("#detail").addEventListener("scroll", (e) => trail.patch({ scroll: e.target.scrollTop }));
  const seq = history.state && history.state.seq;
  let known = false;
  try { known = seq != null && trail.restore(JSON.parse(sstore.get(trailKey) || "null")) && !!trail.goToSeq(seq); } catch (_) { /* a damaged copy: start again */ }
  if (!known) trail.init(entryFromHash());
  writeHistory("replace");
  restoreEntry(trail.current().entry);
  saveTrail();
}

A.events = { select, jump, record, goTrail, start };
})();
