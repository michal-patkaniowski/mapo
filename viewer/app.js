/**
 * The page's shared context, made once from the model: the helpers that build DOM, the indexes and selectors and the store of the
 * reader's choices (viewer/state.cjs), the few words and colours both the graph and the details use, and two places the other files meet:
 * `views` (each views/*.js registers what it draws there) and `actions` (what the views may ask the page to do: select, jump, record...).
 * A view reads this and draws; it does not reach into another view, and it calls an action by name when it needs the page to move.
 */
(() => {
"use strict";
const M = MODEL;
const NS = "http://www.w3.org/2000/svg";
const MDP = window.MapoMarkdown || null; // markdown parser (viewer/markdown.cjs)
const HL = window.MapoHighlight || null; // syntax highlighter (viewer/highlight.cjs); the page works without it
const BG = window.MapoBadges; // what the marks mean (viewer/badges.cjs)

// ───────────────────────── helpers ─────────────────────────
const $ = (s) => document.querySelector(s);
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}
function s(tag, attrs, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v != null) el.setAttribute(k, v);
  for (const kid of kids.flat()) if (kid != null) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}
const trunc = (t, n) => (t.length > n ? t.slice(0, n - 1) + "…" : t);
const fill = (tpl, vars) => (tpl ? tpl.replace(/\{(\w+)\}/g, (_, k) => encodeURI(String(vars[k] ?? "")).replace(/#/g, "%23")) : null);
const fmtDate = (iso) => (iso || "").slice(0, 10);

// What the page knows (indexes and selectors over the model) and what the reader has chosen (the store) are in viewer/state.cjs.
const { store: appState, comp, reqs, qs, rks, decs, flows, commitsBySha, stepComp, kindOf, compsOf, edgesFor, UNBUILT, isBuilt, testState, affecting, openQ, openR, coverage, dimLabel, kindGlyph, links, headSha } =
  window.MapoState.create(M, { testMarks: BG.testMarks });
const S = appState.state;       // read: S.sel, S.tab ...
const setState = appState.set;  // write: setState({ sel: ... }); subscribers are told which keys changed

const STATUS_LABEL = { new: "new", modified: "modified", deleted: "deleted", untouched: "unchanged", unbuilt: "not built", missing: "path missing", unknown: "unknown" };
const statusVar = (a) => ({ new: "var(--new)", modified: "var(--modified)", deleted: "var(--deleted)", missing: "var(--missing)", untouched: "var(--untouched)" }[a] || "var(--unbuilt)");
// Edge colours come from CSS custom properties (--dim-<id>), written at build time from the vocabulary and the theme; an id that cannot be a property name is drawn in the neutral colour.
const dimCss = (id) => (/^[A-Za-z][A-Za-z0-9_-]*$/.test(id || "") ? `var(--dim-${id}, var(--untouched))` : "var(--untouched)");

// where the reader has been (viewer/nav.cjs decides what a stop is); the events change it, the trail row draws it
const trail = window.MapoNav.create();

// localStorage that never throws: where the page keeps what the reader chose (wrap, layout, theme)
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* storage blocked: the setting just does not persist */ } },
  del(k) { try { localStorage.removeItem(k); } catch (_) { /* nothing was stored */ } },
};

window.MapoApp = {
  M, NS, MDP, HL, BG, $, h, s, trunc, fill, fmtDate, store, trail,
  appState, S, setState, comp, reqs, qs, rks, decs, flows, commitsBySha, stepComp, kindOf, compsOf, edgesFor, UNBUILT, isBuilt, testState,
  affecting, openQ, openR, coverage, dimLabel, kindGlyph, links, headSha, STATUS_LABEL, statusVar, dimCss,
  views: {},    // each file in views/ registers what it draws: views.detail = { render, ... }
  actions: {},  // what the views may ask the page to do, set by viewer/events.js: select, jump, record, goTrail, detailHead, closeMenu, wrapNote
};
})();
