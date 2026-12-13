/**
 * The chart as a picture (OpenSpec change export-image): the Export button in the toolbar with its menu (PNG, SVG, Copy image), and the one
 * function both the button and the command use. The command opens the built page with a request in the address (core/image.cjs), this file
 * answers by writing the picture into the page, and the browser prints it.
 *
 * The picture is made from a copy of the flat chart (#graph) put out of sight in the page, where the page's own css and colours still apply:
 * the computed styles are written on every element of the copy, so the SVG needs no stylesheet and draws the same in any viewer, and the PNG
 * is that SVG drawn on a canvas. The live chart is never touched. The pure rules (options, footer, scale, the properties to copy) are
 * core/image.cjs.
 * Reads the page's context (viewer/app.js) and the graph's size; draws the button and its menu.
 */
(() => {
"use strict";
const A = window.MapoApp;
const { M, $, h, s, store, headSha } = A;
const IMG = window.MapoImage;
const NS = "http://www.w3.org/2000/svg";
const MENU_KEY = "mapo-export-2";       // (the first version of the menu kept "as shown now" off by default)
/** The classes of the chart's elements that say what is selected, lit or filtered: the resting picture has none of them. */
const STATE_CLASSES = ["sel", "ring", "dim", "hl", "off"];
const TEXT_TAGS = new Set(["text", "tspan"]);
/** Values a property has when it changes nothing: not written, so the picture is smaller. */
const QUIET = { "fill-opacity": "1", "stroke-opacity": "1", "stroke-dasharray": "none", "stroke-linecap": "butt", "stroke-linejoin": "miter", opacity: "1", visibility: "visible", filter: "none", "letter-spacing": "normal", "font-style": "normal", "text-decoration": "none" };

/** @typedef {import("../../core/image.cjs").ImageOptions} ImageOptions */
/** @typedef {ImageOptions & { mode: "rest" | "now", scheme?: "light" | "dark" | "page" }} MakeOptions */

/**
 * The chart as an SVG text of its own, at its full size, with the legend and the footer under it.
 * @param {MakeOptions} o
 * @returns {{ svg: string, width: number, height: number }}
 */
function makeSvg(o) {
  const root = document.documentElement;
  const { width, height: chartH } = A.views.graph.size;
  const legend = o.legend ? buildLegend(o, width) : null;
  const legendH = legend ? legend.height : 0;
  const footerH = o.footer ? IMG.FOOTER_H : 0;
  const height = chartH + legendH + footerH;
  const wasTheme = root.getAttribute("data-theme");
  const calm = document.head.appendChild(h("style", { text: "*, *::before, *::after { transition: none !important; animation: none !important; }" }));
  const stage = h("div", { "aria-hidden": "true", style: "position:fixed;left:-100000px;top:0;width:0;height:0;overflow:hidden;pointer-events:none" });
  try {
    if (o.scheme && o.scheme !== "page") root.setAttribute("data-theme", o.scheme);
    const copy = /** @type {SVGSVGElement} */ ($("#graph").cloneNode(true));
    copy.removeAttribute("id");
    for (const n of copy.querySelectorAll("[id]")) if (!n.closest("defs")) n.removeAttribute("id");
    if (o.mode === "rest") {
      for (const n of copy.querySelectorAll("*")) for (const c of STATE_CLASSES) n.classList.remove(c);
      for (const n of copy.querySelectorAll(".step, .step-tx")) n.remove();
      for (const n of copy.querySelectorAll('path[marker-end="url(#ar-flow)"]')) n.remove();       // the line a flow draws
    }
    copy.setAttribute("xmlns", NS);
    copy.setAttribute("width", String(width));
    copy.setAttribute("height", String(height));
    copy.setAttribute("viewBox", `0 0 ${width} ${height}`);
    copy.removeAttribute("aria-label");
    copy.style.cssText = "";
    // behind the chart, and under it: the legend, then the footer
    if (!o.transparent) copy.insertBefore(s("rect", { x: 0, y: 0, width, height, style: "fill: var(--bg)" }), copy.firstChild);
    if (legend) copy.append(s("g", { transform: `translate(0,${chartH})` }, ...legend.nodes));
    if (o.footer) copy.append(s("text", { x: 16, y: chartH + legendH + 20, style: "fill: var(--muted); font-size: 12px" }, IMG.footerText({ title: M.feature.title, head: headSha })));
    stage.append(copy);
    document.body.append(stage);
    inlineStyles(copy);
    return { svg: new XMLSerializer().serializeToString(copy), width, height };
  } finally {
    stage.remove();
    calm.remove();
    if (wasTheme) root.setAttribute("data-theme", wasTheme); else root.removeAttribute("data-theme");
  }
}

/**
 * The legend under the chart: the kinds of edge, the colours of the boxes and the marks on them, only those the picture shows (an edge kind the
 * reader switched off is not listed). The text is measured as the page draws it; where things go is core/image.cjs.
 * @param {MakeOptions} o
 * @param {number} width
 * @returns {{ nodes: SVGElement[], height: number }}
 */
function buildLegend(o, width) {
  const { comp, S, dimLabel, dimCss, statusVar, STATUS_LABEL, UNBUILT, isBuilt, openQ, openR, testState, BG } = A;
  const now = o.mode === "now";
  const ctx = document.createElement("canvas").getContext("2d");
  const font = getComputedStyle(document.body).fontFamily;
  const measure = (/** @type {string} */ t) => { if (!ctx) return t.length * 6; ctx.font = `11px ${font}`; return ctx.measureText(t).width; };
  const text = (/** @type {number} */ x, /** @type {number} */ y, /** @type {string} */ t) => s("text", { x, y: y + 4, style: "fill: var(--muted); font-size: 11px" }, t);
  /** @typedef {{ w: number, draw: (x: number, y: number) => SVGElement[] }} Item */
  /** The room a sample takes before its words. */
  const SAMPLE = 24;
  /** @param {number} sample @param {string} label @param {(x: number, y: number) => SVGElement[]} drawSample @returns {Item} */
  const item = (sample, label, drawSample) => ({ w: sample + 6 + measure(label), draw: (x, y) => [...drawSample(x, y), text(x + sample + 6, y, label)] });

  const comps = [...comp.values()];
  /** @type {{ title: string, items: Item[] }[]} */
  const sections = [];

  const dims = [...new Set(A.M.edges.filter((e) => comp.has(e.from) && comp.has(e.to)).map((e) => e.dimension))].filter((d) => !now || !S.dimsOff.has(d));
  /** @type {Item[]} */
  const edges = dims.map((d) => item(SAMPLE, dimLabel.get(d) || String(d), (x, y) => [s("line", { x1: x, x2: x + 20, y1: y, y2: y, style: `stroke: ${dimCss(d)}; stroke-width: 2` })]));
  if (comps.some((c) => UNBUILT.has(c.derived.actual))) edges.push(item(SAMPLE, "dashed: planned, not built", (x, y) => [s("line", { x1: x, x2: x + 20, y1: y, y2: y, style: "stroke: var(--muted); stroke-width: 2; stroke-dasharray: 5 4" })]));
  sections.push({ title: "Edges", items: edges });

  const statuses = [...new Set(comps.filter((c) => !now || !S.statusOff.has(c.derived.actual)).map((c) => c.derived.actual))].filter((a) => STATUS_LABEL[a]);
  const order = ["new", "modified", "deleted", "untouched", "unbuilt", "missing"];
  statuses.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  sections.push({ title: "Colours", items: statuses.map((a) => item(16, STATUS_LABEL[a], (x, y) => [s("rect", { x: x + 5, y: y - 6, width: 11, height: 12, rx: 2, style: "fill: var(--panel); stroke: var(--line)" }), s("rect", { x, y: y - 6, width: 5, height: 12, rx: 2, style: `fill: ${statusVar(a)}` })])) });

  /** @type {Item[]} */
  const marks = [];
  /** @param {string} name @param {string} label */
  const mark = (name, label) => marks.push(item(18, label, (x, y) => [A.markIcon(name, 14, { x, y: y - 7 })]));
  if (comps.some((c) => openQ(c.id).length)) mark("question", BG.MARKS.question.label);
  if (comps.some((c) => openR(c.id).length)) mark("risk", BG.MARKS.risk.label);
  if (comps.some((c) => isBuilt(c) && BG.sizeOf(BG.changeLines(c.derived)).level)) marks.push(item(34, "how much the feature wrote here", (x, y) => [0, 1, 2].map((i) => s("circle", { cx: x + 4 + i * 9, cy: y, r: 2.8, style: `fill: ${i === 0 ? "var(--muted)" : "none"}; stroke: var(--muted)` }))));
  const tests = comps.filter((c) => isBuilt(c)).map((c) => testState.get(c.id)).filter(Boolean);
  if (tests.some((t) => t && t.state === "covered")) mark("tested", BG.MARKS.tested.label);
  if (tests.some((t) => t && t.state !== "covered")) mark("untested", BG.MARKS.untested.label);
  for (const kind of ["merge", "split", "move"]) if (comps.some((c) => (c.structure || []).some((a) => a.action === kind))) mark(kind, BG.MARKS[kind].label);
  for (const d of [...new Set(comps.map((c) => c.drift).filter(Boolean))]) { const dm = BG.driftMark(d); if (dm) mark(/** @type {string} */ (d), dm.label); }
  if (now && S.flow) marks.push(item(22, "step of the flow", (x, y) => [s("circle", { cx: x + 9, cy: y, r: 9, style: "fill: var(--accent)" }), s("text", { x: x + 9, y: y + 3.5, "text-anchor": "middle", style: "fill: var(--on-color); font-size: 10px; font-weight: 700" }, "1")]));
  sections.push({ title: "Marks", items: marks });

  const lay = IMG.layoutLegend(sections.map((x) => ({ title: x.title, items: x.items })), { width });
  /** @type {SVGElement[]} */
  const nodes = [];
  if (!lay.height) return { nodes, height: 0 };
  nodes.push(s("line", { x1: 16, x2: width - 16, y1: 2, y2: 2, style: "stroke: var(--line); stroke-width: 1" }));
  for (const t of lay.titles) nodes.push(s("text", { x: t.x, y: t.y + 4, style: "fill: var(--muted); font-size: 10px; font-weight: 700; letter-spacing: .06em" }, sections[t.section].title.toUpperCase()));
  for (const p of lay.items) nodes.push(...sections[p.section].items[p.item].draw(p.x, p.y));
  return { nodes, height: lay.height };
}

/**
 * Writes what each element of the copy looks like now (the computed values of the properties in core/image.cjs) on the element itself,
 * and takes away what ties the copy to the page: classes, focus, roles. What the page hides (an edge kind switched off) is taken out of the
 * copy, and a text the page shows in capitals (a lane's title) is written in capitals, so it reads the same wherever the SVG is opened.
 * @param {SVGSVGElement} copy  attached to the page, so that its styles are worked out
 */
function inlineStyles(copy) {
  const all = [copy, ...copy.querySelectorAll("*")];
  const styled = all.map((el) => {
    const cs = getComputedStyle(el);
    const props = TEXT_TAGS.has(el.tagName) ? [...IMG.STYLE_PROPS.all, ...IMG.STYLE_PROPS.text] : IMG.STYLE_PROPS.all;
    /** @type {string[]} */
    const decl = [], written = [];
    /** @type {[string, number][]} */
    const geometry = [];
    if (el.tagName === "rect") for (const p of IMG.STYLE_PROPS.geometry) { const n = parseFloat(cs.getPropertyValue(p)); if (Number.isFinite(n)) geometry.push([p, n]); }     // "auto" (no radius) is not a number
    for (const p of props) {
      const v = cs.getPropertyValue(p);
      if (!v || QUIET[/** @type {keyof typeof QUIET} */ (p)] === v) continue;
      if (p === "text-transform") { if (v !== "none") written.push(`:${v}`); continue; }
      if (p === "display" && v !== "none") continue;
      if (p === "stroke-width" && cs.getPropertyValue("stroke") === "none") continue;
      if (p === "display" && el === copy) continue;
      decl.push(`${p}:${v}`);
      written.push(p);
    }
    return { el, decl, written, geometry, hidden: el !== copy && cs.getPropertyValue("display") === "none" };
  });
  for (const { el, decl, written, geometry, hidden } of styled) {      // written after all are read: writing does not change what the others compute to
    if (hidden) { el.remove(); continue; }
    for (const p of written) {
      if (p.startsWith(":")) { if (!el.children.length) el.textContent = capitalised(el.textContent || "", p.slice(1)); }
      else el.removeAttribute(p);
    }
    for (const [p, n] of geometry) el.setAttribute(p, String(n));          // a look's radius and stripe, as the page shows them
    for (const a of IMG.DROP_ATTRIBUTES) el.removeAttribute(a);
    if (decl.length) el.setAttribute("style", decl.join(";")); else el.removeAttribute("style");
  }
}

/** @param {string} text @param {string} how  a value of css text-transform */
function capitalised(text, how) {
  if (how === "uppercase") return text.toUpperCase();
  if (how === "lowercase") return text.toLowerCase();
  if (how === "capitalize") return text.replace(/\b(\p{L})/gu, (c) => c.toUpperCase());
  return text;
}

/**
 * The SVG drawn on a canvas.
 * @param {string} svg
 * @param {number} width
 * @param {number} height
 * @param {number} scale
 * @returns {Promise<Blob>}
 */
async function toPng(svg, width, height, scale) {
  const img = new Image();
  await new Promise((resolve, reject) => {
    img.onload = () => resolve(null);
    img.onerror = () => reject(new Error("the browser could not draw the SVG"));
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("the browser has no canvas to draw on");
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("the browser could not make a PNG"))), "image/png"));
}

/**
 * The picture, in the format asked: what the button and the command both call.
 * @param {MakeOptions} o
 * @returns {Promise<{ svg: string, png: Blob | null, width: number, height: number, scale: number, notes: string[] }>}
 */
async function exportImage(o) {
  const { svg, width, height } = makeSvg(o);
  /** @type {string[]} */
  const notes = [];
  if (o.format === "svg") return { svg, png: null, width, height, scale: 1, notes };
  const fit = IMG.fitScale(width, height, o.scale);
  if (fit.tooBig) throw new Error(fit.message || "the map is too large for a PNG");
  if (fit.message) notes.push(fit.message);
  return { svg, png: await toPng(svg, width, height, fit.scale), width, height, scale: fit.scale, notes };
}

/** @param {Blob} blob @returns {Promise<string>} */
const dataUrl = (blob) => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => reject(r.error); r.readAsDataURL(blob); });

// ───────────────────────── the command: the answer is written into the page ─────────────────────────
/**
 * The page was opened with a request in its address (by `mapo image`): make the picture and write it where the command reads it.
 * @param {ImageOptions | { error: string }} request
 */
async function answer(request) {
  const pre = h("pre", { id: IMG.ANSWER_ID, "data-state": "wait", hidden: true });
  document.body.append(pre);
  /** @param {"done" | "error"} state @param {string} text */
  const finish = (state, text) => { pre.textContent = text; pre.setAttribute("data-state", state); };
  try {
    if ("error" in request) throw new Error(request.error);
    if (request.select && !A.comp.has(request.select)) throw new Error(`there is no component "${request.select}" in this map`);
    if (request.flow && !A.flows.has(request.flow)) throw new Error(`there is no flow "${request.flow}" in this map`);
    if (request.edges) {
      const kinds = new Set(M.edges.map((e) => e.dimension));
      const unknown = request.edges.filter((d) => !kinds.has(d));
      if (unknown.length) throw new Error(`this map has no edges of kind ${unknown.map((d) => `"${d}"`).join(", ")} (it has ${[...kinds].join(", ")})`);
      for (const d of kinds) if (!request.edges.includes(/** @type {string} */ (d))) A.S.dimsOff.add(d);       // as a reader switches them off in the legend above the chart
    }
    if (request.select) A.actions.select("component", request.select);
    else if (request.flow) A.actions.select("flow", request.flow);
    else A.views.graph.applyState();
    const r = await exportImage({ ...request, scheme: request.theme, mode: request.select || request.flow || request.edges ? "now" : "rest" });
    if (r.notes.length) pre.setAttribute("data-note", r.notes.join(" "));
    finish("done", r.png ? await dataUrl(r.png) : r.svg);
  } catch (e) {
    finish("error", /** @type {Error} */ (e).message || String(e));
  }
}

// ───────────────────────── the button and its menu ─────────────────────────
/** What the reader chose in the menu last time. @returns {{ scale: number, scheme: "page" | "light" | "dark", transparent: boolean, now: boolean, legend: boolean }} */
function loadChoice() {
  const d = { scale: 2, scheme: /** @type {"page"} */ ("page"), transparent: false, now: true, legend: true };
  try {
    const v = JSON.parse(store.get(MENU_KEY) || "null");
    if (v && IMG.SCALES.includes(v.scale)) d.scale = v.scale;
    if (v && ["page", "light", "dark"].includes(v.scheme)) d.scheme = v.scheme;
    if (v) { d.transparent = v.transparent === true; d.now = v.now !== false; d.legend = v.legend !== false; }
  } catch (_) { /* nothing usable was saved: the defaults */ }
  return d;
}

/** @param {Blob} blob @param {string} name */
function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = h("a", { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function init() {
  const btn = $("#exportBtn"), menu = $("#exportMenu");
  const choice = loadChoice();
  const say = h("div", { class: "export-say", role: "status" });
  const canCopy = !!(navigator.clipboard && typeof ClipboardItem !== "undefined" && window.isSecureContext);
  const scale = h("select", { id: "exportScale", "aria-label": "Scale" }, ...IMG.SCALES.map((n) => h("option", { value: n, text: `${n}×` })));
  scale.value = String(choice.scale);
  const scheme = h("select", { id: "exportScheme", "aria-label": "Colours" }, h("option", { value: "page", text: "as the page" }), h("option", { value: "light", text: "light" }), h("option", { value: "dark", text: "dark" }));
  scheme.value = choice.scheme;
  const transparent = h("input", { type: "checkbox", id: "exportTransparent" });
  transparent.checked = choice.transparent;
  const now = h("input", { type: "checkbox", id: "exportNow" });
  now.checked = choice.now;
  const legend = h("input", { type: "checkbox", id: "exportLegend" });
  legend.checked = choice.legend;
  const save = () => store.set(MENU_KEY, JSON.stringify({ scale: Number(scale.value), scheme: scheme.value, transparent: transparent.checked, now: now.checked, legend: legend.checked }));

  /** @param {"png" | "svg" | "copy"} what */
  async function go(what) {
    say.textContent = "Making the picture…";
    save();
    try {
      const format = what === "svg" ? "svg" : "png";
      const r = await exportImage({ ...IMG.DEFAULTS, format, scale: Number(scale.value), transparent: transparent.checked, legend: legend.checked, scheme: /** @type {"page" | "light" | "dark"} */ (scheme.value), mode: now.checked ? "now" : "rest" });
      if (what === "copy" && r.png) await navigator.clipboard.write([new ClipboardItem({ "image/png": r.png })]);
      else download(r.png || new Blob([r.svg], { type: "image/svg+xml" }), IMG.fileName(M.feature.id || M.feature.title, format));
      say.textContent = [what === "copy" ? "Copied." : "Saved.", ...r.notes].join(" ");
    } catch (e) {
      say.textContent = `Could not make it: ${/** @type {Error} */ (e).message}`;
    }
  }
  /** @param {string} label @param {"png" | "svg" | "copy"} what */
  const item = (label, what) => h("button", { type: "button", role: "menuitem", class: "export-item", text: label, onclick: () => void go(what) });
  menu.replaceChildren(
    item("PNG", "png"), item("SVG", "svg"), ...(canCopy ? [item("Copy image", "copy")] : []),
    h("div", { class: "export-opts" },
      h("label", {}, "Scale ", scale), h("label", {}, "Colours ", scheme),
      h("label", { class: "check" }, transparent, " transparent background"),
      h("label", { class: "check", title: "Draw the chart as it is on the screen: the selected component and what is lit with it, the edge kinds and statuses you switched off, the flow that is open. Unticked: the whole map, at rest." }, now, " as on screen (selection, filters)"),
      h("label", { class: "check", title: "Edges, colours and marks, under the chart" }, legend, " legend")),
    say);
  for (const c of [scale, scheme, transparent, now, legend]) c.addEventListener("change", save);

  const open = () => { menu.hidden = false; btn.setAttribute("aria-expanded", "true"); say.textContent = ""; };
  const close = () => { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); };
  btn.addEventListener("click", () => (menu.hidden ? open() : close()));
  document.addEventListener("pointerdown", (ev) => { if (!menu.hidden && ev.target instanceof Node && !menu.contains(ev.target) && !btn.contains(ev.target)) close(); });
  document.addEventListener("keydown", (ev) => {      // before the page's own Esc, which would clear the selection
    if (ev.key !== "Escape" || menu.hidden) return;
    ev.preventDefault(); ev.stopImmediatePropagation(); close(); btn.focus();
  }, true);
}

A.views.export = { init, exportImage, answer };
})();
