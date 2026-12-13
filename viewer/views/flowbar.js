/**
 * The controls of a flow, in the details card above the list of its steps: back and forward by one step, and where the walk is (step 2 of 5).
 * The list below it marks the step the walk is at (detail.js); the arrow keys do the same as the buttons. Closing a flow is closing the card.
 * Reads the page's context (viewer/app.js) and draws; selecting goes through the page's actions.
 */
(() => {
"use strict";
const A = window.MapoApp;
const { h, S, flows } = A;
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

/** The row of controls for the flow that is open, or null when none is. @returns {HTMLElement | null} */
function bar() {
  const f = S.flow ? flows.get(S.flow) : null;
  if (!f) return null;
  const at = S.step >= 0 ? S.step : -1;
  return h("div", { class: "flowctl", role: "group", "aria-label": `Walk through ${f.title}` },
    h("button", { class: "icon-btn", onclick: () => stepFlow(-1), disabled: at === 0, "aria-label": "Previous step", title: "Previous step (←)" }, "◀"),
    h("div", { class: "stepinfo" }, h("span", { class: "t", text: at >= 0 ? `Step ${at + 1} of ${f.steps.length}` : `${f.steps.length} steps` }),
      h("span", { class: "ft", text: at >= 0 ? f.title : "press ▶ or → to walk through it" })),
    h("button", { class: "icon-btn", onclick: () => stepFlow(1), disabled: at === f.steps.length - 1, "aria-label": "Next step", title: "Next step (→)" }, "▶"));
}

A.views.flowbar = { bar, stepFlow };
})();
