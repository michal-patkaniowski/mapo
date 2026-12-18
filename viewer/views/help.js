/**
 * "How to read this", the one dialog of the page: what the colours and marks mean, with counts. It opens from the ? button next to the
 * title (or a click on the title) and by itself once, on the first visit (remembered in the browser). The dialog is the browser's own
 * <dialog>, so Esc closes it and the focus stays inside it; the content is the introduction the details view draws.
 * Reads the page's context (viewer/app.js) and draws.
 */
(() => {
"use strict";
const A = window.MapoApp;
const { $, h, store } = A;
const SEEN = "mapo-help-seen";
/** @type {HTMLElement | null} */
let opener = null;

/** @param {HTMLElement} [from] the control to give the focus back to when the dialog closes */
function open(from) {
  const dlg = /** @type {HTMLDialogElement} */ (/** @type {unknown} */ ($("#help")));
  if (dlg.open) return;
  opener = from || (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  dlg.replaceChildren(h("button", { class: "icon-btn help-close", "aria-label": "Close", title: "Close (Esc)", onclick: () => dlg.close() }, "✕"), A.views.detail.intro());
  dlg.showModal();
  store.set(SEEN, "1");
}

function init() {
  const dlg = /** @type {HTMLDialogElement} */ (/** @type {unknown} */ ($("#help")));
  $("#help-btn").addEventListener("click", (e) => open(/** @type {HTMLElement} */ (e.currentTarget)));
  $("#title").addEventListener("click", (e) => open(/** @type {HTMLElement} */ ($("#help-btn")) || /** @type {HTMLElement} */ (e.currentTarget)));
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });       // a click on the dimmed page outside the card
  dlg.addEventListener("close", () => { if (opener && opener.isConnected) opener.focus(); });
  // not when the page came back by itself after Claude changed the map (the reader has seen it: it is the same visit)
  let again = false;
  try { again = sessionStorage.getItem("mapo-after-change") !== null; } catch (_) { /* no storage: the first-visit rule alone */ }
  if (store.get(SEEN) !== "1" && !again) open($("#help-btn"));
}

A.views.help = { open, init };
})();
