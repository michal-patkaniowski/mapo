/**
 * The trail as the reader sees it: the row at the top of the details panel (Back, Forward, the recent list, close) and the recent list
 * itself. What a stop is, and moving along the trail, belong to the events (viewer/events.js); this only draws.
 * Reads the page's context (viewer/app.js) and draws; moving goes through the page's actions.
 */
(() => {
"use strict";
const A = window.MapoApp;
const { $, h, trunc, S, setState, comp, reqs, qs, rks, decs, flows, commitsBySha, trail } = A;
// the page moves through these; they are set by viewer/events.js after this file has run
/** @type {Actions["select"]} */
const select = (...a) => A.actions.select(...a);
/** @type {Actions["goTrail"]} */
const goTrail = (...a) => A.actions.goTrail(...a);

/**
 * A line for a stop, for the recent list.
 * @param {Entry} e
 * @returns {string}
 */
function labelOf(e) {
  if (!e.type) return "Nothing selected";
  if (e.type === "component") { const c = comp.get(e.id); return c ? c.name : e.id; }
  if (e.type === "flow" || e.type === "step") { const f = flows.get(e.type === "flow" ? e.id : e.id.split(".")[0]); return f ? f.title : e.id; }
  if (e.type === "commit") { const k = commitsBySha.get(e.id); return k ? `${k.short} ${trunc(k.subject, 44)}` : e.id; }
  const x = { question: qs, risk: rks, requirement: reqs, decision: decs }[e.type];
  const found = x && x.get(e.id);
  const t = found && found.text;
  return t ? `${e.id}: ${trunc(t, 44)}` : e.id;
}
/**
 * @param {Entry} e
 * @returns {string}
 */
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
  return h("div", { class: "dhead" },
    h("button", { class: "icon-btn", "aria-label": "Back to the previous item", title: "Back (Backspace)", disabled: !trail.canBack(), onclick: () => goTrail(-1) }, "←"),
    h("button", { class: "icon-btn", "aria-label": "Forward to the next item", title: "Forward (Shift+Backspace)", disabled: !trail.canForward(), onclick: () => goTrail(1) }, "→"),
    h("button", { id: "recent-btn", class: "icon-btn", "aria-label": "Recent items", "aria-haspopup": "menu", "aria-expanded": "false", title: "Recent items", disabled: !trail.canBack(),
      onclick: (ev) => { ev.stopPropagation(); if (S.menu) closeMenu(); else openMenu(); } }, "▾"),
    h("span", { class: "dspace" }),
    S.sel ? h("button", { class: "icon-btn", "aria-label": "Write a note on this", title: "Write a note on this (N)", onclick: () => A.views.notes.open() }, "✎") : null,
    S.sel ? h("button", { class: "icon-btn close", "aria-label": "Close details", title: "Clear the selection (Esc)", onclick: () => select(null) }, "✕") : null);
}

A.views.trail = { detailHead, openMenu, closeMenu, labelOf };
})();
