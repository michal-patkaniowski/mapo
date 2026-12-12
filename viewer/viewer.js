(() => {
"use strict";
const M = MODEL;
const NS = "http://www.w3.org/2000/svg";
const MDP = window.MapoMarkdown || null; // markdown parser (viewer/markdown.cjs)
const HL = window.MapoHighlight || null; // syntax highlighter (viewer/highlight.cjs); the page works without it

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

// ───────────────────────── indexes ─────────────────────────
const comp = new Map(M.components.map((c) => [c.id, c]));
const reqs = new Map(M.requirements.map((x) => [x.id, x]));
const qs = new Map(M.questions.map((x) => [x.id, x]));
const rks = new Map(M.risks.map((x) => [x.id, x]));
const decs = new Map(M.decisions.map((x) => [x.id, x]));
const flows = new Map(M.flows.map((x) => [x.id, x]));
const commitsBySha = new Map((M.derived.commits || []).map((k) => [k.sha, k]));
const stepComp = new Map();
for (const f of M.flows) for (const st of f.steps || []) stepComp.set(`${f.id}.${st.id}`, st.component);

function kindOf(id) {
  if (comp.has(id)) return "component";
  if (commitsBySha.has(id)) return "commit";
  if (reqs.has(id)) return "requirement";
  if (qs.has(id)) return "question";
  if (rks.has(id)) return "risk";
  if (decs.has(id)) return "decision";
  if (flows.has(id)) return "flow";
  if (stepComp.has(id)) return "step";
  return null;
}
const compsOf = (id) => (comp.has(id) ? [id] : stepComp.has(id) ? [stepComp.get(id)] : []);

const edgesOf = new Map();
for (const e of M.edges) {
  for (const [k, id] of [["out", e.from], ["in", e.to]]) {
    if (!edgesOf.has(id)) edgesOf.set(id, { out: [], in: [] });
    edgesOf.get(id)[k].push(e);
  }
}
const edgesFor = (id) => edgesOf.get(id) || { out: [], in: [] };

const UNBUILT = new Set(["unbuilt", "missing"]);
const isBuilt = (c) => !UNBUILT.has(c.derived.actual);
const testState = window.MapoBadges.testMarks(M.requirements, (id) => !!comp.get(id) && isBuilt(comp.get(id))); // which components have a linked test
const affecting = (list, compId) => list.filter((x) => (x.affects || []).some((t) => compsOf(t).includes(compId)));
const openQ = (compId) => affecting(M.questions, compId).filter((q) => q.status !== "resolved");
const openR = (compId) => affecting(M.risks, compId).filter((r) => r.status === "open");

function coverage(r) {
  const sat = (r.satisfiedBy || []).map((i) => comp.get(i)).filter(Boolean);
  const ver = (r.verifiedBy || []).map((i) => comp.get(i)).filter(Boolean);
  if (!sat.some(isBuilt)) return { label: "not built", cls: "bad" };
  if (!ver.some(isBuilt)) return { label: "no linked test", cls: "warn" };
  return { label: "has linked test", cls: "ok" };
}

const STATUS_LABEL = { new: "new", modified: "modified", deleted: "deleted", untouched: "unchanged", unbuilt: "not built", missing: "path missing", unknown: "unknown" };
const statusVar = (a) => ({ new: "var(--new)", modified: "var(--modified)", deleted: "var(--deleted)", missing: "var(--missing)", untouched: "var(--untouched)" }[a] || "var(--unbuilt)");
// Edge colours come from CSS custom properties (--dim-<id>), written at build time from the vocabulary and the theme; an id that cannot be a property name is drawn in the neutral colour.
const dimCss = (id) => (/^[A-Za-z][A-Za-z0-9_-]*$/.test(id || "") ? `var(--dim-${id}, var(--untouched))` : "var(--untouched)");
const dimLabel = new Map(M.vocabulary.dimensions.map((d) => [d.id, d.label]));
const kindGlyph = new Map(M.vocabulary.componentKinds.map((k) => [k.id, k.glyph]));
const links = (M.derived.repo && M.derived.repo.links) || {};
const headSha = M.derived.repo && M.derived.repo.head;

// ───────────────────────── state ─────────────────────────
const S = { sel: null, flow: null, step: 0, dtab: "overview", mdSource: false, wrap: false, tab: "questions", dimsOff: new Set(), statusOff: new Set(), onlyOpen: false, q: "", zoom: 1, menu: false, settings: false };

// ───────────────────────── header ─────────────────────────
function renderHeader() {
  $("#title").textContent = M.feature.title;
  const bits = [M.feature.status, M.feature.spec && M.feature.spec.tool && `spec: ${M.feature.spec.tool}`];
  if (headSha) bits.push(`code @ ${headSha.slice(0, 8)}`);
  if (M.derived.generatedAt) bits.push(`derived ${fmtDate(M.derived.generatedAt)}`);
  $("#meta").textContent = bits.filter(Boolean).join("  ·  ");
  $("#meta").title = M.feature.summary || "";
}

// ───────────────────────── graph ─────────────────────────
const BG = window.MapoBadges; // what the marks mean (viewer/badges.cjs)
const SC = window.MapoScene; // geometry of the graph (viewer/scene.cjs): pure, knows nothing about colours
const { W, H, LANE_PAD, edgePath } = SC;
let pos = new Map();
let SVG_W = 0, SVG_H = 0;
let sceneNow = null;
const laneEls = [];          // { rect, title } per lane, in scene order
const zoomListeners = [];    // the graph styles ask to be told when the drawing's size changes
const nodeEls = new Map();
const edgeEls = [];
let flowG = null;

function renderGraph() {
  const scene = SC.buildScene(M.components, M.groups);
  const lanes = scene.lanes;
  pos = scene.nodes;
  sceneNow = scene;
  SVG_W = scene.width;
  SVG_H = scene.height;
  const svg = $("#graph");
  svg.replaceChildren();
  svg.setAttribute("viewBox", `0 0 ${SVG_W} ${SVG_H}`);

  const defs = s("defs");
  const usedDims = new Set(M.edges.map((e) => e.dimension));
  for (const d of usedDims) {
    defs.append(s("marker", { id: `ar-${d}`, markerWidth: 8, markerHeight: 8, refX: 7, refY: 4, orient: "auto", markerUnits: "userSpaceOnUse" },
      s("path", { d: "M0,0 L8,4 L0,8 z", fill: dimCss(d) })));
  }
  svg.append(defs);

  laneEls.length = 0;
  for (const l of lanes) {
    const rect = s("rect", { class: "lane-bg", x: l.x, y: 4, width: W + LANE_PAD * 2, height: SVG_H - 12, rx: 10 });
    const title = s("text", { class: "lane-title", x: l.x + LANE_PAD, y: 28 }, l.label);
    svg.append(rect, title);
    laneEls.push({ rect, title });
  }

  const gEdges = s("g");
  for (const e of M.edges) {
    if (!comp.has(e.from) || !comp.has(e.to)) continue;
    const a = pos.get(e.from), b = pos.get(e.to);
    const planned = !isBuilt(comp.get(e.from)) || !isBuilt(comp.get(e.to));
    const p = s("path", {
      class: "edge" + (planned ? " planned" : ""), d: edgePath(a, b), stroke: dimCss(e.dimension), "marker-end": `url(#ar-${e.dimension})`,
    }, s("title", {}, `${e.from} —${e.type}→ ${e.to}${e.note ? `\n${e.note}` : ""}${e.known ? "" : "\n(edge type not in vocabulary)"}`));
    gEdges.append(p);
    edgeEls.push({ el: p, e });
  }
  svg.append(gEdges);
  defs.append(s("marker", { id: "ar-flow", markerWidth: 9, markerHeight: 9, refX: 8, refY: 4.5, orient: "auto", markerUnits: "userSpaceOnUse" },
    s("path", { d: "M0,0 L9,4.5 L0,9 z", style: "fill: var(--accent)" })));
  flowG = s("g");
  svg.append(flowG);

  const gNodes = s("g");
  for (const c of M.components) {
    const p = pos.get(c.id);
    const actual = c.derived.actual;
    const dmk = BG.driftMark(c.drift);
    const g = s("g", { class: "node" + (UNBUILT.has(actual) ? " unbuilt" : ""), transform: `translate(${p.x},${p.y})`, tabindex: 0, role: "button", "aria-label": `${c.name}, ${STATUS_LABEL[actual] || actual}${dmk ? `, ${dmk.label}` : ""}` });
    g.append(s("rect", { class: "box", width: W, height: H, rx: 8 }));
    g.append(s("rect", { class: "stripe", x: 0, y: 0, width: 5, height: H, rx: 2, fill: statusVar(actual) }));
    g.append(s("text", { class: "glyph", x: 15, y: 23 }, kindGlyph.get(c.kind) || "•"));
    const nb = (openQ(c.id).length ? 1 : 0) + (openR(c.id).length ? 1 : 0);
    g.append(s("text", { class: "name", x: 30, y: 23 }, trunc(c.name, nb ? 17 : 24)));
    g.append(s("text", { class: "sub", x: 30, y: 41 }, trunc(`${c.kind || "component"} · ${STATUS_LABEL[actual] || actual}`, 34)));
    g.append(s("title", {}, `${c.name}\n${c.path || "(no code yet)"}`));

    // top right: what is open on it, as shapes that differ without colour (a bubble for questions, a triangle for risks)
    let bx = W - 8;
    const flag = (kind, n, label) => {
      if (!n) return;
      const w = 18 + String(n).length * 7;
      bx -= w;
      const m = s("g", { class: `mk ${kind}`, transform: `translate(${bx},7)` });
      m.append(s("path", { class: "mk-shape", d: BG.SHAPES[kind].d }));
      m.append(s("text", { class: "mk-glyph", x: BG.SHAPES[kind].gx, y: BG.SHAPES[kind].gy }, BG.SHAPES[kind].glyph));
      m.append(s("text", { class: "mk-n", x: 17, y: 11 }, String(n)));
      m.append(s("title", {}, `${n} open ${label}${n === 1 ? "" : "s"}`));
      g.append(m);
      bx -= 6;
    };
    flag("question", openQ(c.id).length, "question");
    flag("risk", openR(c.id).length, "risk");

    // bottom row: how much of it the feature wrote, whether a requirement it serves has a test, and where it differs from the design
    if (isBuilt(c)) {
      const size = BG.sizeOf(BG.changeLines(c.derived));
      if (size.level) {
        const sg = s("g", { class: "sz" });
        for (let i = 0; i < 3; i++) sg.append(s("circle", { class: i < size.level ? "on" : "", cx: 34 + i * 9, cy: 56, r: 2.8 }));
        sg.append(s("title", {}, `The feature wrote about ${size.lines} line${size.lines === 1 ? "" : "s"} here (${size.word} change)`));
        g.append(sg);
      }
      const t = testState.get(c.id);
      if (t) {
        const tg = s("g", { class: `tm ${t.state}`, transform: "translate(66,56)" });
        tg.append(t.state === "covered" ? s("text", { class: "tick", x: 0, y: 4 }, "✓") : s("circle", { class: "notest", cx: 3, cy: 0, r: 3.2 }));
        tg.append(s("title", {}, t.state === "covered" ? `Linked test for ${t.covered.join(", ")}` : `No linked test for ${t.uncovered.join(", ")}`));
        g.append(tg);
      }
    }
    const dm = BG.driftMark(c.drift);
    if (dm) {
      const dg = s("g", { class: `dm ${dm.tone}`, transform: `translate(${W - 16},54)` });
      dg.append(s("circle", { r: 7.5 }));
      dg.append(s("text", { class: "dm-g", x: 0, y: 4 }, dm.glyph));
      dg.append(s("title", {}, `${dm.label}: planned ${c.planned || "?"}, git shows ${STATUS_LABEL[actual] || actual}`));
      g.append(dg);
    }

    g.addEventListener("click", () => select("component", c.id));
    g.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); select("component", c.id); } });
    gNodes.append(g);
    nodeEls.set(c.id, g);
  }
  svg.append(gNodes);
  setZoom(1);
}

function setZoom(z) {
  S.zoom = Math.max(0.35, Math.min(2, z));
  const svg = $("#graph");
  svg.setAttribute("width", Math.round(SVG_W * S.zoom));
  svg.setAttribute("height", Math.round(SVG_H * S.zoom));
  for (const f of zoomListeners) f();
}
function fit() {
  const c = $("#canvas");
  // never fit below 0.72: smaller text is unreadable, so the canvas scrolls instead
  setZoom(Math.max(0.72, Math.min((c.clientWidth - 8) / SVG_W, (c.clientHeight - 8) / SVG_H, 1.2)));
}

// ───────────────────────── toolbar / legend ─────────────────────────
function renderToolbar() {
  const present = [...new Set(M.components.map((c) => c.derived.actual))].filter((a) => STATUS_LABEL[a]);
  const order = ["new", "modified", "deleted", "untouched", "unbuilt", "missing"];
  $("#statusChips").replaceChildren(...order.filter((a) => present.includes(a)).map((a) => {
    const b = h("button", { class: "chip", "aria-pressed": "true", title: "Show/hide by actual status" },
      h("span", { class: "dot", style: `background:${statusVar(a)}` }), STATUS_LABEL[a]);
    b.addEventListener("click", () => {
      S.statusOff.has(a) ? S.statusOff.delete(a) : S.statusOff.add(a);
      b.setAttribute("aria-pressed", String(!S.statusOff.has(a)));
      applyState();
    });
    return b;
  }));
  $("#search").addEventListener("input", (e) => { S.q = e.target.value.trim().toLowerCase(); applyState(); });
  $("#onlyOpen").addEventListener("change", (e) => { S.onlyOpen = e.target.checked; applyState(); });
  $("#zoomIn").addEventListener("click", () => setZoom(S.zoom + 0.15));
  $("#zoomOut").addEventListener("click", () => setZoom(S.zoom - 0.15));
  $("#zoomFit").addEventListener("click", fit);

  const dims = [...new Set(M.edges.filter((e) => comp.has(e.from) && comp.has(e.to)).map((e) => e.dimension))];
  $("#legend").replaceChildren(h("span", { text: "Edges:" }), ...dims.map((d) => {
    const cb = h("input", { type: "checkbox", checked: true });
    cb.addEventListener("change", () => { cb.checked ? S.dimsOff.delete(d) : S.dimsOff.add(d); applyState(); });
    const item = h("label", {}, cb, h("span", { class: "swatch", style: `background:${dimCss(d)}` }), dimLabel.get(d) || d);
    item.style.setProperty("--c", dimCss(d));      // the checkbox, the tick and the border take the colour of what the item switches
    return item;
  }), h("span", { class: "note", text: "dashed = planned, not built" }));
}

// ───────────────────────── selection / highlighting ─────────────────────────
function highlightSets() {
  const sel = new Set(), ring = new Set(), edgeIds = new Set();
  const cur = S.sel;
  if (!cur) return { sel, ring, any: false };
  const add = (set, ids) => ids.forEach((i) => compsOf(i).forEach((c) => set.add(c)));
  const e = edgesFor(cur.id);
  switch (cur.type) {
    case "component": sel.add(cur.id); [...e.out, ...e.in].forEach((x) => { ring.add(x.from); ring.add(x.to); }); break;
    case "question": case "risk": add(ring, (qs.get(cur.id) || rks.get(cur.id)).affects || []); break;
    case "requirement": add(ring, [...(reqs.get(cur.id).satisfiedBy || []), ...(reqs.get(cur.id).verifiedBy || [])]); break;
    case "decision": {
      const d = decs.get(cur.id);
      for (const qid of d.resolves || []) add(ring, qs.get(qid) ? qs.get(qid).affects || [] : []);
      for (const q of M.questions) if (q.resolvedBy === d.id) add(ring, q.affects || []);
      break;
    }
    case "flow": add(ring, flows.get(cur.id).steps.map((st) => st.component)); break;
    case "commit": add(ring, M.components.filter((c) => (c.derived.featureCommits || []).includes(cur.id)).map((c) => c.id)); break;
    case "step": {
      const f = flows.get(S.flow);
      add(ring, f.steps.map((st) => st.component));
      sel.add(stepComp.get(cur.id));
      break;
    }
  }
  sel.forEach((c) => ring.delete(c));
  return { sel, ring, any: true, edgeIds };
}

function matchesFilter(c) {
  if (S.statusOff.has(c.derived.actual)) return false;
  if (S.onlyOpen && openQ(c.id).length === 0) return false;
  if (S.q) {
    const hay = `${c.id} ${c.name} ${c.path || ""} ${c.symbol || ""} ${c.role || ""}`.toLowerCase();
    if (!hay.includes(S.q)) return false;
  }
  return true;
}

const stateListeners = [];   // the graph styles ask to be told when the highlight or a filter changes
function applyState() {
  const hl = highlightSets();
  const flow = S.flow ? flows.get(S.flow) : null;
  const stepNums = new Map();
  if (flow) flow.steps.forEach((st, i) => { const a = stepNums.get(st.component) || []; a.push(i + 1); stepNums.set(st.component, a); });

  for (const c of M.components) {
    const el = nodeEls.get(c.id);
    el.classList.toggle("sel", hl.sel.has(c.id));
    el.classList.toggle("ring", hl.ring.has(c.id) && S.sel && S.sel.type !== "component");
    const dimmed = !matchesFilter(c) || (hl.any && !hl.sel.has(c.id) && !hl.ring.has(c.id));
    el.classList.toggle("dim", dimmed);
    el.querySelectorAll(".step, .step-tx").forEach((n) => n.remove());
    const nums = stepNums.get(c.id);
    if (nums) {
      const label = nums.join("·");
      const r = Math.max(10, 4 + label.length * 4);
      el.append(s("circle", { class: "step", cx: W - 14, cy: H - 4, r }));
      el.append(s("text", { class: "step-tx", x: W - 14, y: H - 0.5, "text-anchor": "middle" }, label));
    }
  }
  for (const { el, e } of edgeEls) {
    const off = S.dimsOff.has(e.dimension);
    el.classList.toggle("off", off);
    const touches = hl.any && S.sel.type === "component" && (e.from === S.sel.id || e.to === S.sel.id);
    el.classList.toggle("hl", !!touches);
    el.classList.toggle("dim", hl.any && !touches);
  }
  flowG.replaceChildren();
  if (flow) {
    flow.steps.forEach((st, i) => {
      const prev = flow.steps[i - 1];
      if (!prev || prev.component === st.component) return;
      const cur = i === S.step;
      flowG.append(s("path", {
        d: edgePath(pos.get(prev.component), pos.get(st.component)), fill: "none", "marker-end": "url(#ar-flow)",
        style: `stroke: var(--accent); stroke-width: ${cur ? 3.4 : 1.8}; opacity: ${cur ? 1 : 0.55}`, "stroke-dasharray": cur ? null : "6 4",
      }));
    });
  }
  document.getElementById("app").classList.toggle("has-sel", !!S.sel);
  renderFlowbar();
  renderTabs();
  for (const f of stateListeners) f();
}

function select(type, id, opts = {}) {
  if (!type) { S.sel = null; S.flow = null; }
  else {
    if (type === "flow") { S.flow = id; S.step = -1; }
    if (type === "step") { S.flow = id.split(".")[0]; S.step = flows.get(S.flow).steps.findIndex((st) => `${S.flow}.${st.id}` === id); }
    if (type !== "flow" && type !== "step") S.flow = opts.keepFlow ? S.flow : null;
    if (type === "component" && !(S.sel && S.sel.type === "component" && S.sel.id === id)) S.dtab = "overview";
    if (opts.dtab) S.dtab = opts.dtab;
    S.sel = { type, id, comp: opts.comp };
  }
  if (!opts.restore) record(); // going back or forward restores a stop; it is not a new one
  applyState();
  renderDetail();
  if (type === "component" || type === "step") scrollToNode(type === "step" ? stepComp.get(id) : id);
}
function scrollToNode(id) {
  const p = pos.get(id), c = $("#canvas");
  if (!p) return;
  const x = (p.x + W / 2) * S.zoom, y = (p.y + H / 2) * S.zoom;
  c.scrollTo({ left: Math.max(0, x - c.clientWidth / 2), top: Math.max(0, y - c.clientHeight / 2), behavior: "smooth" });
}
function jump(id) { const t = kindOf(id); if (t) select(t, id); }

// ───────────────────────── sidebar ─────────────────────────
function driftBuckets() {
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

const TABS = [
  ["questions", "Questions", () => M.counts.questionsOpen],
  ["risks", "Risks", () => M.counts.risksOpen],
  ["spec", "Spec", () => M.requirements.length],
  ["flows", "Flows", () => M.flows.length],
  ["commits", "Commits", () => (M.derived.commits || []).length],
  ["drift", "Drift", () => { const b = driftBuckets(); return b.notBuilt.length + b.unplanned.length + b.mismatch.length + b.unmapped.length + b.stale.length + b.broken.length; }],
];

function renderTabs() {
  $("#tabs").replaceChildren(...TABS.map(([id, label, n]) => h("button", {
    role: "tab", "aria-selected": String(S.tab === id), onclick: () => { S.tab = id; renderTabs(); },
  }, label, h("span", { class: "n", text: `(${n()})` }))));
  const panel = $("#tabpanel");
  const keepScroll = panel.scrollTop;
  panel.replaceChildren(...({ questions: tabQuestions, risks: tabRisks, spec: tabSpec, flows: tabFlows, commits: tabCommits, drift: tabDrift }[S.tab])());
  panel.scrollTop = keepScroll;
}

const isCur = (type, id) => !!(S.sel && S.sel.type === type && S.sel.id === id);
function card(type, id, head, text, extra, label) {
  return h("button", { class: "card", "aria-current": String(isCur(type, id)), onclick: () => select(type, id) },
    h("div", { class: "row" }, h("span", { class: "id", text: label || id }), head), h("div", { class: "txt" }, text), extra);
}

function tabQuestions() {
  const order = { open: 0, deferred: 1, resolved: 2 };
  const list = [...M.questions].sort((a, b) => order[a.status || "open"] - order[b.status || "open"]);
  const out = [];
  let last = null;
  for (const q of list) {
    const st = q.status || "open";
    const grp = st === "resolved" ? "Resolved" : "Open";
    if (grp !== last) { out.push(h("div", { class: "sect", text: grp })); last = grp; }
    out.push(card("question", q.id, h("span", { class: `tag ${st}`, text: st }), trunc(q.text, 150),
      h("div", { class: "note", text: `touches ${(q.affects || []).length} item(s)` })));
  }
  return out.length ? out : [h("div", { class: "empty", text: "No questions recorded." })];
}
function tabRisks() {
  const sev = { high: 0, medium: 1, low: 2 }, st = { open: 0, mitigated: 1, accepted: 2 };
  const list = [...M.risks].sort((a, b) => (st[a.status || "open"] - st[b.status || "open"]) || (sev[a.severity || "low"] - sev[b.severity || "low"]));
  return list.length ? list.map((r) => card("risk", r.id, h("span", {}, h("span", { class: `tag ${r.severity || "low"}`, text: r.severity || "low" }), " ", h("span", { class: `tag ${r.status || "open"}`, text: r.status || "open" })), trunc(r.text, 150))) : [h("div", { class: "empty", text: "No risks recorded." })];
}
function tabSpec() {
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
function tabDrift() {
  const b = driftBuckets();
  const out = [h("div", { class: "note", text: "Differences between the design (planned) and git (actual)." })];
  const compList = (title, list, hint) => {
    out.push(h("div", { class: "sect", text: `${title} (${list.length})` }));
    if (hint) out.push(h("div", { class: "note", text: hint }));
    if (!list.length) out.push(h("div", { class: "empty", text: "None." }));
    for (const c of list) out.push(card("component", c.id, h("span", { class: "tag", text: `${c.planned || "?"} → ${STATUS_LABEL[c.derived.actual] || c.derived.actual}` }), c.name));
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

// ───────────────────────── flow bar ─────────────────────────
function stepFlow(d) {
  const f = flows.get(S.flow);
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

// ───────────────────────── detail panel ─────────────────────────
function chip(id, cls) {
  const t = kindOf(id);
  const label = t === "step" ? id : id;
  return h("button", { class: `link ${cls || (t === "question" ? "q" : t === "risk" ? "r" : "")}`, title: t || "unknown", onclick: () => jump(id) }, label);
}
function chips(ids, cls) { return ids && ids.length ? h("div", { class: "chiprow" }, ids.map((i) => chip(i, cls))) : h("div", { class: "note", text: "none" }); }

// ───────────────────────── spec excerpts: markdown and code ─────────────────────────
function inlineNodes(nodes) {
  return nodes.map((n) => {
    if (n.t === "text") return n.v;
    if (n.t === "code") return h("code", { class: "md-ic", text: n.v });
    if (n.t === "b") return h("strong", {}, ...inlineNodes(n.c));
    if (n.t === "i") return h("em", {}, ...inlineNodes(n.c));
    if (n.t === "del") return h("del", {}, ...inlineNodes(n.c));
    if (n.t === "a") {
      const href = MDP.safeHref(n.href);
      return href ? h("a", { href, target: "_blank", rel: "noopener noreferrer" }, ...inlineNodes(n.c))
        : h("span", { class: "md-dead", title: `link not followed: ${n.href}` }, ...inlineNodes(n.c));
    }
    return null;
  });
}

function codeBlock(text, lang) {
  const id = HL && lang ? HL.langOf("x." + lang) : null;
  const lines = text.split("\n");
  const toks = id ? HL.highlight(lines, id) : null;
  return h("pre", { class: "md-code" }, ...lines.flatMap((l, i) => [...(toks && toks[i].length ? spans(toks[i]) : [l]), i < lines.length - 1 ? "\n" : ""]));
}

function blockNodes(blocks) {
  return blocks.map((b) => {
    switch (b.t) {
      case "h": return h("div", { class: `md-h md-h${b.level}`, role: "heading", "aria-level": String(Math.min(6, b.level + 2)) }, ...inlineNodes(b.c));
      case "p": return h("p", {}, ...inlineNodes(b.c));
      case "code": return codeBlock(b.text, b.lang);
      case "hr": return h("hr");
      case "quote": return h("blockquote", {}, ...blockNodes(b.c));
      case "ul": case "ol":
        return h(b.t, {}, ...b.items.map((it) => h("li", { class: it.checked === null ? null : "task" },
          it.checked === null ? null : h("input", { type: "checkbox", disabled: true, checked: it.checked, "aria-label": it.checked ? "done" : "open" }), ...blockNodes(it.c))));
      case "table": return h("table", { class: "md-table" }, h("thead", {}, h("tr", {}, ...b.head.map((c) => h("th", {}, ...inlineNodes(c))))),
        h("tbody", {}, ...b.rows.map((r) => h("tr", {}, ...r.map((c) => h("td", {}, ...inlineNodes(c)))))));
      default: return null;
    }
  });
}

/** A spec excerpt: markdown files are formatted, source files highlighted, anything else shown as it is. */
function excerptContent(r) {
  const ext = ((r.file || r.doc || "").match(/\.([A-Za-z0-9]+)$/) || [])[1] || "";
  const tail = r.truncated ? [h("div", { class: "note", text: "…" })] : [];
  if (MDP && /^(md|markdown|mdx)$/i.test(ext)) return [h("div", { class: "md" }, ...blockNodes(MDP.parse(r.excerpt))), ...tail];
  if (HL && HL.langOf(r.file || r.doc)) return [codeBlock(r.excerpt, ext), ...tail];
  return [h("pre", { class: "md-raw", text: r.excerpt }), ...tail];
}

function excerptView(r) {
  const body = h("div", { class: `excerpt rendered${r.stale ? " stale" : ""}` });
  let raw = false;
  const show = () => body.replaceChildren(...(raw ? [h("pre", { class: "md-raw", text: r.excerpt + (r.truncated ? "\n…" : "") })] : excerptContent(r)));
  const btn = h("button", { class: "link md-toggle", title: "Switch between formatted and raw text", onclick: () => { raw = !raw; btn.textContent = raw ? "formatted" : "raw"; show(); } }, "raw");
  show();
  return h("div", {}, h("div", { class: "md-bar" }, btn), body);
}

function refBlocks(ownerKey, refs, openFirst) {
  if (!refs || !refs.length) return null;
  return refs.map((_, i) => {
    const r = (M.derived.refs || {})[`${ownerKey}#${i}`];
    if (!r) return h("div", { class: "note", text: `${refs[i].doc} — run "mapo refresh" to resolve` });
    const loc = r.line ? `${r.file}:${r.line}` : r.file;
    const url = !r.external && links.blob && headSha ? fill(links.blob, { sha: headSha, path: r.file, line: r.line || 1 }) : null;
    const tags = [r.stale && h("span", { class: "tag warn", text: "changed since pinned" }), r.status === "fallback" && h("span", { class: "tag warn", text: `matched by ${r.how}` }), r.status === "broken" && h("span", { class: "tag bad", text: r.reason || "broken" })];
    return h("details", { open: openFirst && i === 0 }, h("summary", {}, r.label || r.doc, " ", tags),
      h("div", { class: "note" }, url ? h("a", { href: url, target: "_blank", rel: "noopener", text: loc }) : loc),
      r.excerpt ? excerptView(r) : null);
  });
}

// the chips under a component's name: what git shows against what the design said, how much of it the feature wrote, whether it has a test
const TONE_COLOR = { q: "var(--q)", warn: "var(--warn)", risk: "var(--risk)", muted: "var(--muted)" };
function statusChip(c) {
  const st = BG.statusLine({ planned: c.planned, actual: c.derived.actual, drift: c.drift, deferred: c.deferred });
  const color = st.tone === "plan" ? statusVar(c.derived.actual) : TONE_COLOR[st.tone];
  return h("span", { class: "tag status", style: `color:${color};border-color:${color}`, title: st.detail, text: st.text });
}
function sizeChip(c) {
  if (!isBuilt(c)) return null;
  const size = BG.sizeOf(BG.changeLines(c.derived));
  if (!size.level) return null;
  return h("span", { class: "tag size", title: `The feature wrote about ${size.lines} line${size.lines === 1 ? "" : "s"} here` },
    h("span", { class: "dots", "aria-hidden": "true", text: "●".repeat(size.level) + "○".repeat(3 - size.level) }), ` ${size.word} change`);
}
function testChip(c) {
  const t = testState.get(c.id);
  if (!t) return null;
  return t.state === "covered"
    ? h("span", { class: "tag ok", title: `Linked tests for ${t.covered.join(", ")}`, text: "✓ has a linked test" })
    : h("span", { class: "tag warn", title: `No linked test for ${t.uncovered.join(", ")}`, text: "○ no linked test" });
}

function componentOverview(c) {
  const d = c.derived;
  const e = edgesFor(c.id);
  const edgeLines = (list, dir) => list.filter((x) => comp.has(dir === "out" ? x.to : x.from)).map((x) => {
    const other = dir === "out" ? x.to : x.from;
    return h("div", { class: "edgeline" }, dir === "in" ? chip(other) : null,
      h("span", { class: "edgetype", style: `background:${dimCss(x.dimension)}`, text: `${dir === "in" ? "→ " : ""}${x.type}${dir === "out" ? " →" : ""}` }),
      dir === "out" ? chip(other) : null, x.note ? h("span", { class: "note", text: x.note }) : null);
  });
  const reqSat = M.requirements.filter((r) => (r.satisfiedBy || []).includes(c.id)).map((r) => r.id);
  const reqVer = M.requirements.filter((r) => (r.verifiedBy || []).includes(c.id)).map((r) => r.id);
  const inFlows = M.flows.filter((f) => f.steps.some((st) => st.component === c.id)).map((f) => f.id);
  const qsHere = affecting(M.questions, c.id), rsHere = affecting(M.risks, c.id);
  const mitigates = M.risks.filter((r) => (r.mitigatedBy || []).includes(c.id)).map((r) => r.id);
  const codeUrl = c.path && links.blob && headSha ? fill(links.blob, { sha: headSha, path: c.path, line: (d.region && d.region.start) || 1 }) : null;
  const loc = c.path ? `${c.path}${d.region ? `:${d.region.start}-${d.region.end}` : ""}` : null;

  const head = [
    h("h2", {}, h("span", { class: "kglyph", title: c.kind || "component", "aria-hidden": "true", text: kindGlyph.get(c.kind) || "•" }), c.name),
    h("div", { class: "chiprow" }, statusChip(c), sizeChip(c), testChip(c)),
    h("p", { class: "lede", text: c.role || "" }),
    loc ? h("div", { class: "path" }, h("span", { class: "kindword", text: `${c.kind || "component"} · ` }), codeUrl ? h("a", { href: codeUrl, target: "_blank", rel: "noopener", text: loc }) : loc) : h("div", { class: "note", text: `${c.kind || "component"} · no code yet: this is a planned component.` }),
    d.add != null && d.exists ? h("dl", { class: "kv" }, h("dt", { text: "In feature" }), h("dd", { text: `+${d.add} / −${d.del} lines (file), ${(d.featureCommits || []).length} commit(s)` })) :
      (d.featureCommits ? h("dl", { class: "kv" }, h("dt", { text: "In feature" }), h("dd", { text: `${d.featureCommits.length} commit(s) touching this ${d.region ? "region" : "file"}` })) : null),
    c.note ? h("p", { class: "note", text: c.note }) : null,
  ];
  const body = [
    h("h3", { text: "Spec" }), refBlocks(c.id, c.refs, true) || h("div", { class: "note", text: "No spec reference." }),
    h("h3", { text: "Requirements" }),
    h("dl", { class: "kv" }, h("dt", { text: "implements" }), h("dd", {}, chips(reqSat)), h("dt", { text: "verifies" }), h("dd", {}, chips(reqVer))),
    h("h3", { text: `Open questions & risks (${qsHere.length + rsHere.length})` }),
    h("div", { class: "chiprow" }, qsHere.map((q) => chip(q.id, "q")), [...new Set([...rsHere.map((r) => r.id), ...mitigates])].map((r) => chip(r, "r"))),
    inFlows.length ? [h("h3", { text: "Appears in flows" }), chips(inFlows)] : null,
    h("h3", { text: "Relationships" }),
    h("div", {}, edgeLines(e.out, "out"), edgeLines(e.in, "in"), (!e.out.length && !e.in.length) ? h("div", { class: "note", text: "none recorded" }) : null),
  ];
  return { head, body };
}

function detailComponent(c) {
  const { head, body } = componentOverview(c);
  if (!c.path) return [...head, ...body];
  const d = c.derived;
  const bar = h("div", { class: "dtabs", role: "tablist" }, [["overview", "Overview"], ["code", "Code"], ["history", `History (${d.historyTotal ?? 0})`]].map(([id, label]) =>
    h("button", { role: "tab", "aria-selected": String(S.dtab === id), onclick: () => { S.dtab = id; record(); renderDetail(); } }, label)));
  return [...head, bar, ...(S.dtab === "code" ? codeView(c) : S.dtab === "history" ? historyView(c) : body)];
}

// ───────────────────────── diffs, code, commits ─────────────────────────
const localTag = (pushed) => (pushed === false ? h("span", { class: "tag warn", title: "Not reachable from any remote-tracking branch", text: "local only" }) : null);

/** Token arrays -> span nodes (plain text stays a text node). */
const spans = (tokens) => tokens.map(([t, s]) => (t ? h("span", { class: `tk-${t}`, text: s }) : s));

/**
 * Unified diff text, coloured by line kind. With a path of a known language the code part of each line is
 * also syntax highlighted; old and new side keep separate tokenizer state so a removed line cannot
 * leave the added lines inside a comment.
 */
function diffView(text, omitted, path) {
  if (!text) return h("div", { class: "note", text: "No diff available." });
  const box = h("div", { class: "diff", role: "region", "aria-label": "diff" });
  const lang = HL && path ? HL.langOf(path) : null;
  let stOld = lang ? HL.createState() : null, stNew = lang ? HL.createState() : null;
  for (const line of text.split("\n")) {
    const kind = line.startsWith("@@") ? "hunk" : line.startsWith("+") ? "add" : line.startsWith("-") ? "del" : "ctx";
    if (kind === "hunk") { if (lang) { stOld = HL.createState(); stNew = HL.createState(); } box.append(h("div", { class: "dl hunk", text: line })); continue; }
    if (!lang || line.startsWith("\\")) { box.append(h("div", { class: `dl ${kind}`, text: line || " " })); continue; }
    const code = line.slice(1);
    let toks;
    if (kind === "add") toks = HL.tokenizeLine(code, lang, stNew);
    else if (kind === "del") toks = HL.tokenizeLine(code, lang, stOld);
    else { toks = HL.tokenizeLine(code, lang, stNew); HL.tokenizeLine(code, lang, stOld); }
    box.append(h("div", { class: `dl ${kind}` }, line.slice(0, 1) || " ", ...spans(toks)));
  }
  if (omitted) box.append(h("div", { class: "dl more", text: `… ${omitted} more line(s) not embedded (raise maxDiffLinesPerFile / maxHistoryDiffLines in config.json)` }));
  return box;
}

const isMarkdownPath = (p) => /\.(md|markdown|mdx)$/i.test(p || "");

/** A markdown file as a document; blocks containing lines last changed by the feature get the accent bar (opens the newest such commit). */
function markdownCode(c, src) {
  const blame = src.blame || [];
  const wrap = h("div", { class: "md mdview", role: "region", "aria-label": "formatted document" });
  for (const b of MDP.parse(src.lines.join("\n"))) {
    let newest = null;
    for (let i = b.line; i < b.end; i++) {
      const sh = blame.length ? src.shas[blame[i]] : null;
      if (sh && sh.inFeature && (!newest || sh.date > newest.date)) newest = sh;
    }
    const mark = newest
      ? h("button", { class: "mark feat", title: `${newest.short} ${newest.subject}\n${fmtDate(newest.date)} · ${newest.author}`, "aria-label": `Changed by ${newest.short}: ${newest.subject}`, onclick: () => select("commit", newest.sha, { comp: c.id }) })
      : h("span", { class: "mark" });
    wrap.append(h("div", { class: `mdb${newest ? " feat" : ""}` }, mark, h("div", { class: "mdb-body" }, ...blockNodes([b]))));
  }
  return wrap;
}

function codeView(c) {
  const src = c.derived.source;
  if (!src) return [h("div", { class: "note", text: c.path ? "No source embedded — run \"mapo refresh\"." : "No code yet — this is a planned component." })];
  const canFormat = !!MDP && isMarkdownPath(c.path);
  if (canFormat && !S.mdSource) {
    const toggle = h("button", { class: "link md-toggle", title: "Switch between the formatted document and the line-by-line source", onclick: () => { S.mdSource = true; renderDetail(); } }, "source");
    return [
      h("div", { class: "note", text: `${c.path} · lines ${src.start}–${src.shown}${src.truncated ? ` of ${src.start + src.total - 1} (cut: maxSourceLines)` : ""} · at ${(headSha || "").slice(0, 8)}` }),
      (src.blame || []).length ? h("div", { class: "note" }, h("span", { class: "legend-mark" }), " blocks changed by this feature's commits (click to open the commit)") : null,
      h("div", { class: "md-bar" }, toggle),
      markdownCode(c, src),
    ];
  }
  const blame = src.blame || [];
  const wrap = h("div", { class: "code", role: "region", "aria-label": "source" });
  const lang = HL ? HL.langOf(c.path) : null;
  const toks = lang ? HL.highlight(src.lines, lang) : null;
  src.lines.forEach((text, i) => {
    const sh = blame.length ? src.shas[blame[i]] : null;
    const feat = !!(sh && sh.inFeature);
    const mark = feat
      ? h("button", { class: "mark feat", title: `${sh.short} ${sh.subject}\n${fmtDate(sh.date)} · ${sh.author}`, "aria-label": `Changed by ${sh.short}: ${sh.subject}`, onclick: () => select("commit", sh.sha, { comp: c.id }) })
      : h("span", { class: "mark", title: sh ? `${sh.short} ${sh.subject}\n${fmtDate(sh.date)} · ${sh.author}` : "" });
    wrap.append(h("div", { class: `cl${feat ? " feat" : ""}` }, h("span", { class: "ln", text: String(src.start + i) }), mark, h("span", { class: "tx" }, ...(toks && toks[i].length ? spans(toks[i]) : [text || " "]))));
  });

  const counts = new Map();
  blame.forEach((i) => counts.set(i, (counts.get(i) || 0) + 1));
  const rows = [...counts.entries()].sort((a, b) => (src.shas[b[0]].inFeature - src.shas[a[0]].inFeature) || b[1] - a[1]).slice(0, 8).map(([i, n]) => {
    const sh = src.shas[i];
    return h("div", { class: "edgeline" },
      h("button", { class: "link", onclick: () => (commitsBySha.has(sh.sha) ? select("commit", sh.sha, { comp: c.id }) : null), disabled: !commitsBySha.has(sh.sha) }, sh.short),
      h("span", { text: `${n} line(s) · ${sh.subject}` }), sh.inFeature ? h("span", { class: "tag ok", text: "this feature" }) : null, localTag(sh.pushed));
  });
  return [
    h("div", { class: "note", text: `${c.path} · lines ${src.start}–${src.shown}${src.truncated ? ` of ${src.start + src.total - 1} (cut: maxSourceLines)` : ""} · at ${(headSha || "").slice(0, 8)}` }),
    blame.length ? h("div", { class: "note" }, h("span", { class: "legend-mark" }), " lines last changed by this feature's commits (click to open the commit)") : null,
    canFormat ? h("div", { class: "md-bar" }, h("button", { class: "link md-toggle", title: "Switch between the formatted document and the line-by-line source", onclick: () => { S.mdSource = false; renderDetail(); } }, "formatted")) : null,
    wrap,
    rows.length ? [h("h3", { text: "Who last changed these lines" }), ...rows] : null,
  ];
}

function historyView(c) {
  const hist = c.derived.history || [];
  if (!hist.length) return [h("div", { class: "note", text: c.path ? "No history found." : "No code yet." })];
  const scope = c.derived.region ? `the diff shows only lines ${c.derived.region.start}–${c.derived.region.end} as they are at head` : "the diff shows this file only";
  const items = hist.map((k) => {
    const note = commitsBySha.has(k.sha) && commitsBySha.get(k.sha).note;
    return h("details", { class: `hist${k.inFeature ? "" : " other"}` },
      h("summary", {}, h("span", { class: "sha", text: k.short }), " ", k.subject, " ", k.inFeature ? h("span", { class: "tag ok", text: "this feature" }) : null, " ", localTag(k.pushed)),
      h("div", { class: "note", text: `${fmtDate(k.date)} · ${k.author}${note ? ` · ${note}` : ""}` }),
      commitsBySha.has(k.sha) ? h("button", { class: "link", onclick: () => select("commit", k.sha, { comp: c.id }) }, "open the whole commit") : null,
      diffView(k.diff, k.diffOmitted, c.path));
  });
  const more = c.derived.historyTotal > hist.length ? h("div", { class: "note", text: `…and ${c.derived.historyTotal - hist.length} older commit(s) not embedded` }) : null;
  return [h("div", { class: "note", text: `Newest first; ${scope}.` }), ...items, more];
}

function detailCommit(sha) {
  const k = commitsBySha.get(sha);
  if (!k) return [h("div", { class: "note", text: "Commit not embedded." })];
  const url = links.commit ? fill(links.commit, { sha: k.sha }) : null;
  const touched = M.components.filter((c) => (c.derived.featureCommits || []).includes(sha)).map((c) => c.id);
  const files = (k.patch || []).map((f) => h("details", { class: "hist", open: (k.patch || []).length <= 3 },
    h("summary", {}, h("span", { class: `tag ${f.status === "A" ? "ok" : f.status === "D" ? "bad" : ""}`, text: f.status }), " ", h("span", { class: "mono", text: f.path }), " ", h("span", { class: "note", text: `+${f.add} −${f.del}` })),
    f.ignored ? h("div", { class: "note", text: "Diff left out: path matches the ignore list in config.json." }) : diffView(f.diff, f.omitted, f.path),
    chipsRow(M.components.filter((c) => c.path === f.path).map((c) => c.id))));
  return [
    h("h2", { text: k.subject }),
    h("div", { class: "chiprow" }, h("span", { class: "tag", text: k.short }), h("span", { class: "tag", text: fmtDate(k.date) }), h("span", { class: "tag", text: k.author }),
      h("span", { class: "tag ok", text: "this feature" }), localTag(k.pushed), k.pushed === true ? h("span", { class: "tag", text: "pushed" }) : null),
    url ? h("p", { class: "note" }, h("a", { href: url, target: "_blank", rel: "noopener", text: "open on the hosting service" })) : null,
    k.note ? h("p", { class: "lede", text: k.note }) : null,
    k.body ? h("div", { class: "excerpt", text: k.body }) : null,
    h("h3", { text: `Files (${(k.patch || []).length})` }), ...files,
    h("h3", { text: "Components touched" }), chipsRow(touched),
  ];
}
function chipsRow(ids) { return ids.length ? h("div", { class: "chiprow" }, ids.map((i) => chip(i))) : h("div", { class: "note", text: "none mapped" }); }

function tabCommits() {
  const list = [...(M.derived.commits || [])].sort((a, b) => a.date.localeCompare(b.date));
  if (!list.length) return [h("div", { class: "empty", text: "No commits listed in feature.json." })];
  return [h("div", { class: "note", text: "The feature's commits, oldest first." }), ...list.map((k) =>
    card("commit", k.sha, h("span", {}, localTag(k.pushed), " ", h("span", { class: "tag", text: `${k.files.length} file(s)` })), k.subject,
      k.note ? h("div", { class: "note", text: k.note }) : null, k.short))];
}


function entityHead(title, tags, text) { return [h("h2", { text: title }), h("div", { class: "chiprow" }, tags), h("p", { class: "lede", text })]; }

function detailQuestion(q) {
  const dec = q.resolvedBy && decs.get(q.resolvedBy);
  return [
    ...entityHead(q.id, [h("span", { class: "tag question" }, "question"), h("span", { class: `tag ${q.status || "open"}`, text: q.status || "open" }), q.owner && h("span", { class: "tag", text: `owner: ${q.owner}` })], q.text),
    h("h3", { text: "Concerns" }), chips(q.affects),
    dec ? [h("h3", { text: "Resolved by" }), chips([dec.id]), h("p", { class: "note", text: dec.rationale || "" })] : null,
    h("h3", { text: "Spec" }), refBlocks(q.id, q.refs, true) || h("div", { class: "note", text: "No spec reference." }),
  ];
}
function detailRisk(r) {
  return [
    ...entityHead(r.id, [h("span", { class: `tag ${r.severity || "low"}`, text: r.severity || "low" }), h("span", { class: `tag ${r.status || "open"}`, text: r.status || "open" })], r.text),
    r.mitigation ? [h("h3", { text: "Mitigation" }), h("p", { text: r.mitigation })] : null,
    h("h3", { text: "Concerns" }), chips(r.affects),
    (r.mitigatedBy || []).length ? [h("h3", { text: "Mitigated by" }), chips(r.mitigatedBy)] : null,
    h("h3", { text: "Spec" }), refBlocks(r.id, r.refs, true) || h("div", { class: "note", text: "No spec reference." }),
  ];
}
function detailRequirement(r) {
  const cv = coverage(r);
  return [
    ...entityHead(r.id, [h("span", { class: `tag ${cv.cls}`, text: cv.label })], r.text),
    h("h3", { text: "Implemented by" }), chips(r.satisfiedBy), h("h3", { text: "Verified by" }), chips(r.verifiedBy),
    h("h3", { text: "Spec text" }), refBlocks(r.id, r.refs, true) || h("div", { class: "note", text: "No spec reference." }),
  ];
}
function detailDecision(d) {
  return [
    ...entityHead(d.id, [h("span", { class: "tag", text: "decision" }), d.date && h("span", { class: "tag", text: d.date })], d.text),
    h("h3", { text: "Why" }), h("p", { text: d.rationale || "—" }),
    (d.resolves || []).length ? [h("h3", { text: "Settles" }), chips(d.resolves)] : null,
    h("h3", { text: "Source" }), refBlocks(d.id, d.refs, true) || h("div", { class: "note", text: "No reference." }),
  ];
}
function detailFlow(f, stepIdx) {
  const out = [h("h2", { text: f.title }), f.summary ? h("p", { class: "lede", text: f.summary }) : null, h("h3", { text: "Steps" })];
  f.steps.forEach((st, i) => {
    const key = `${f.id}.${st.id}`;
    out.push(h("button", { class: "card", "aria-current": String(i === stepIdx), onclick: () => select("step", key) },
      h("div", { class: "row" }, h("span", { class: "id", text: `${i + 1}. ${comp.get(st.component)?.name || st.component}` }), st.data && h("span", { class: "tag", text: st.data })),
      h("div", { class: "txt", text: st.label })));
  });
  return out;
}

function renderDetail() {
  const el = $("#detail");
  const cur = S.sel;
  let kids;
  if (!cur) kids = [intro()];
  else if (cur.type === "component") kids = detailComponent(comp.get(cur.id));
  else if (cur.type === "question") kids = detailQuestion(qs.get(cur.id));
  else if (cur.type === "risk") kids = detailRisk(rks.get(cur.id));
  else if (cur.type === "requirement") kids = detailRequirement(reqs.get(cur.id));
  else if (cur.type === "decision") kids = detailDecision(decs.get(cur.id));
  else if (cur.type === "flow") kids = detailFlow(flows.get(cur.id), -1);
  else if (cur.type === "commit") kids = detailCommit(cur.id);
  else if (cur.type === "step") {
    const f = flows.get(S.flow), st = f.steps[S.step];
    kids = [h("div", { class: "note", text: `${f.title} — step ${S.step + 1}/${f.steps.length}` }), h("p", { class: "lede", text: st.label }), st.data ? h("div", { class: "chiprow" }, h("span", { class: "tag", text: `data: ${st.data}` })) : null,
      ...(st.refs && st.refs.length ? [h("h3", { text: "Spec" }), refBlocks(`${f.id}.${st.id}`, st.refs, true)] : []), h("hr"), ...detailComponent(comp.get(st.component))];
  }
  S.menu = false;
  kids.unshift(detailHead());
  el.classList.toggle("wrap", S.wrap);
  el.replaceChildren(...kids.flat(2).filter(Boolean));
  el.scrollTop = 0;
  wrapNote();
}

function intro() {
  const by = M.counts.byActual;
  const unplanned = (M.counts.byDrift.unplanned || 0) + (M.counts.byDrift["unplanned-change"] || 0);
  const row = (mark, n, text) => h("li", {}, mark, h("b", { text: n == null ? "" : n }), " ", text);
  const dot = (color) => h("span", { class: "dot", style: `background:${color}` });
  const svgIn = (w, h2, ...kids) => { const el = s("svg", { width: w, height: h2, viewBox: `0 0 ${w} ${h2}`, "aria-hidden": "true" }); el.append(...kids); return el; };
  const shapeIcon = (kind) => svgIn(14, 14, s("g", { class: `mk ${kind}` }, s("path", { class: "mk-shape", d: BG.SHAPES[kind].d }), s("text", { class: "mk-glyph", x: BG.SHAPES[kind].gx, y: BG.SHAPES[kind].gy }, BG.SHAPES[kind].glyph)));
  const driftIcon = (drift) => { const m = BG.driftMark(drift); return svgIn(16, 16, s("g", { class: `dm ${m.tone}`, transform: "translate(8,8)" }, s("circle", { r: 7.2 }), s("text", { class: "dm-g", x: 0, y: 4 }, m.glyph))); };
  const dots = svgIn(30, 10, ...[0, 1, 2].map((i) => s("g", { class: "sz" }, s("circle", { class: i < 2 ? "on" : "", cx: 4 + i * 9, cy: 5, r: 2.8 }))));
  const mismatched = (M.counts.byDrift["status-mismatch"] || 0) + (M.counts.byDrift["not-changed"] || 0);
  return h("div", { class: "hint" },
    h("h2", { text: "How to read this" }),
    h("p", { text: M.feature.summary || "" }),
    h("p", { class: "note", text: `${M.counts.components} components in ${new Set(M.components.map((c) => c.group)).size} lanes. What the colours and marks mean, with how many of each:` }),
    h("ul", { class: "glance" },
      row(dot(statusVar("new")), by.new || 0, "new: the feature's commits created it (green stripe)."),
      row(dot(statusVar("modified")), by.modified || 0, "modified: it existed and the feature's commits changed it (amber)."),
      row(dot(statusVar("untouched")), by.untouched || 0, "unchanged: context (grey)."),
      row(dot(statusVar("unbuilt")), by.unbuilt || 0, "not built: planned, but no code in the feature's commits yet (dashed box)."),
      row(driftIcon("unplanned"), unplanned, "not in the design: built, but the design did not plan it."),
      row(driftIcon("status-mismatch"), mismatched, "differs from the plan: the design said one thing, git shows another."),
      row(shapeIcon("question"), M.counts.questionsOpen, "open questions, with a count on the components they concern."),
      row(shapeIcon("risk"), M.counts.risksOpen, "open risks, with a count on the components they concern.")),
    h("p", { class: "note", text: "On each component:" }),
    h("ul", { class: "glance" },
      row(dots, null, "how much of it the feature wrote: small, medium or large (about 20 and 100 lines are the steps)."),
      row(h("span", { class: "tick", text: "✓" }), null, "a requirement it serves has a linked test; a hollow circle means one has not.")),
    h("p", { text: "Click a component to see its spec text, questions, risks, relationships and commit history. Click a question or risk on the left to light up the classes it concerns. Open Flows to step through how data moves." }),
    h("p", { class: "note", text: "Drift = the design (planned) compared with git (actual). Status comes from the feature's commit list, not from tests." }));
}

// ───────────────────────── resizable detail panel ─────────────────────────
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* storage blocked: the setting just does not persist */ } },
  del(k) { try { localStorage.removeItem(k); } catch (_) { /* nothing was stored */ } },
};

function setWrap(on) {
  S.wrap = on;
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

/**
 * One draggable edge (a panel's handle). The caller says how a pointer position becomes a size and what the keys do;
 * the sizes themselves are decided by MapoLayout (viewer/layout.cjs).
 *   o: { axis() -> "x" | "y", begin() -> origin, fromPointer(x, y, origin) -> size, get() -> size, set(size, persist),
 *        grow() / shrink() -> the arrow key, min(), max(), onDouble() }
 */
function makeSplitter(el, o) {
  el.addEventListener("pointerdown", (e) => {
    el.setPointerCapture(e.pointerId);
    const flat = o.axis() === "y";
    document.body.classList.add("dragging");
    if (flat) document.body.classList.add("dragging-y");
    el.classList.add("dragging-this");
    const origin = o.begin();
    const move = (ev) => o.set(o.fromPointer(ev.clientX, ev.clientY, origin), false);
    const up = () => {
      document.body.classList.remove("dragging", "dragging-y");
      el.classList.remove("dragging-this");
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      o.set(o.get(), true);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    e.preventDefault();
  });
  el.addEventListener("dblclick", () => o.onDouble());
  el.addEventListener("keydown", (e) => {
    const step = e.shiftKey ? 96 : 24;
    if (e.key === o.grow()) o.set(o.get() + step, true);
    else if (e.key === o.shrink()) o.set(o.get() - step, true);
    else if (e.key === "Home") o.set(o.min(), true);
    else if (e.key === "End") o.set(o.max(), true);
    else return;
    e.preventDefault();
  });
}

/** What Settings needs from the layout: { layout(), setLayout(l), reset(), narrow() }. Set by initLayout. */
let workspace = null;

/**
 * Where the two panels are and how big: start-up, the layout choice, dragging, keyboard, double-click, window resize.
 * Needs the tabs to be rendered. The panels' places are a CSS grid written into custom properties (--grid-*) from the chosen
 * layout; the narrow layouts in the stylesheet set their own and ignore them.
 */
function initLayout() {
  const LAY = window.MapoLayout;
  const root = document.documentElement, app = $("#app");
  const overlay = () => getComputedStyle($("#detail")).position === "fixed";
  const phone = () => window.matchMedia("(max-width: 720px)").matches;
  const KEYS_ = ["side", "detail"];
  const panel = { side: $("#side"), detail: $("#detail") }, handle = { side: $("#split-side"), detail: $("#split-detail") };
  const NAMES = { side: "Browse", detail: "Details" };
  const saved = (k) => parseInt(store.get(k), 10);

  let layout = LAY.parseLayout(store.get("mapo-layout"));
  const sizes = { side: { w: 0, h: 0 }, detail: { w: 0, h: 0 } };
  const ctx = () => ({ viewport: { w: window.innerWidth, h: window.innerHeight }, top: $("#top").offsetHeight, layout, overlay: overlay(), sizes });
  const take = (next) => { for (const k of KEYS_) { sizes[k].w = next[k].w; sizes[k].h = next[k].h; } };
  const edgeOf = (k) => LAY.effective(ctx())[k];

  /** Natural width of the tab bar in one row. */
  const tabsWidth = () => {
    const bar = $("#tabs");
    bar.classList.add("measure");
    const width = bar.getBoundingClientRect().width; // fractional, unlike scrollWidth
    bar.classList.remove("measure");
    return width;
  };
  const paint = () => {
    const c = ctx(), g = LAY.grid(layout);
    app.style.setProperty("--grid-cols", g.columns);
    app.style.setProperty("--grid-rows", g.rows);
    app.style.setProperty("--grid-areas", g.areas);
    root.style.setProperty("--side-w", sizes.side.w + "px"); root.style.setProperty("--side-h", sizes.side.h + "px");
    root.style.setProperty("--detail-w", sizes.detail.w + "px"); root.style.setProperty("--detail-h", sizes.detail.h + "px");
    for (const k of KEYS_) {
      const d = LAY.dimOf(c, k), axis = d === "w" ? "x" : "y";
      panel[k].dataset.edge = layout[k];
      const hd = handle[k];
      hd.dataset.axis = axis;
      hd.setAttribute("aria-orientation", axis === "x" ? "vertical" : "horizontal");
      hd.setAttribute("aria-label", `Resize the ${NAMES[k]} panel`);
      hd.setAttribute("aria-valuenow", String(sizes[k][d]));
      hd.setAttribute("aria-valuemin", String(LAY.minSize(k, c)));
      hd.setAttribute("aria-valuemax", String(Math.round(LAY.maxSize(k, c))));
      hd.title = `Drag to resize · double-click to ${k === "side" && axis === "x" ? "fit the tabs" : "reset"} · arrow keys when focused`;
    }
  };
  const setSize = (k, v, persist) => {
    const c = ctx(), d = LAY.dimOf(c, k);
    sizes[k][d] = LAY.clampSize(k, v, c);
    paint();
    if (persist) store.set(`mapo-${k}-${d}`, String(sizes[k][d]));
  };
  const startSizes = (savedSizes) => LAY.initialSizes({ ...ctx(), viewport: ctx().viewport, saved: savedSizes, tabsWidth: tabsWidth() });

  take(startSizes({ side: { w: saved("mapo-side-w"), h: saved("mapo-side-h") }, detail: { w: saved("mapo-detail-w"), h: saved("mapo-detail-h") } }));
  paint();

  for (const k of KEYS_) {
    makeSplitter(handle[k], {
      axis: () => (LAY.dimOf(ctx(), k) === "w" ? "x" : "y"),
      begin: () => panel[k].getBoundingClientRect(),
      fromPointer: (x, y, rect) => LAY.sizeFromPointer(edgeOf(k), rect, x, y),
      get: () => sizes[k][LAY.dimOf(ctx(), k)],
      set: (v, persist) => setSize(k, v, persist),
      grow: () => LAY.growKey(edgeOf(k)), shrink: () => LAY.shrinkKey(edgeOf(k)),
      min: () => LAY.minSize(k, ctx()), max: () => LAY.maxSize(k, ctx()),
      onDouble: () => { const c = ctx(), axis = LAY.dimOf(c, k) === "w" ? "x" : "y"; setSize(k, LAY.defaultSize(k, axis, tabsWidth(), c), true); },
    });
  }
  const refit = () => { take(LAY.fitSizes(ctx())); paint(); };
  window.addEventListener("resize", () => { if (!phone()) refit(); });

  workspace = {
    layout: () => ({ ...layout }),
    narrow: () => overlay() || phone(),
    setLayout(next) {
      layout = LAY.normalizeLayout(next);
      store.set("mapo-layout", LAY.layoutKey(layout));
      refit();
      window.dispatchEvent(new Event("resize")); // the graph styles measure their canvas on resize
    },
    reset() {
      for (const key of ["mapo-layout", "mapo-side-w", "mapo-side-h", "mapo-detail-w", "mapo-detail-h"]) store.del(key);
      layout = { ...LAY.DEFAULT_LAYOUT };
      take(startSizes({}));
      paint();
      window.dispatchEvent(new Event("resize"));
    },
  };
  addSection("layout", "Layout", layoutSection, 5);
}

/** The Layout section of Settings: the ready-made arrangements as small diagrams drawn from the page's own grid, and a selector for each panel's edge. */
function layoutSection() {
  if (!workspace) return null;
  const LAY = window.MapoLayout;
  const cur = workspace.layout();
  const apply = (next) => { workspace.setLayout(next); for (const sec of sections) if (sec.id === "layout") sec.refresh(); };
  const mini = (l) => {
    const g = LAY.grid(l, { header: false, tracks: { sideW: "9px", detailW: "9px", sideH: "7px", detailH: "8px", handle: "1px" } });
    return h("span", { class: "lay-mini", style: `grid-template-columns:${g.columns};grid-template-rows:${g.rows};grid-template-areas:${g.areas}` },
      h("i", { class: "m-side", style: "grid-area:side" }), h("i", { class: "m-h", style: "grid-area:splits" }), h("i", { class: "m-stage", style: "grid-area:stage" }),
      h("i", { class: "m-h", style: "grid-area:splitd" }), h("i", { class: "m-detail", style: "grid-area:detail" }));
  };
  const active = LAY.presetOf(cur);
  const edgeSelect = (label, key) => {
    const sel = h("select", { "aria-label": label }, ...LAY.EDGES.map((e) => h("option", { value: e, text: e[0].toUpperCase() + e.slice(1) })));
    sel.value = cur[key];
    sel.addEventListener("change", () => apply({ ...workspace.layout(), [key]: sel.value }));
    return h("label", { class: "row" }, label, sel);
  };
  return [
    h("div", { class: "lay-opts", role: "group", "aria-label": "Arrangements" }, LAY.PRESETS.map((p) =>
      h("button", { class: "lay-opt", type: "button", "aria-pressed": String(active === p.id), onclick: () => apply(p.layout) }, mini(p.layout), p.label))),
    edgeSelect("Browse", "side"), edgeSelect("Details", "detail"),
    workspace.narrow() ? h("p", { class: "note", text: "The layout applies to windows wider than 1100 px. This window is narrower, so the standard narrow layout is shown." }) : null,
  ];
}

// ───────────────────────── the trail: back, forward, and the browser's history ─────────────────────────
// viewer/nav.cjs decides what a stop is and when there is a new one; this section mirrors it into the browser's history
// (pushState / replaceState, with the stop's seq as the state) and reads it back through popstate, so the browser's own
// Back and Forward, Alt+arrows and a mouse's side buttons all work.
const NAV = window.MapoNav, KEYS = window.MapoKeys;
const trail = NAV.create();
const trailKey = `mapo-trail:${M.feature.id || M.feature.title}`;
let mirror = true; // false when the browser refuses history entries (some file:// setups): the buttons then work on the trail alone
const sstore = {
  get(k) { try { return sessionStorage.getItem(k); } catch (_) { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch (_) { /* the trail then only lasts until a reload */ } },
};

const emptyEntry = () => ({ type: null, id: null });
const entryNow = () => (S.sel ? { type: S.sel.type, id: S.sel.id, dtab: S.dtab, comp: S.sel.comp } : emptyEntry());
const validEntry = (e) => !e.type || kindOf(e.id) === e.type;
function entryFromHash() {
  const p = NAV.fromHash(location.hash);
  return p && validEntry(p) ? { type: p.type, id: p.id, dtab: p.dtab || "overview", comp: p.comp } : emptyEntry();
}
function saveTrail() { sstore.set(trailKey, JSON.stringify(trail.snapshot())); }
function writeHistory(kind) {
  if (!mirror) return;
  const cur = trail.current();
  try { history[kind === "push" ? "pushState" : "replaceState"]({ seq: cur.seq }, "", NAV.toHash(cur.entry) || location.pathname + location.search); }
  catch (_) { mirror = false; }
}
/** The reader opened something (or switched tab): a new stop, or an update of the current one. */
function record() { writeHistory(trail.visit(entryNow())); saveTrail(); }
/** Shows a stop again without recording anything. */
function restoreEntry(e) {
  if (!validEntry(e)) e = emptyEntry();
  if (!e.type) select(null, null, { restore: true });
  else select(e.type, e.id, { restore: true, comp: e.comp, dtab: e.dtab });
  if (e.scroll) $("#detail").scrollTop = e.scroll;
}
/** delta stops back (negative) or forward. With history entries behind it this is history.go and popstate does the rest. */
function goTrail(delta) {
  if (!trail.can(delta)) return;
  if (mirror) { history.go(delta); return; }
  restoreEntry(trail.goBy(delta).entry);
  saveTrail();
}
window.addEventListener("popstate", (ev) => {
  const stop = ev.state && ev.state.seq != null ? trail.goToSeq(ev.state.seq) : null;
  if (stop) { restoreEntry(stop.entry); saveTrail(); return; }
  // an address the trail does not know (typed in, or a stop that was dropped as too old): it becomes a stop of its own
  const e = entryFromHash();
  trail.visit(e); writeHistory("replace"); restoreEntry(e); saveTrail();
});
window.addEventListener("pagehide", saveTrail); // the scroll positions are only patched into the entries

/** A line for a stop, for the recent list. */
function labelOf(e) {
  if (!e.type) return "Nothing selected";
  if (e.type === "component") return comp.has(e.id) ? comp.get(e.id).name : e.id;
  if (e.type === "flow" || e.type === "step") { const f = flows.get(e.type === "flow" ? e.id : e.id.split(".")[0]); return f ? f.title : e.id; }
  if (e.type === "commit") { const k = commitsBySha.get(e.id); return k ? `${k.short} ${trunc(k.subject, 44)}` : e.id; }
  const x = { question: qs, risk: rks, requirement: reqs, decision: decs }[e.type];
  const t = x && x.get(e.id) && x.get(e.id).text;
  return t ? `${e.id}: ${trunc(t, 44)}` : e.id;
}
const typeLabel = (e) => (e.type === "step" ? "flow" : e.type || "none");

function closeMenu() { const m = $("#recent"); if (m) m.remove(); S.menu = false; const t = $("#recent-btn"); if (t) t.setAttribute("aria-expanded", "false"); }
function openMenu() {
  closeMenu();
  const items = trail.recent(10).map((st) => h("button", { role: "menuitem", class: "recent-item", "aria-current": String(st.current), disabled: st.current,
    onclick: () => { closeMenu(); goTrail(st.delta); } }, h("span", { class: "tag", text: typeLabel(st.entry) }), " ", labelOf(st.entry)));
  $("#detail .dhead").append(h("div", { id: "recent", role: "menu", "aria-label": "Recent items" }, items));
  S.menu = true;
  $("#recent-btn").setAttribute("aria-expanded", "true");
}

/** The row at the top of the details panel: back, forward, the recent list, close. It stays in view while the panel scrolls. */
function detailHead() {
  const cur = trail.current();
  return h("div", { class: "dhead" },
    h("button", { class: "icon-btn", "aria-label": "Back to the previous item", title: "Back (Backspace)", disabled: !trail.canBack(), onclick: () => goTrail(-1) }, "←"),
    h("button", { class: "icon-btn", "aria-label": "Forward to the next item", title: "Forward (Shift+Backspace)", disabled: !trail.canForward(), onclick: () => goTrail(1) }, "→"),
    h("button", { id: "recent-btn", class: "icon-btn", "aria-label": "Recent items", "aria-haspopup": "menu", "aria-expanded": "false", title: "Recent items", disabled: !trail.canBack(),
      onclick: (ev) => { ev.stopPropagation(); if (S.menu) closeMenu(); else openMenu(); } }, "▾"),
    h("span", { class: "dtitle", text: cur ? labelOf(cur.entry) : "" }),
    S.sel ? h("button", { class: "icon-btn close", "aria-label": "Close details", title: "Clear the selection (Esc)", onclick: () => select(null) }, "✕") : null);
}

// ───────────────────────── settings ─────────────────────────
// One panel in the header. Its content is sections (Reading, Graph style, Keyboard...); a section is a function that returns
// nodes, so the graph styles add theirs through the same call (api.settings.section) and the viewer knows nothing of their options.
const sections = [];
function addSection(id, title, build, order = 50) {
  const box = h("section", { class: "set-sec", id: `set-${id}` });
  const sec = {
    id, order, box,
    /** Draws the section again; false (and nothing drawn) when it has nothing to show. */
    refresh() {
      const kids = [build(box)].flat(2).filter(Boolean);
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
    h("button", { class: "reset", onclick: resetWorkspace }, "Reset layout and reading options"));
}
function openSettings(sectionId) {
  closeMenu();
  const panel = $("#settings-panel");
  panel.style.top = ($("#top").getBoundingClientRect().bottom + 4) + "px";
  S.settings = true;
  panel.hidden = false;
  $("#settings-btn").setAttribute("aria-expanded", "true");
  fillSettings();
  panel.focus({ preventScroll: true });
  const box = sectionId && $(`#set-${sectionId}`);
  if (box) { const d = box.querySelector("details"); if (d) d.open = true; box.scrollIntoView({ block: "start" }); }
}
function closeSettings(refocus) {
  if (!S.settings) return;
  S.settings = false;
  $("#settings-panel").hidden = true;
  const btn = $("#settings-btn");
  btn.setAttribute("aria-expanded", "false");
  if (refocus) btn.focus();
}
document.addEventListener("mousedown", (ev) => {
  if (S.settings && !ev.target.closest("#settings-panel, #settings-btn")) closeSettings();
  if (S.menu && !ev.target.closest("#recent, #recent-btn")) closeMenu();
});

function checkRow(label, checked, onChange, hint) {
  const cb = h("input", { type: "checkbox" });
  cb.checked = checked;
  cb.addEventListener("change", () => onChange(cb.checked));
  return h("label", { class: "check" }, cb, label, hint ? h("kbd", { text: hint }) : null);
}
const readingSection = () => checkRow("Wrap long lines in code and diffs", S.wrap, setWrap, "W");
function keysSection(box) {
  const kbds = (keys) => keys.flatMap((k, i) => (i ? [" + ", h("kbd", { text: k })] : [h("kbd", { text: k })]));
  const d = h("details", {}, h("summary", { text: "Keys the page understands" }),
    h("table", { class: "keytable" }, ...KEYS.TABLE.map((r) => h("tr", {}, h("td", {}, ...kbds(r.keys)), h("td", {}, r.label, h("div", { class: "note", text: r.where }))))));
  d.open = box.dataset.open === "1";
  d.addEventListener("toggle", () => { box.dataset.open = d.open ? "1" : "0"; });
  return d;
}
function resetWorkspace() { setWrap(false); if (workspace) workspace.reset(); if (S.settings) fillSettings(); }

/** What the focus is on, in the terms keys.cjs asks for. */
function keyContext(t) {
  const tag = t && t.tagName;
  const typing = S.settings || (!!t && (tag === "TEXTAREA" || tag === "SELECT" || t.isContentEditable === true
    || (tag === "INPUT" && !/^(checkbox|radio|button|submit)$/.test(t.type)) || !!(t.closest && t.closest('[role="dialog"]'))));
  return { typing, splitter: !!(t && t.getAttribute && t.getAttribute("role") === "separator"), flow: !!S.flow, overlay: S.settings || S.menu };
}
const run = {
  closeOverlay: () => { if (S.menu) closeMenu(); else closeSettings(true); },
  deselect: () => select(null),
  stepPrev: () => stepFlow(-1),
  stepNext: () => stepFlow(1),
  back: () => goTrail(-1),
  forward: () => goTrail(1),
  wrap: () => setWrap(!S.wrap),
  search: () => { const el = $("#search"); el.focus(); el.select(); },
  help: () => openSettings("keys"),
};

// ───────────────────────── boot ─────────────────────────
function applyTheme(t) {
  if (t) document.documentElement.setAttribute("data-theme", t); else document.documentElement.removeAttribute("data-theme");
}
function boot() {
  { const t = store.get("mapo-theme"); if (t) applyTheme(t); }
  S.wrap = store.get("mapo-wrap") === "1";
  $("#theme").addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const next = cur === "dark" ? "light" : "dark";
    applyTheme(next);
    store.set("mapo-theme", next);
  });
  $("#settings-btn").addEventListener("click", () => (S.settings ? closeSettings() : openSettings()));
  addSection("reading", "Reading", readingSection, 10);
  addSection("keys", "Keyboard", keysSection, 40);
  renderHeader();
  renderToolbar();
  renderGraph();
  applyState();
  initLayout(); // after the tabs exist: their width decides the sidebar's default
  renderDetail();
  fit();
  window.addEventListener("keydown", (e) => {
    const action = KEYS.resolve(e, keyContext(e.target));
    if (!action) return;
    e.preventDefault();
    run[action]();
  });
  $("#detail").addEventListener("scroll", (e) => trail.patch({ scroll: e.target.scrollTop }));
  // Where the page was opened: after a reload, the trail saved for this tab and this map; otherwise a new trail from the address.
  const seq = history.state && history.state.seq;
  let known = false;
  try { known = seq != null && trail.restore(JSON.parse(sstore.get(trailKey) || "null")) && !!trail.goToSeq(seq); } catch (_) { /* a damaged copy: start again */ }
  if (!known) trail.init(entryFromHash());
  writeHistory("replace");
  restoreEntry(trail.current().entry);
  saveTrail();
}
boot();

// What the graph styles (styles.js) are given: the data and the real elements, never the page's structure.
if (window.MapoStyles) {
  const drawn = M.edges.filter((e) => comp.has(e.from) && comp.has(e.to));       // the edges renderGraph drew, in the same order
  window.MapoStyles.start({
    get scene() { return { width: SVG_W, height: SVG_H, lanes: sceneNow ? sceneNow.lanes : [], nodes: pos }; },
    components: M.components, edges: drawn, vocabulary: M.vocabulary,
    nodeElement: (id) => nodeEls.get(id),
    edgeElement: (i) => (edgeEls[i] ? edgeEls[i].el : null),
    edgeVisible: (i) => !!edgeEls[i] && !edgeEls[i].el.classList.contains("off"),
    highlight: highlightSets,
    selected: () => S.sel,          // what the reader chose: { type, id } or null
    select,
    settings: { section: addSection },   // a section of the Settings panel: section(id, title, build(box) -> nodes, order) -> { refresh() }
    onState: (f) => stateListeners.push(f),
    openCounts: (id) => ({ questions: openQ(id).length, risks: openR(id).length }),
    zoom: () => S.zoom,
    // for styles that lay the chart out in layers
    canvas: $("#canvas"), graph: $("#graph"),
    laneElements: (i) => laneEls[i],
    graphSize: () => ({ width: SVG_W * S.zoom, height: SVG_H * S.zoom }),
    onZoom: (f) => zoomListeners.push(f),
    redraw: () => { const z = S.zoom; renderGraph(); setZoom(z); applyState(); },       // a clean flat drawing again, same zoom and selection
  });
}
})();
