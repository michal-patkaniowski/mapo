/**
 * How the details are read: the wrap-long-lines switch (a setting, also the W key) and the note that offers it when a line overflows.
 * Reads the page's context (viewer/app.js) and draws; Settings it asks for by name.
 */
(() => {
"use strict";
const A = window.MapoApp;
const { $, h, store, S, setState } = A;
const { sections } = A.views.settings;                                     // the settings view is loaded before this one

/** @param {boolean} on */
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

A.views.reading = { setWrap, wrapNote };
})();
