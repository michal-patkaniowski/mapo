/**
 * The line at the top of the page: the map's title and where it was made from (status, spec tool, the commit the code was read at, when
 * the derived facts were made).
 * Reads the page's context (viewer/app.js) and draws.
 */
(() => {
"use strict";
const A = window.MapoApp;
const { M, $, fmtDate, headSha } = A;

/** @returns {void} */
function renderHeader() {
  $("#title").textContent = M.feature.title;
  /** @type {(string | undefined)[]} */
  const bits = [M.feature.status, M.feature.spec && M.feature.spec.tool && `spec: ${M.feature.spec.tool}`];
  if (headSha) bits.push(`code @ ${headSha.slice(0, 8)}`);
  if (M.derived.generatedAt) bits.push(`derived ${fmtDate(M.derived.generatedAt)}`);
  $("#meta").textContent = bits.filter(Boolean).join("  ·  ");
  $("#meta").title = M.feature.summary || "";
}

A.views.header = { render: renderHeader };
})();
