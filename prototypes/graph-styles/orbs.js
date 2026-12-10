/* PROTOTYPE of the "immersive" look: the components as orbs in a small 3D space instead of boxes.
 *
 * Same data, same lanes in the same order as the flat graph; only the drawing differs. Lanes stand as glass slabs at different
 * depths, each component is an orb with its caption inside, below or beside it (an option), and the mouse tilts the view.
 *
 * Nothing moves when you interact. Hover an orb: it grows, the orbs it is connected to stay in colour, everything else turns grey, and
 * its connections light up and are named. Click: the same emphasis stays until you clear it (Esc). Clicks are passed to the real graph
 * nodes, so the detail panel, the left panel and the keyboard keep working.
 *
 * Options (read when the mode starts; changing one restarts it):
 *   S.orbCaption  "beside" | "below" | "inside"
 *   S.orbLook     "glossy" | "glass" | "flat"
 *   S.orbSize     "uniform" | "connections"
 */
(() => {
  "use strict";
  const api = window.__proto;
  if (!api) return;
  const S = api.S;
  const NS = "http://www.w3.org/2000/svg";
  const canvas = document.querySelector("#canvas");
  const PERSPECTIVE = 1100;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const make = (tag, attrs = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v); e.append(...kids); return e; };
  const STATUS_VAR = { new: "--new", modified: "--modified", deleted: "--deleted", missing: "--missing", untouched: "--untouched", unbuilt: "--unbuilt" };
  const STATUS_LABEL = { new: "new", modified: "modified", deleted: "deleted", untouched: "unchanged", unbuilt: "not built", missing: "path missing" };
  const statusOf = (actual) => (STATUS_VAR[actual] ? actual : "unbuilt");

  // ── the data, as the flat graph has it ───────────────────────────────
  const scene = MapoScene.buildScene(MODEL.components, MODEL.groups);              // lanes and their order
  const glyphOf = new Map(MODEL.vocabulary.componentKinds.map((k) => [k.id, k.glyph]));
  const realNodeAt = new Map([...document.querySelectorAll("g.node")].map((g) => { const m = /translate\(([-\d.]+),\s*([-\d.]+)\)/.exec(g.getAttribute("transform")); return [`${+m[1]},${+m[2]}`, g]; }));
  const edges = MODEL.edges.filter((e) => scene.nodes.has(e.from) && scene.nodes.has(e.to));
  const realEdges = [...document.querySelectorAll("path.edge")];                    // same order; the legend switches them off with a class
  const connections = new Map();
  for (const e of edges) { connections.set(e.from, (connections.get(e.from) || 0) + 1); connections.set(e.to, (connections.get(e.to) || 0) + 1); }
  const concerning = (list, id) => list.filter((x) => (x.affects || []).includes(id));

  // ── options and layout ───────────────────────────────────────────────
  const oneOf = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);
  const readOptions = () => ({ caption: oneOf(S.orbCaption, ["beside", "below", "inside"], "inside"), look: oneOf(S.orbLook, ["glossy", "glass", "flat"], "glossy"), size: oneOf(S.orbSize, ["uniform", "connections"], "uniform") });
  const optionsKey = (o) => `${o.caption}|${o.look}|${o.size}`;
  // Cell sizes per caption position. A lane with more items than `rows` wraps into further columns, so a long lane stays compact.
  const GRID = { beside: { rows: 10, cellX: 216, cellY: 68, radius: 19 }, below: { rows: 8, cellX: 124, cellY: 94, radius: 21 }, inside: { rows: 8, cellX: 124, cellY: 104, radius: 38 } };
  const LANE_GAP = 70, LANE_DEPTH = 70;

  let opts = readOptions(), orbs = [], orbById = new Map(), laneBoxes = [], extent = { w: 0, h: 0 };

  function layOut() {
    const g = GRID[opts.caption], laneCount = scene.lanes.length, middle = (laneCount - 1) / 2;
    const centres = new Map();
    laneBoxes = [];
    let x = 0, tallest = 1;
    scene.lanes.forEach((lane, li) => {
      const cols = Math.ceil(lane.items.length / g.rows), rows = Math.min(g.rows, lane.items.length), z = (middle - Math.abs(li - middle)) * LANE_DEPTH;
      tallest = Math.max(tallest, rows);
      lane.items.forEach((id, j) => centres.set(id, { x: x + Math.floor(j / g.rows) * g.cellX + (opts.caption === "beside" ? 32 : g.cellX / 2), y: ((j % g.rows) - (rows - 1) / 2) * g.cellY, z, lane: li }));
      laneBoxes.push({ title: lane.label, x0: x - 14, x1: x + cols * g.cellX + 6, y0: -((rows - 1) / 2) * g.cellY - g.cellY / 2 - 34, y1: ((rows - 1) / 2) * g.cellY + g.cellY / 2 + 12, z: z - 8 });
      x += cols * g.cellX + LANE_GAP;
    });
    const total = x - LANE_GAP;
    for (const c of centres.values()) c.x -= total / 2;
    for (const b of laneBoxes) { b.x0 -= total / 2; b.x1 -= total / 2; }
    extent = { w: total + 60, h: tallest * g.cellY + 120 };
    orbs = MODEL.components.map((c) => {
      const home = centres.get(c.id), n = scene.nodes.get(c.id), radius = g.radius + (opts.size === "connections" ? Math.min(8, (connections.get(c.id) || 0) * 1.1) : 0);
      const base = { x: home.x, y: home.y, z: home.z };
      return {
        id: c.id, c, lane: home.lane, real: realNodeAt.get(`${n.x},${n.y}`), base, pos: { ...base, z: -1100 }, tgt: { ...base }, scale: 0.2, tScale: 1, alpha: 0, tAlpha: 1,
        r: radius, status: statusOf(c.derived && c.derived.actual),
        openQuestions: concerning(MODEL.questions, c.id).filter((q) => q.status !== "resolved").length, openRisks: concerning(MODEL.risks, c.id).filter((r) => r.status === "open").length,
      };
    });
    orbById = new Map(orbs.map((o) => [o.id, o]));
  }

  // ── camera ──────────────────────────────────────────────────────────
  const cam = { lx: 0, ly: 0, tlx: 0, tly: 0, tx: 0, ty: 0, k: 1, tk: 1, uz: 1, fit: 1, yaw: 0, pitch: 0.2, tyaw: 0, tpitch: 0.2, mx: 0, my: 0 };
  let W = 0, H = 0, svg = null, gSlabs = null, gEdges = null, gFx = null, gOrbs = null, stars = null, starCtx = null, hint = null;
  let running = false, builtKey = "", t0 = 0, hover = null, sel = null, lastOrder = "";
  const edgeEls = [], dots = [], slabEls = [];

  function project(X, Y, Z) {
    X -= cam.lx; Y -= cam.ly;
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cx = Math.cos(cam.pitch), sx = Math.sin(cam.pitch);
    const x1 = X * cy + Z * sy, z1 = -X * sy + Z * cy;
    const y2 = Y * cx - z1 * sx, z2 = Y * sx + z1 * cx;
    const f = PERSPECTIVE / Math.max(80, PERSPECTIVE - z2);
    return { x: W / 2 + cam.tx + x1 * f * cam.k * cam.uz, y: H / 2 + cam.ty + y2 * f * cam.k * cam.uz, f, z: z2, behind: z2 > PERSPECTIVE - 90 };
  }
  const fitZoom = () => clamp(Math.min((W - 150) / extent.w, (H - 120) / extent.h), 0.35, 1.2);

  // ── drawing the orbs ────────────────────────────────────────────────
  /** Break a name into a few short lines for a caption inside an orb: camelCase and file names split where they read naturally. */
  function nameLines(name, perLine, maxLines) {
    // mark the places where a camelCase name may break, then split after spaces, dots, dashes, slashes and those marks
    const parts = name.replace(/([a-z0-9])([A-Z])/g, "$1​$2").split(/(?<=[s.-_/​])/).filter(Boolean);
    const lines = [""];
    for (const p of parts) {
      const cur = lines[lines.length - 1];
      if (!cur || (cur + p).trim().length <= perLine) lines[lines.length - 1] = cur + p; else if (lines.length < maxLines) lines.push(p); else lines[lines.length - 1] += p;
    }
    return lines.map((l) => l.replace(/​/g, "").trim()).map((l) => (l.length > perLine ? l.slice(0, perLine - 1) + "…" : l));
  }
  const shorten = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

  function drawOrb(o) {
    const g = make("g", { class: "o-orb", tabindex: 0, role: "button", "aria-label": `${o.c.name}, ${STATUS_LABEL[o.status]}`, style: `--c: var(${STATUS_VAR[o.status]})` });
    g.append(make("title", {}, `${o.c.name}\n${o.c.kind || "component"} · ${STATUS_LABEL[o.status]}\n${o.c.path || "(no code yet)"}`));
    g.append(make("circle", { class: "o-halo", r: o.r * 1.3 }));
    g.append(make("circle", { class: "o-body" + (o.status === "unbuilt" ? " o-unbuilt" : ""), r: o.r, fill: `url(#rg-${o.status})` }));
    g.append(make("circle", { class: "o-grey-body", r: o.r, fill: "url(#rg-unbuilt)" }));
    g.append(make("ellipse", { class: "o-spec", cx: -o.r * 0.3, cy: -o.r * 0.42, rx: o.r * 0.42, ry: o.r * 0.22 }));
    const text = (cls, attrs, content) => { const t = make("text", { class: cls, ...attrs }); t.textContent = content; g.append(t); };
    const glyph = glyphOf.get(o.c.kind) || "•";
    if (opts.caption === "inside") {
      text("o-glyph", { y: -o.r * 0.5, "font-size": 12 }, glyph);
      nameLines(o.c.name, 11, 3).forEach((line, i, all) => text("o-in", { y: o.r * 0.16 + (i - (all.length - 1) / 2) * 12.5 + 4 }, line));
    } else {
      text("o-glyph", { y: o.r * 0.34, "font-size": o.r * 0.95 }, glyph);
      if (opts.caption === "beside") {
        text("o-name", { x: o.r + 11, y: -1 }, shorten(o.c.name, 24));
        text("o-sub", { x: o.r + 11, y: 13 }, `${o.c.kind || "component"} · ${STATUS_LABEL[o.status]}`);
      } else text("o-label", { y: o.r + 15 }, shorten(o.c.name, 22));
    }
    let bx = o.r * 0.78;
    for (const [n, cls, mark] of [[o.openQuestions, "o-bq", "?"], [o.openRisks, "o-br", "!"]]) if (n) {
      g.append(make("circle", { class: "o-badge " + cls, cx: bx, cy: -o.r * 0.78, r: 8.5 }));
      const t = make("text", { class: "o-bt", x: bx, y: -o.r * 0.78 + 3.4 }); t.textContent = `${mark}${n}`; g.append(t);
      bx -= 19;
    }
    const choose = () => o.real && o.real.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    g.addEventListener("click", choose);
    g.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); choose(); } });
    g.addEventListener("pointerenter", () => { hover = o.id; });
    g.addEventListener("pointerleave", () => { if (hover === o.id) hover = null; });
    o.g = g; gOrbs.append(g);
  }

  function build() {
    W = canvas.clientWidth; H = canvas.clientHeight; cam.fit = fitZoom();
    svg = make("svg", { id: "orbs", class: `look-${opts.look} cap-${opts.caption}`, width: W, height: H, role: "group", "aria-label": "Component graph as orbs" });
    const defs = make("defs");
    for (const [status, v] of Object.entries(STATUS_VAR)) {
      defs.append(make("radialGradient", { id: `rg-${status}`, cx: "36%", cy: "30%", r: "78%" },
        make("stop", { offset: "0", style: `stop-color: color-mix(in srgb, var(${v}) 45%, #fff)` }),
        make("stop", { offset: ".5", style: `stop-color: var(${v})` }),
        make("stop", { offset: "1", style: `stop-color: color-mix(in srgb, var(${v}) 52%, #000)` })));
    }
    svg.append(defs);
    gSlabs = make("g", { class: "o-slabs" }); gEdges = make("g", { class: "o-edges" }); gFx = make("g", { class: "o-fx" }); gOrbs = make("g", { class: "o-orbs" });
    svg.append(gSlabs, gEdges, gFx, gOrbs);
    slabEls.length = 0;
    for (const b of laneBoxes) {
      const path = make("path", { class: "o-slab" }), title = make("text", { class: "o-lane" }); title.textContent = b.title;
      gSlabs.append(path, title); slabEls.push({ b, path, title });
    }
    edgeEls.length = 0;
    for (const e of edges) {
      const path = make("path", { class: "o-edge", style: `stroke: var(--dim-${e.dimension}, var(--untouched))` });
      const label = make("text", { class: "o-etype" }); label.textContent = e.type;
      gEdges.append(path, label);
      edgeEls.push({ e, path, label, a: orbById.get(e.from), b: orbById.get(e.to), real: realEdges[edgeEls.length] });
    }
    orbs.forEach(drawOrb);
    dots.length = 0;
    for (let i = 0; i < 14; i++) { const d = make("circle", { class: "o-dot", r: 3.2 }); d.style.display = "none"; gFx.append(d); dots.push(d); }
    canvas.append(svg);
    hint = document.createElement("div"); hint.className = "o-hint"; hint.textContent = "Hover an orb to see what it connects to · click to open it · Esc to clear"; canvas.append(hint);
    stars = document.createElement("canvas"); stars.className = "o-stars"; stars.width = W; stars.height = H; starCtx = stars.getContext("2d"); canvas.prepend(stars);
    svg.addEventListener("pointerdown", onDown); svg.addEventListener("pointermove", onMove);
    svg.addEventListener("pointerup", onUp); svg.addEventListener("pointercancel", onUp);
    svg.addEventListener("wheel", onWheel, { passive: false }); svg.addEventListener("dblclick", (e) => { if (!e.target.closest(".o-orb")) reset(); });
  }

  // ── what is selected, and where everything should go ────────────────
  const starField = Array.from({ length: 110 }, () => ({ x: Math.random(), y: Math.random(), d: Math.random(), tw: Math.random() * 6 }));
  function readSelection() {
    const has = (o, cls) => !!(o.real && o.real.classList.contains(cls));
    const selected = orbs.filter((o) => has(o, "sel")), ring = orbs.filter((o) => has(o, "ring")), dimmed = orbs.filter((o) => has(o, "dim"));
    let next = { mode: "none", key: "none" };
    if (selected.length === 1 && !ring.length) next = { mode: "focus", id: selected[0].id, key: "f:" + selected[0].id };
    else if (selected.length || ring.length) { const ids = [...selected, ...ring].map((o) => o.id); next = { mode: "group", ids, key: "g:" + ids.join(",") }; }
    else if (dimmed.length && dimmed.length < orbs.length) next = { mode: "filter", ids: orbs.filter((o) => !has(o, "dim")).map((o) => o.id), key: "d:" + dimmed.length };
    if (!sel || sel.key !== next.key) sel = { ...next, t: performance.now() };
  }
  new MutationObserver(() => { if (running) readSelection(); }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["class"] });
  function neighbours(id) {
    const outs = [], ins = [];
    for (const e of edges) { if (e.from === id && e.to !== id && !outs.includes(e.to)) outs.push(e.to); if (e.to === id && e.from !== id && !ins.includes(e.from) && !outs.includes(e.from)) ins.push(e.from); }
    return { ins: ins.filter((x) => !outs.includes(x)), outs };
  }
  /**
   * What is emphasised right now: the orb under the pointer and what it is connected to, else what is selected (an orb and its connections,
   * or the components a question, risk, flow or commit concerns). Returns null when nothing is.
   */
  function emphasis() {
    if (hover && orbById.has(hover)) { const { ins, outs } = neighbours(hover); return { focus: hover, set: new Set([hover, ...ins, ...outs]) }; }
    if (!sel) return null;
    if (sel.mode === "focus") { const { ins, outs } = neighbours(sel.id); return { focus: sel.id, set: new Set([sel.id, ...ins, ...outs]) }; }
    if (sel.mode === "group" || sel.mode === "filter") return { focus: null, set: new Set(sel.ids) };
    return null;
  }

  // ── pointer: pan, wheel, parallax ───────────────────────
  let drag = null;
  const onDown = (e) => { if (e.target.closest(".o-orb") || e.button !== 0) return; drag = { x: e.clientX, y: e.clientY, tx: cam.tx, ty: cam.ty }; svg.setPointerCapture(e.pointerId); canvas.classList.add("panning"); };
  const onMove = (e) => {
    const r = canvas.getBoundingClientRect();
    if (drag) { cam.tx = drag.tx + e.clientX - drag.x; cam.ty = drag.ty + e.clientY - drag.y; return; }
    cam.mx = ((e.clientX - r.left) / r.width - 0.5) * 2; cam.my = ((e.clientY - r.top) / r.height - 0.5) * 2;
  };
  const onUp = () => { drag = null; canvas.classList.remove("panning"); };
  const onWheel = (e) => { e.preventDefault(); cam.uz = clamp(cam.uz * Math.exp(-e.deltaY * 0.0012), 0.3, 3); };
  function reset() { cam.tx = 0; cam.ty = 0; cam.uz = 1; }
  for (const [id, factor] of [["zoomIn", 1.18], ["zoomOut", 1 / 1.18]]) document.getElementById(id).addEventListener("click", () => { if (running) cam.uz = clamp(cam.uz * factor, 0.3, 3); });
  document.getElementById("zoomFit").addEventListener("click", () => { if (running) reset(); });

  // ── one frame ────────────────────────────────────────────────────────
  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    if (!sel) readSelection();
    const emph = emphasis(), resting = !emph && !drag;
    cam.tyaw = cam.mx * 0.2 + (S.orbit && resting ? Math.sin(now / 5200) * 0.07 : 0);
    cam.tpitch = 0.2 - cam.my * 0.09 + (S.orbit && resting ? Math.cos(now / 7000) * 0.025 : 0);
    for (const k of ["yaw", "pitch"]) cam[k] += (cam["t" + k] - cam[k]) * 0.06;
    cam.k += (cam.fit - cam.k) * 0.08;

    const entering = now - t0 <= 2600;
    for (const o of orbs) {
      const inSet = !emph || emph.set.has(o.id);
      o.tScale = !emph ? 1 : o.id === emph.focus ? 1.42 : inSet ? 1.12 : 0.94;
      o.tAlpha = !emph || inSet ? 1 : 0.62;
      const live = !entering || now - t0 > o.lane * 160 + (o.base.y + 800) * 0.1;      // at the start the orbs arrive from the back, lane by lane; after that they never move
      const rate = live ? 0.1 : 0;
      for (const k of ["x", "y", "z"]) o.pos[k] += (o.base[k] - o.pos[k]) * rate;
      o.scale += (o.tScale - o.scale) * (live ? 0.16 : 0);
      o.alpha += (o.tAlpha - o.alpha) * (live ? 0.12 : 0);
    }
    const at = new Map(orbs.map((o) => [o.id, project(o.pos.x, o.pos.y, o.pos.z)]));

    // the lanes, as glass slabs; they step back when something is in focus
    for (const s of slabEls) {
      const q = [[s.b.x0, s.b.y0], [s.b.x1, s.b.y0], [s.b.x1, s.b.y1], [s.b.x0, s.b.y1]].map(([x, y]) => project(x, y, s.b.z));
      s.path.setAttribute("d", q.some((p) => p.behind) ? "" : "M" + q.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join("L") + "Z");
      s.path.style.opacity = "1";
      const t = project(s.b.x0 + 14, s.b.y0 + 22, s.b.z);
      s.title.setAttribute("transform", `translate(${t.x.toFixed(1)},${t.y.toFixed(1)}) scale(${(t.f * cam.k * cam.uz).toFixed(3)})`);
      s.title.style.opacity = "1";
    }

    // the orbs, far to near
    const lift = (o) => (emph && o.id === emph.focus ? 6000 : emph && emph.set.has(o.id) ? 3000 : 0);
    const order = [...orbs].sort((a, b) => at.get(a.id).z + lift(a) - (at.get(b.id).z + lift(b))), key = order.map((o) => o.id).join("|");
    if (key !== lastOrder) { order.forEach((o) => gOrbs.append(o.g)); lastOrder = key; }
    for (const o of orbs) {
      const p = at.get(o.id), sc = p.f * cam.k * cam.uz * o.scale, fog = clamp(1 - Math.max(0, -p.z) / 1500, 0.35, 1), a = p.behind ? 0 : clamp(o.alpha * fog, 0, 1);
      o.g.setAttribute("transform", `translate(${p.x.toFixed(1)},${p.y.toFixed(1)}) scale(${sc.toFixed(3)})`);
      o.g.style.opacity = a.toFixed(2);
      o.g.style.pointerEvents = a < 0.08 ? "none" : "";
      o.g.classList.toggle("o-sel", !!emph && o.id === emph.focus);
      o.g.classList.toggle("o-rel", !!emph && emph.set.has(o.id) && o.id !== emph.focus);
      o.g.classList.toggle("o-grey", !!emph && !emph.set.has(o.id));
      o.g.style.setProperty("--text-fade", String(clamp((sc - 0.4) * 2.4, 0, 1)));
    }

    // the connections: arched curves, lit when they touch what is in focus
    let used = 0;
    for (const ed of edgeEls) {
      if (ed.real && ed.real.classList.contains("off")) { ed.path.style.display = "none"; ed.label.style.display = "none"; continue; }    // switched off in the legend
      ed.path.style.display = "";
      const lit = !!emph && (emph.focus ? ed.e.from === emph.focus || ed.e.to === emph.focus : emph.set.has(ed.e.from) && emph.set.has(ed.e.to));
      const dimmed = !!emph && !lit, A = ed.a.pos, B = ed.b.pos, lift = 60 + Math.hypot(A.x - B.x, A.y - B.y) * 0.18, pts = [];
      for (let i = 0; i <= 18; i++) {
        const t = i / 18, u = 1 - t;
        pts.push(project(u * u * A.x + 2 * u * t * ((A.x + B.x) / 2) + t * t * B.x, u * u * A.y + 2 * u * t * ((A.y + B.y) / 2) + t * t * B.y, u * u * A.z + 2 * u * t * ((A.z + B.z) / 2 + lift) + t * t * B.z));
      }
      const hidden = pts.some((q) => q.behind);
      ed.path.setAttribute("d", hidden ? "" : "M" + pts.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join("L"));
      ed.path.classList.toggle("lit", lit); ed.path.classList.toggle("o-planned", ed.a.status === "unbuilt" || ed.b.status === "unbuilt");
      ed.path.style.opacity = String(Math.min(ed.a.alpha, ed.b.alpha) * (lit ? 1 : dimmed ? 0.1 : 0.26));
      ed.label.style.display = lit && !hidden ? "" : "none";
      if (lit && !hidden) { const m = pts[9]; ed.label.setAttribute("x", m.x.toFixed(1)); ed.label.setAttribute("y", (m.y - 7).toFixed(1)); }
      if (lit && !hidden && used < dots.length) {
        const d = dots[used++], t = ((now / 1500) + edgeEls.indexOf(ed) * 0.31) % 1, q = pts[Math.min(18, Math.round(t * 18))];
        d.style.display = ""; d.setAttribute("cx", q.x.toFixed(1)); d.setAttribute("cy", q.y.toFixed(1)); d.style.fill = getComputedStyle(ed.path).stroke;
      }
    }
    for (; used < dots.length; used++) dots[used].style.display = "none";
    hint.style.opacity = emph || now - t0 < 4000 ? "0" : "0.75";
    drawStars(now);
  }
  function drawStars(now) {
    starCtx.clearRect(0, 0, W, H);
    const light = /^#[ef]/.test(getComputedStyle(document.documentElement).getPropertyValue("--bg").trim().toLowerCase());
    for (const s of starField) {
      const par = 0.3 + s.d * 1.6;
      const x = (((s.x * W - cam.yaw * 520 * par - cam.lx * 0.05 * par + cam.tx * 0.1 * par) % W) + W) % W;
      const y = (((s.y * H + cam.pitch * 320 * par - cam.ly * 0.05 * par + cam.ty * 0.1 * par) % H) + H) % H;
      const a = (0.12 + 0.26 * s.d) * (0.75 + 0.25 * Math.sin(now / 900 + s.tw));
      starCtx.fillStyle = `rgba(${light ? "70,90,130" : "190,210,255"},${a.toFixed(2)})`; starCtx.fillRect(x, y, 0.8 + s.d * 1.4, 0.8 + s.d * 1.4);
    }
  }

  // ── on and off ───────────────────────────────────────────────────────
  function start() {
    opts = readOptions(); builtKey = optionsKey(opts); layOut(); build();
    running = true; t0 = performance.now(); sel = null; lastOrder = "";
    cam.tx = 0; cam.ty = 0; cam.uz = 1; cam.k = cam.fit;
    requestAnimationFrame(frame);
  }
  function stop() { running = false; for (const el of [svg, stars, hint]) if (el) el.remove(); svg = stars = hint = null; }
  function set(on) {
    if (on && !running) start();
    else if (on && running && optionsKey(readOptions()) !== builtKey) { stop(); start(); }     // an orb option changed: start again with it
    else if (!on && running) stop();
  }
  new ResizeObserver(() => { if (!running) return; W = canvas.clientWidth; H = canvas.clientHeight; cam.fit = fitZoom(); svg.setAttribute("width", W); svg.setAttribute("height", H); stars.width = W; stars.height = H; }).observe(canvas);
  window.__orbs = { set, cam, project, get orbs() { return orbs; }, get sel() { return sel; }, get emphasis() { return emphasis(); }, get running() { return running; }, get options() { return opts; } };
  if (S.orbs) set(true);
})();
