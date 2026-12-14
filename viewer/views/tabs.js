/**
 * The rail on the left (one button for each of questions, risks, spec, flows, commits, drift, with its count) and the flyout it opens over the
 * chart: the list of that tab. A card in the list selects what it is about.
 * Reads the page's context (viewer/app.js) and draws; selecting goes through the page's actions.
 */
(() => {
"use strict";
const A = window.MapoApp;
const { M, BG, $, h, s, store, markIcon, markTag, trunc, S, setState, flows, kindOf, coverage, STATUS_LABEL } = A;
const { localTag } = A.views.detail;
// the page moves through these; they are set by viewer.js after this file has run
/** @type {Actions["select"]} */
const select = (...a) => A.actions.select(...a);

/** @returns {{ notBuilt: ModelComponent[], deferred: ModelComponent[], unplanned: ModelComponent[], mismatch: ModelComponent[], unmapped: import("../../types/data.js").UnmappedFile[], stale: [string, import("../../types/data.js").RefResolution][], broken: [string, import("../../types/data.js").RefResolution][] }} */
function driftBuckets() {
  /** @param {(drift: string) => boolean} pred */
  const by = (pred) => M.components.filter((c) => pred(c.drift));
  const refs = Object.entries(M.derived.refs || {});
  return {
    notBuilt: by((d) => d === "not-built"),
    deferred: by((d) => d === "deferred"),
    unplanned: by((d) => d === "unplanned" || d === "unplanned-change"),
    mismatch: by((d) => d === "status-mismatch" || d === "not-changed" || d === "path-missing"),
    unmapped: M.derived.unmapped || [],
    stale: refs.filter(([, r]) => r.stale),
    broken: refs.filter(([, r]) => r.status === "broken" || r.status === "fallback"),
  };
}

/** @type {[string, string, () => number][]} */
const TABS = [
  ["questions", "Questions", () => M.counts.questionsOpen],
  ["risks", "Risks", () => M.counts.risksOpen],
  ["spec", "Spec", () => M.requirements.length],
  ["flows", "Flows", () => M.flows.length],
  ["commits", "Commits", () => (M.derived.commits || []).length],
  ["structure", "Structure", () => structureList().length + M.structure.lanes.filter((l) => l.crowded).length],
  ["drift", "Drift", () => { const b = driftBuckets(); return b.notBuilt.length + b.unplanned.length + b.mismatch.length + b.unmapped.length + b.stale.length + b.broken.length; }],
  ["notes", "Notes", () => A.views.notes.count()],
];

/** The components that carry advice on their shape (not the ones kept as they are). */
const structureList = () => M.components.filter((c) => (c.structure || []).some((a) => a.action !== "keep"));

/** The rail's icons, in the marks' drawing style: thin outlines on a 16 x 16 box. A question, a risk and a difference are the marks themselves. */
/** @type {Record<string, string[]>} */
const NAV_PATHS = {
  spec: ["M4 1.8h5.4L12.4 4.8v9.4H4z", "M9.2 1.9v3.1h3.1", "M6 8h4.4", "M6 10.6h4.4"],
  flows: ["M2.6 4.2h4.2v7.6h6.6", "M11.4 9.6l2 2.2-2 2.2", "M5 2.4L7 4.2 5 6"],
  commits: ["M1.8 8h3.9", "M10.3 8h3.9"],
  notes: ["M2.6 2.8h10.8v7.4H8.2L5 13.2v-3H2.6z", "M5.2 5.4h5.6", "M5.2 7.6h3.4"],
};
/** @param {string} id */
function navIcon(id) {
  if (id === "questions") return markIcon("question", 18);
  if (id === "risks") return markIcon("risk", 18);
  if (id === "drift") return markIcon("status-mismatch", 18);
  if (id === "structure") return markIcon("merge", 18);
  const el = s("svg", { class: "mark tone-muted", width: 18, height: 18, viewBox: "0 0 16 16", "aria-hidden": "true", focusable: "false" }, ...NAV_PATHS[id].map((d) => s("path", { class: "mk-p", d })));
  if (id === "commits") el.append(s("circle", { class: "mk-o", cx: 8, cy: 8, r: 2.3 }));
  return el;
}

/** Opens the list of a tab in the flyout, or closes the flyout when that list is already the one shown. @param {string} id */
function toggleFlyout(id) {
  if (S.flyout && S.tab === id) setState({ flyout: false });
  else setState({ tab: id, flyout: true });
  renderTabs();
}
function closeFlyout() { if (S.flyout) { setState({ flyout: false }); renderTabs(); } }

function renderTabs() {
  $("#tabs").replaceChildren(...TABS.map(([id, label, n]) => h("button", {
    role: "tab", id: `tab-${id}`, title: label, "aria-selected": String(S.flyout && S.tab === id), "aria-controls": "flyout", onclick: () => toggleFlyout(id),
  }, navIcon(id), h("span", { class: "lbl", text: label }), h("span", { class: "n", "data-n": String(n()), text: `(${n()})` }))));
  const fly = $("#flyout");
  fly.hidden = !S.flyout;
  if (!S.flyout) return;
  const label = TABS.find(([id]) => id === S.tab);
  $("#flyout-title").textContent = label ? label[1] : "";
  const panel = $("#tabpanel");
  const keepScroll = panel.scrollTop;
  /** @type {Record<string, () => HTMLElement[]>} */
  const tabs = { questions: tabQuestions, risks: tabRisks, spec: tabSpec, flows: tabFlows, commits: tabCommits, structure: tabStructure, drift: tabDrift, notes: A.views.notes.panel };
  panel.replaceChildren(...tabs[S.tab]());
  panel.scrollTop = keepScroll;
}

/** The rail's expanded state (names shown) is remembered in the browser; the flyout's close button is wired here. */
function initRail() {
  const app = $("#app"), toggle = $("#rail-toggle");
  /** @param {boolean} on @param {boolean} [save] */
  const expand = (on, save) => {
    app.classList.toggle("rail-open", on);
    toggle.setAttribute("aria-pressed", String(on));
    toggle.setAttribute("aria-label", on ? "Hide the names" : "Show the names");
    toggle.firstElementChild && (toggle.firstElementChild.textContent = on ? "«" : "»");
    if (save) store.set("mapo-rail", on ? "1" : "0");
  };
  expand(store.get("mapo-rail") === "1");
  toggle.addEventListener("click", () => expand(!app.classList.contains("rail-open"), true));
  $("#flyout-close").addEventListener("click", closeFlyout);
}

/** @param {string} type @param {string} id */
const isCur = (type, id) => !!(S.sel && S.sel.type === type && S.sel.id === id);
/**
 * @param {string} type
 * @param {string} id
 * @param {Kid} head
 * @param {Kid} text
 * @param {Kid} [extra]
 * @param {string} [label]
 * @returns {HTMLButtonElement}
 */
function card(type, id, head, text, extra, label) {
  return h("button", { class: "card", "aria-current": String(isCur(type, id)), onclick: () => select(type, id) },
    h("div", { class: "row" }, h("span", { class: "id", text: label || id }), head), h("div", { class: "txt" }, text), extra);
}

function tabQuestions() {
  /** @type {Record<string, number>} */
  const order = { open: 0, deferred: 1, resolved: 2 };
  const list = [...M.questions].sort((a, b) => order[a.status || "open"] - order[b.status || "open"]);
  /** @type {HTMLElement[]} */
  const out = [];
  /** @type {string | null} */
  let last = null;
  for (const q of list) {
    const st = q.status || "open";
    const grp = st === "resolved" ? "Resolved" : "Open";
    if (grp !== last) { out.push(h("div", { class: "sect", text: grp })); last = grp; }
    out.push(card("question", q.id, markTag(st === "resolved" ? "resolved" : st === "deferred" ? "deferred" : "question", st, st), trunc(q.text, 150),
      h("div", { class: "note", text: `touches ${(q.affects || []).length} item(s)` })));
  }
  return out.length ? out : [h("div", { class: "empty", text: "No questions recorded." })];
}
function tabRisks() {
  /** @type {Record<string, number>} */
  const sev = { high: 0, medium: 1, low: 2 };
  /** @type {Record<string, number>} */
  const st = { open: 0, mitigated: 1, accepted: 2 };
  const list = [...M.risks].sort((a, b) => (st[a.status || "open"] - st[b.status || "open"]) || (sev[a.severity || "low"] - sev[b.severity || "low"]));
  return list.length ? list.map((r) => card("risk", r.id, h("span", {}, markTag("risk", r.severity || "low", r.severity || "low"), " ", h("span", { class: `tag ${r.status || "open"}`, text: r.status || "open" })), trunc(r.text, 150))) : [h("div", { class: "empty", text: "No risks recorded." })];
}
function tabSpec() {
  /** @type {HTMLElement[]} */
  const out = [h("div", { class: "note", text: "“Linked test” means a test is attached to the requirement in feature.json. mapo does not run tests." })];
  for (const r of M.requirements) {
    const cv = coverage(r);
    out.push(card("requirement", r.id, h("span", { class: `tag ${cv.cls}`, text: cv.label }), r.text));
  }
  return out;
}
function tabFlows() {
  return M.flows.length ? M.flows.map((f) => card("flow", f.id, h("span", { class: "tag", text: `${f.steps.length} steps` }), f.title, f.summary && h("div", { class: "note", text: f.summary }))) : [h("div", { class: "empty", text: "No flows recorded." })];
}
function tabStructure() {
  const st = M.structure;
  /** @type {HTMLElement[]} */
  const out = [h("div", { class: "note", text: `Is the map one a person can take in? A lane of more than ${st.laneMax} tiles is crowded. Advice comes from the author of the map, or from mapo, which finds a tile that only one tile of its lane uses. It says what to change, and the reason is on the card.` })];
  out.push(h("div", { class: "sect", text: "Tiles in each lane" }));
  for (const l of st.lanes) out.push(h("div", { class: "card", style: "cursor:default" }, h("div", { class: "row" }, h("span", { class: "id", text: l.label }), l.crowded ? markTag("merge", "warn", `${l.tiles} tiles: crowded`) : h("span", { class: "tag", text: `${l.tiles} tile${l.tiles === 1 ? "" : "s"}` }))));
  const list = structureList();
  out.push(h("div", { class: "sect", text: `Advice on tiles (${list.length})` }));
  if (!list.length) out.push(h("div", { class: "empty", text: "None: no tile is said to need merging, splitting or moving." }));
  for (const c of list) {
    const a = /** @type {import("../../types/data.js").Advice} */ ((c.structure || []).find((x) => x.action !== "keep"));
    out.push(card("component", c.id, markTag(a.action, "warn", a.action), c.name, h("div", { class: "note", text: `${a.with.length ? `with ${a.with.map((w) => (A.comp.get(w) || { name: w }).name).join(", ")}. ` : ""}${a.why}${a.source === "derived" ? " (found by mapo)" : ""}` })));
  }
  return out;
}
function tabDrift() {
  const b = driftBuckets();
  /** @type {HTMLElement[]} */
  const out = [h("div", { class: "note", text: "Differences between the design (planned) and git (actual)." })];
  /** @param {string} title @param {ModelComponent[]} list @param {string} [hint] */
  const compList = (title, list, hint) => {
    out.push(h("div", { class: "sect", text: `${title} (${list.length})` }));
    if (hint) out.push(h("div", { class: "note", text: hint }));
    if (!list.length) out.push(h("div", { class: "empty", text: "None." }));
    for (const c of list) out.push(card("component", c.id, h("span", { class: "tag" }, BG.driftMark(c.drift) ? markIcon(c.drift || "", 12) : null, `${c.planned || "?"} → ${STATUS_LABEL[c.derived.actual] || c.derived.actual}`), c.name));
  };
  compList("Planned, not built", b.notBuilt, "Components the design called for that have no code in the feature's commits.");
  compList("Deferred", b.deferred, "Consciously postponed.");
  compList("Built, not in the design", b.unplanned, "Components that appeared during implementation, or existing ones changed that the design said stay untouched.");
  compList("Different from plan", b.mismatch);
  out.push(h("div", { class: "sect", text: `Changed by the feature, no component (${b.unmapped.length})` }));
  if (!b.unmapped.length) out.push(h("div", { class: "empty", text: "None." }));
  for (const u of b.unmapped) out.push(h("div", { class: "card", style: "cursor:default" }, h("div", { class: "row" }, h("span", { class: "tag", text: u.status }), h("span", { class: "path mono", text: u.path })), h("div", { class: "note", text: `${u.commits.length} commit(s), +${u.add}/−${u.del}` })));
  out.push(h("div", { class: "sect", text: `Spec references to review (${b.stale.length + b.broken.length})` }));
  if (!b.stale.length && !b.broken.length) out.push(h("div", { class: "empty", text: "All references resolve and match their pinned text." }));
  for (const [key, r] of [...b.stale, ...b.broken]) {
    const owner = key.split("#")[0];
    out.push(card(kindOf(owner) || "component", owner, h("span", { class: `tag ${r.stale ? "warn" : "bad"}`, text: r.stale ? "changed since pinned" : r.status }), r.label || r.doc));
  }
  return out;
}


function tabCommits() {
  const list = [...(M.derived.commits || [])].sort((a, b) => a.date.localeCompare(b.date));
  if (!list.length) return [h("div", { class: "empty", text: "No commits listed in feature.json." })];
  return [h("div", { class: "note", text: "The feature's commits, oldest first." }), ...list.map((k) =>
    card("commit", k.sha, h("span", {}, localTag(k.pushed), " ", h("span", { class: "tag", text: `${k.files.length} file(s)` })), k.subject,
      k.note ? h("div", { class: "note", text: k.note }) : null, k.short))];
}

A.views.tabs = { render: renderTabs, initRail, closeFlyout };
})();
