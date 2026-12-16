/**
 * The Settings panel: its sections (reading, graph style, keys, anything a graph style adds), opening and closing it, and the
 * reset. Other files add a section with addSection(id, title, build, order).
 * Reads the page's context (viewer/app.js) and draws; what lives in the layout and the trail it asks for by name.
 */
(() => {
"use strict";
const A = window.MapoApp;
const { $, h, S, setState } = A;
// the page moves through these; they are set by viewer.js after this file has run
/** @type {Actions["closeMenu"]} */
const closeMenu = (...a) => A.actions.closeMenu(...a);
/** @type {Views["reading"]["setWrap"]} */
const setWrap = (...a) => A.views.reading.setWrap(...a);   // the reading view is loaded after this one; looked up when called
const KEYS = window.MapoKeys; // the key table (viewer/keys.cjs): the Keyboard section is drawn from it

// One panel in the header. Its content is sections (Reading, Graph style, Keyboard...); a section is a function that returns
// nodes, so the graph styles add theirs through the same call (api.settings.section) and the viewer knows nothing of their options.
/** @type {Section[]} */
const sections = [];
/**
 * @param {string} id
 * @param {string} title
 * @param {(box: HTMLElement) => Kid} build
 * @param {number} [order]
 * @returns {Section}
 */
function addSection(id, title, build, order = 50) {
  const box = h("section", { class: "set-sec", id: `set-${id}` });
  /** @type {Section} */
  const sec = {
    id, order, box,
    /** Draws the section again; false (and nothing drawn) when it has nothing to show. */
    refresh() {
      const kids = /** @type {(Node | string)[]} */ ([build(box)].flat(2).filter(Boolean));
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
    h("button", { class: "reset", onclick: resetReading }, "Reset reading options"));
}
/** @param {string} [sectionId] */
function openSettings(sectionId) {
  closeMenu();
  const panel = $("#settings-panel");
  panel.style.top = ($("#top").getBoundingClientRect().bottom + 4) + "px";
  setState({ settings: true });
  panel.hidden = false;
  $("#settings-btn").setAttribute("aria-expanded", "true");
  fillSettings();
  panel.focus({ preventScroll: true });
  const box = sectionId ? $(`#set-${sectionId}`) : null;
  if (box) { const d = box.querySelector("details"); if (d) d.open = true; box.scrollIntoView({ block: "start" }); }
}
/** @param {boolean} [refocus] */
function closeSettings(refocus) {
  if (!S.settings) return;
  setState({ settings: false });
  $("#settings-panel").hidden = true;
  const btn = $("#settings-btn");
  btn.setAttribute("aria-expanded", "false");
  if (refocus) btn.focus();
}
document.addEventListener("mousedown", (ev) => {
  const target = /** @type {Element} */ (ev.target);
  if (S.settings && !target.closest("#settings-panel, #settings-btn")) closeSettings();
  if (S.menu && !target.closest("#recent, #recent-btn")) closeMenu();
});

/**
 * @param {string} label
 * @param {boolean} checked
 * @param {(on: boolean) => void} onChange
 * @param {string} [hint]
 * @returns {HTMLElement}
 */
function checkRow(label, checked, onChange, hint) {
  const cb = h("input", { type: "checkbox" });
  cb.checked = checked;
  cb.addEventListener("change", () => onChange(cb.checked));
  return h("label", { class: "check" }, cb, label, hint ? h("kbd", { text: hint }) : null);
}
/** @returns {HTMLElement} */
const readingSection = () => checkRow("Wrap long lines in code and diffs", S.wrap, setWrap, "W");
/**
 * What the plain mouse wheel does on the chart: scroll it (the default) or zoom it. Ctrl + wheel and a pinch zoom either way.
 * @returns {HTMLElement}
 */
const wheelSection = () => checkRow("The mouse wheel zooms the chart (otherwise it scrolls it)", A.views.graph.wheelZooms, (on) => A.views.graph.setWheelZooms(on), "Ctrl + wheel");
/**
 * The direction of the chart: lanes as columns side by side, or as rows one under the other. "" is the map's own (layout.direction).
 * @returns {HTMLElement}
 */
function directionSection() {
  const G = A.views.graph;
  const options = [["", `The map's own (${A.M.layout.direction})`], ["horizontal", "Horizontal: lanes side by side"], ["vertical", "Vertical: lanes one under the other"]];
  const sel = /** @type {HTMLSelectElement} */ (h("select", { "aria-label": "Chart direction" }, ...options.map(([value, text]) => h("option", { value, text }))));
  sel.value = G.directionChoice;
  sel.addEventListener("change", () => G.setDirection(sel.value));
  return h("label", { class: "row" }, "Direction", sel);
}
/**
 * @param {HTMLElement} box
 * @returns {HTMLElement}
 */
function keysSection(box) {
  /** @param {string[]} keys @returns {Kid[]} */
  const kbds = (keys) => keys.flatMap((k, i) => (i ? [" + ", h("kbd", { text: k })] : [h("kbd", { text: k })]));
  const d = h("details", {}, h("summary", { text: "Keys the page understands" }),
    h("table", { class: "keytable" }, ...KEYS.TABLE.map((r) => h("tr", {}, h("td", {}, ...kbds(r.keys)), h("td", {}, r.label, h("div", { class: "note", text: r.where }))))));
  d.open = box.dataset.open === "1";
  d.addEventListener("toggle", () => { box.dataset.open = d.open ? "1" : "0"; });
  return d;
}
function resetReading() { setWrap(false); if (S.settings) fillSettings(); }

A.views.settings = { sections, addSection, open: openSettings, close: closeSettings, fill: fillSettings, readingSection, directionSection, wheelSection, keysSection };
})();
