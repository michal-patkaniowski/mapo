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
const MDP = window.MapoMarkdown; // markdown parser (viewer/markdown.cjs)
const HL = window.MapoHighlight; // syntax highlighter (viewer/highlight.cjs); both are in the manifest, so they are always loaded
const BG = window.MapoBadges; // what the marks mean (viewer/badges.cjs)

// ───────────────────────── helpers ─────────────────────────
/** @type {MapoApp["$"]} */
const $ = (s) => /** @type {any} */ (document.querySelector(s)); // the template has every element the scripts ask for
/** @type {MapoApp["h"]} */
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = String(v);
    else if (k === "text") el.textContent = String(v);
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), /** @type {EventListener} */ (v));
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const kid of /** @type {Exclude<Kid, Kid[]>[]} */ (kids.flat())) if (kid != null && kid !== false) el.append(typeof kid === "object" ? kid : document.createTextNode(String(kid)));
  return /** @type {any} */ (el); // the type is the one the tag names (MapoApp["h"])
}
/** @type {MapoApp["s"]} */
function s(tag, attrs, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v != null) el.setAttribute(k, String(v));
  for (const kid of /** @type {Exclude<Kid, Kid[]>[]} */ (kids.flat())) if (kid != null) el.append(typeof kid === "object" ? kid : document.createTextNode(String(kid)));
  return /** @type {any} */ (el); // the type is the one the tag names (MapoApp["s"])
}
/**
 * A mark as its one shared icon (viewer/badges.cjs: ICONS and MARKS, or a drift), `size` px square, in the mark's tone (a colour of the theme,
 * through the class). The chart, the lists, the details and "How to read this" all call this, so a mark looks the same everywhere.
 * `attrs` are more attributes of the <svg> (x and y, to place it inside the chart).
 * @param {string} name
 * @param {number} [size]
 * @param {Record<string, string | number>} [attrs]
 * @returns {SVGSVGElement}
 */
function markIcon(name, size = 14, attrs = {}) {
  const m = BG.markOf(name) || { icon: "hollow", tone: "muted", label: name };
  const ic = BG.ICONS[m.icon];
  const el = s("svg", { class: `mark tone-${m.tone}`, width: size, height: size, viewBox: "0 0 16 16", "aria-hidden": "true", focusable: "false", ...attrs },
    s("path", { class: ic.dashed ? "mk-o dashed" : "mk-o", d: ic.outline }), ...ic.paths.map((d) => s("path", { class: "mk-p", d })), ...ic.dots.map(([cx, cy]) => s("circle", { class: "mk-d", cx, cy, r: 0.95 })));
  return /** @type {SVGSVGElement} */ (el);
}
/**
 * A small label that starts with a mark's icon: the way a list or a detail says "open question", "resolved", "high risk", so it matches the chart.
 * @param {string} name a mark (MARKS) or a drift
 * @param {string} cls the tag's class (its colour, if any: open, resolved, high ...)
 * @param {string} text
 * @returns {HTMLElement}
 */
const markTag = (name, cls, text) => h("span", { class: `tag ${cls}`.trim() }, markIcon(name, 12), text);
/**
 * @param {string} t
 * @param {number} n
 * @returns {string}
 */
const trunc = (t, n) => (t.length > n ? t.slice(0, n - 1) + "…" : t);
/**
 * @param {string | null | undefined} tpl
 * @param {Record<string, unknown>} vars
 * @returns {string | null}
 */
const fill = (tpl, vars) => (tpl ? tpl.replace(/\{(\w+)\}/g, (_, k) => encodeURI(String(vars[k] ?? "")).replace(/#/g, "%23")) : null);
/**
 * @param {string | null | undefined} iso
 * @returns {string}
 */
const fmtDate = (iso) => (iso || "").slice(0, 10);

// What the page knows (indexes and selectors over the model) and what the reader has chosen (the store) are in viewer/state.cjs.
const { store: appState, comp, reqs, qs, rks, decs, flows, commitsBySha, stepComp, kindOf, compsOf, edgesFor, UNBUILT, isBuilt, testState, affecting, openQ, openR, coverage, dimLabel, kindGlyph, links, headSha } =
  window.MapoState.create(M, { testMarks: BG.testMarks });
const S = appState.state;       // read: S.sel, S.tab ...
const setState = appState.set;  // write: setState({ sel: ... }); subscribers are told which keys changed

/** @type {Record<string, string>} */
const STATUS_LABEL = { new: "new", modified: "modified", deleted: "deleted", untouched: "unchanged", unbuilt: "not built", missing: "path missing", unknown: "unknown" };
/**
 * @param {string} a
 * @returns {string}
 */
const statusVar = (a) => ({ new: "var(--new)", modified: "var(--modified)", deleted: "var(--deleted)", missing: "var(--missing)", untouched: "var(--untouched)" }[a] || "var(--unbuilt)");
// Edge colours come from CSS custom properties (--dim-<id>), written at build time from the vocabulary and the theme; an id that cannot be a property name is drawn in the neutral colour.
/**
 * @param {string | undefined} id
 * @returns {string}
 */
const dimCss = (id) => (/^[A-Za-z][A-Za-z0-9_-]*$/.test(id || "") ? `var(--dim-${id}, var(--untouched))` : "var(--untouched)");

// where the reader has been (viewer/nav.cjs decides what a stop is); the events change it, the trail row draws it
const trail = window.MapoNav.create();

// `#55`, `!12` and `PROJ-123` in a text, as links to the ticket or pull request (core/tickets.cjs; the addresses are the model's, from origin and config.json)
const tickets = window.MapoTickets.linker(M.tickets);
/**
 * A text as nodes: the text itself, or with its ticket and pull request symbols as links that open in a new tab. Use it on text nodes only (never inside code or a link).
 * @param {string} text
 * @returns {Kid[]}
 */
const linkText = (text) => (!tickets ? [text] : tickets(text).map((p) => (p.t === "a" ? h("a", { href: p.href, target: "_blank", rel: "noopener noreferrer", class: "ticket" }, p.v) : p.v)));

// localStorage that never throws: where the page keeps what the reader chose (wrap, layout, theme)
/** @type {MapoApp["store"]} */
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* storage blocked: the setting just does not persist */ } },
  del(k) { try { localStorage.removeItem(k); } catch (_) { /* nothing was stored */ } },
};

/** @type {MapoApp} */
const app = {
  M, NS, MDP, HL, BG, linkText, $, h, s, markIcon, markTag, trunc, fill, fmtDate, store, trail,
  appState, S, setState, comp, reqs, qs, rks, decs, flows, commitsBySha, stepComp, kindOf, compsOf, edgesFor, UNBUILT, isBuilt, testState,
  affecting, openQ, openR, coverage, dimLabel, kindGlyph, links, headSha, STATUS_LABEL, statusVar, dimCss,
  views: /** @type {Views} */ ({}),      // each file in views/ registers what it draws: views.detail = { render, ... }
  actions: /** @type {Actions} */ ({}),  // what the views may ask the page to do, set by viewer/events.js: select, jump, record, goTrail, detailHead, closeMenu, wrapNote
  events: /** @type {MapoApp["events"]} */ ({}), // set by viewer/events.js
};
window.MapoApp = app;
})();
