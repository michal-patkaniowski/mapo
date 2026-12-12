/**
 * The bar under the graph while a flow is open: its title, the step, the buttons and the way to close it.
 * Reads the page's context (viewer/app.js) and draws; selecting goes through the page's actions.
 */
(() => {
"use strict";
const A = window.MapoApp;
const { $, h, S, flows } = A;
// the page moves through these; they are set by viewer/events.js after this file has run
/** @type {Actions["select"]} */
const select = (...a) => A.actions.select(...a);

/** @param {number} d */
function stepFlow(d) {
  const f = S.flow ? flows.get(S.flow) : undefined;
  if (!f) return;
  const n = Math.max(0, Math.min(f.steps.length - 1, (S.step < 0 ? (d > 0 ? -1 : f.steps.length) : S.step) + d));
  select("step", `${f.id}.${f.steps[n].id}`);
}
function renderFlowbar() {
  const bar = $("#flowbar");
  const f = S.flow ? flows.get(S.flow) : null;
  bar.hidden = !f;
  if (!f) return;
  const st = S.step >= 0 ? f.steps[S.step] : null;
  bar.replaceChildren(
    h("button", { onclick: () => stepFlow(-1), disabled: S.step === 0, "aria-label": "Previous step" }, "◀"),
    h("div", { class: "stepinfo" }, h("div", { class: "t", text: `${f.title}${st ? `  —  step ${S.step + 1} of ${f.steps.length}` : `  —  ${f.steps.length} steps`}` }),
      h("div", { class: "note", text: st ? st.label : "Press ▶ or the right arrow to walk through it" })),
    h("button", { onclick: () => stepFlow(1), disabled: S.step === f.steps.length - 1, "aria-label": "Next step" }, "▶"),
    h("button", { onclick: () => select(null), "aria-label": "Close flow" }, "✕"),
  );
}

A.views.flowbar = { render: renderFlowbar, stepFlow };
})();
