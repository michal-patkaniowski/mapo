/* PROTOTYPE of the "immersive" look: the components as orbs in a small 3D space instead of boxes in lanes.
 *
 * It draws from the SAME scene as the flat graph (positions come from MapoScene.buildScene, the data from MODEL), so the data and the
 * geometry are untouched: only the renderer differs. Selecting an orb sends it toward the viewer, then the camera steps back and the
 * components it is connected to settle around it (what it depends on on the left, what depends on it on the right) with their
 * connections lit. It sends the real click to the real node, so the detail panel, the left panel and the keyboard keep working.
 */
(() => {
  "use strict";
  const api = window.__proto;
  if (!api) return;
  const S = api.S;
  const NS = "http://www.w3.org/2000/svg";
  const canvas = document.querySelector("#canvas");
  const P = 1100;                                   // perspective distance
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mk = (tag, attrs = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v); e.append(...kids); return e; };
  const STATUS_VAR = { new: "--new", modified: "--modified", deleted: "--deleted", missing: "--missing", untouched: "--untouched" };
  const statusOf = (a) => (STATUS_VAR[a] ? a : "unbuilt");

  const scene = MapoScene.buildScene(MODEL.components, MODEL.groups);
  const glyphOf = new Map(MODEL.vocabulary.componentKinds.map((k) => [k.id, k.glyph]));
  const byPos = new Map([...document.querySelectorAll("g.node")].map((g) => { const m = /translate\(([-\d.]+),\s*([-\d.]+)\)/.exec(g.getAttribute("transform")); return [`${+m[1]},${+m[2]}`, g]; }));
  const edges = MODEL.edges.filter((e) => scene.nodes.has(e.from) && scene.nodes.has(e.to));
  const deg = new Map();
  for (const e of edges) { deg.set(e.from, (deg.get(e.from) || 0) + 1); deg.set(e.to, (deg.get(e.to) || 0) + 1); }
  const laneCount = scene.lanes.length, mid = (laneCount - 1) / 2;
  const affecting = (list, id) => list.filter((x) => (x.affects || []).includes(id));

  // The immersive look may lay the orbs out its own way: same lanes in the same order, but a long lane wraps into several columns
  // instead of one very tall one, so a big map stays a compact cluster you can look into. The data and the flat scene are untouched.
  const ROWS = 7, CELLX = 98, CELLY = 86, LANEGAP = 78;
  const lay = new Map();
  let ext = { w: 0, h: 0 };
  {
    let x = 0, maxRows = 1;
    scene.lanes.forEach((l, li) => {
      const cols = Math.ceil(l.items.length / ROWS), rows = Math.min(ROWS, l.items.length);
      maxRows = Math.max(maxRows, rows);
      l.items.forEach((id, j) => lay.set(id, { x: x + Math.floor(j / ROWS) * CELLX + CELLX / 2, y: ((j % ROWS) - (Math.min(ROWS, l.items.length) - 1) / 2) * CELLY, lane: li }));
      x += cols * CELLX + LANEGAP;
    });
    const total = x - LANEGAP;
    for (const p of lay.values()) p.x -= total / 2;
    ext = { w: total + CELLX, h: maxRows * CELLY + 60 };
  }
  const orbs = MODEL.components.map((c) => {
    const n = scene.nodes.get(c.id), p = lay.get(c.id);
    const base = { x: p.x, y: p.y, z: (mid - Math.abs(p.lane - mid)) * 70 };
    return {
      id: c.id, c, lane: n.lane, el: byPos.get(`${n.x},${n.y}`), base, pos: { ...base, z: -1100 }, tgt: { ...base }, s: 0.2, ts: 1, a: 0, ta: 1,
      r: 14 + Math.min(11, (deg.get(c.id) || 0) * 1.3), status: statusOf(c.derived && c.derived.actual),
      oq: affecting(MODEL.questions, c.id).filter((q) => q.status !== "resolved").length, or: affecting(MODEL.risks, c.id).filter((r) => r.status === "open").length,
    };
  });
  const orbOf = new Map(orbs.map((o) => [o.id, o]));
  const origEdges = [...document.querySelectorAll("path.edge")];   // the real edges, same order: the legend switches them with a class

  // ── camera ──────────────────────────────────────────────────────────
  const cam = { lx: 0, ly: 0, tlx: 0, tly: 0, tx: 0, ty: 0, k: 1, tk: 1, uz: 1, fit: 1, yaw: 0, pitch: 0.2, tyaw: 0, tpitch: 0.2, mx: 0, my: 0 };
  let W = 0, H = 0, svg = null, gEdges = null, gOrbs = null, gFx = null, stars = null, sctx = null, running = false, t0 = 0, hover = null, sel = null, lastOrder = "", peek = false, hint = null;
  const edgeEls = [], fxDots = [];

  function project(X, Y, Z) {
    X -= cam.lx; Y -= cam.ly;
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cx = Math.cos(cam.pitch), sx = Math.sin(cam.pitch);
    const x1 = X * cy + Z * sy, z1 = -X * sy + Z * cy;
    const y2 = Y * cx - z1 * sx, z2 = Y * sx + z1 * cx;
    const f = P / Math.max(80, P - z2);
    return { x: W / 2 + cam.tx + x1 * f * cam.k * cam.uz, y: H / 2 + cam.ty + y2 * f * cam.k * cam.uz, f, z: z2, behind: z2 > P - 90 };
  }

  // ── building the drawing ────────────────────────────────────────────
  const fitK = () => clamp(Math.min((W - 170) / ext.w, (H - 130) / ext.h), 0.4, 1.2);
  function build() {
    W = canvas.clientWidth; H = canvas.clientHeight; cam.fit = fitK();
    svg = mk("svg", { id: "orbs", width: W, height: H, role: "group", "aria-label": "Component graph as orbs" });
    const defs = mk("defs");
    for (const [st, v] of Object.entries({ ...STATUS_VAR, unbuilt: "--unbuilt" })) {
      defs.append(mk("radialGradient", { id: `rg-${st}`, cx: "36%", cy: "30%", r: "78%" },
        mk("stop", { offset: "0", style: `stop-color: color-mix(in srgb, var(${v}) 45%, #fff)` }),
        mk("stop", { offset: ".5", style: `stop-color: var(${v})` }),
        mk("stop", { offset: "1", style: `stop-color: color-mix(in srgb, var(${v}) 52%, #000)` })));
    }
    svg.append(defs);
    gEdges = mk("g", { class: "o-edges" }); gOrbs = mk("g", { class: "o-orbs" }); gFx = mk("g", { class: "o-fx" });
    svg.append(gEdges, gFx, gOrbs);
    edgeEls.length = 0;
    for (const e of edges) {
      const path = mk("path", { class: "o-edge", style: `stroke: var(--dim-${e.dimension}, var(--untouched))` });
      const label = mk("text", { class: "o-etype" }); label.textContent = e.type;
      gEdges.append(path, label);
      edgeEls.push({ e, path, label, a: orbOf.get(e.from), b: orbOf.get(e.to), orig: origEdges[edgeEls.length] });
    }
    for (const o of orbs) {
      const g = mk("g", { class: "o-orb", tabindex: 0, role: "button", "aria-label": `${o.c.name}, ${o.status}` });
      g.append(mk("title", {}, `${o.c.name}\n${o.c.path || "(no code yet)"}`));
      g.append(mk("circle", { class: "o-halo", r: o.r * 1.7, style: `fill: var(${STATUS_VAR[o.status] || "--unbuilt"})` }));
      g.append(mk("circle", { class: "o-body" + (o.status === "unbuilt" ? " o-unbuilt" : ""), r: o.r, fill: `url(#rg-${o.status})` }));
      g.append(mk("ellipse", { class: "o-spec", cx: -o.r * 0.3, cy: -o.r * 0.42, rx: o.r * 0.42, ry: o.r * 0.22 }));
      const gl = mk("text", { class: "o-glyph", y: o.r * 0.32, "font-size": o.r * 0.95 }); gl.textContent = glyphOf.get(o.c.kind) || "•"; g.append(gl);
      const lb = mk("text", { class: "o-label", y: o.r + 15 }); lb.textContent = o.c.name.length > 22 ? o.c.name.slice(0, 21) + "…" : o.c.name; g.append(lb);
      let bx = o.r * 0.78;
      for (const [n, cls, mark] of [[o.oq, "o-bq", "?"], [o.or, "o-br", "!"]]) if (n) {
        g.append(mk("circle", { class: "o-badge " + cls, cx: bx, cy: -o.r * 0.78, r: 8.5 }), Object.assign(mk("text", { class: "o-bt", x: bx, y: -o.r * 0.78 + 3.4 }), { textContent: `${mark}${n}` }));
        bx -= 19;
      }
      g.addEventListener("click", () => o.el && o.el.dispatchEvent(new MouseEvent("click", { bubbles: true })));
      g.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); o.el && o.el.dispatchEvent(new MouseEvent("click", { bubbles: true })); } });
      g.addEventListener("pointerenter", () => { hover = o.id; });
      g.addEventListener("pointerleave", () => { if (hover === o.id) hover = null; });
      o.g = g; o.body = g.querySelector(".o-body"); gOrbs.append(g);
    }
    for (let i = 0; i < 14; i++) { const d = mk("circle", { class: "o-dot", r: 3.2 }); d.style.display = "none"; gFx.append(d); fxDots.push(d); }
    canvas.append(svg);
    hint = document.createElement("div"); hint.className = "o-hint"; hint.textContent = "Move over the background to see everything · click an orb to focus on it · Esc to clear"; canvas.append(hint);
    stars = document.createElement("canvas"); stars.className = "o-stars"; stars.width = W; stars.height = H; sctx = stars.getContext("2d");
    canvas.prepend(stars);
    svg.addEventListener("pointerdown", onDown); svg.addEventListener("pointermove", onMove); svg.addEventListener("pointerleave", () => { peek = false; }); svg.addEventListener("pointerup", onUp); svg.addEventListener("pointercancel", onUp);
    svg.addEventListener("wheel", onWheel, { passive: false }); svg.addEventListener("dblclick", (e) => { if (!e.target.closest(".o-orb")) reset(); });
  }

  // ── what is selected, and where everything should go ────────────────
  const starField = Array.from({ length: 170 }, () => ({ x: Math.random(), y: Math.random(), d: Math.random(), tw: Math.random() * 6 }));
  function readSelection() {
    const cls = (o) => (o.el ? o.el.classList : { contains: () => false });
    const selected = orbs.filter((o) => cls(o).contains("sel")), ring = orbs.filter((o) => cls(o).contains("ring"));
    const dim = orbs.filter((o) => cls(o).contains("dim"));
    let next = { mode: "none", key: "none" };
    if (selected.length === 1 && !ring.length) next = { mode: "focus", id: selected[0].id, key: "f:" + selected[0].id };
    else if (selected.length || ring.length) next = { mode: "group", ids: [...selected, ...ring].map((o) => o.id), key: "g:" + [...selected, ...ring].map((o) => o.id).join(",") };
    else if (dim.length && dim.length < orbs.length) next = { mode: "filter", ids: orbs.filter((o) => !cls(o).contains("dim")).map((o) => o.id), key: "d:" + dim.length };
    if (!sel || sel.key !== next.key) { sel = { ...next, t: performance.now() }; peek = false; }
  }
  new MutationObserver(() => readSelection()).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["class"], attributeOldValue: false });
  function neighbours(id) {
    const outs = [], ins = [];
    for (const e of edges) { if (e.from === id && e.to !== id && !outs.includes(e.to)) outs.push(e.to); if (e.to === id && e.from !== id && !ins.includes(e.from) && !outs.includes(e.from)) ins.push(e.from); }
    return { ins: ins.filter((x) => !outs.includes(x)), outs };
  }
  function aim(now) {
    const age = now - sel.t, phaseB = age > 560;           // A: it comes to you. B: the camera steps back and its connections settle around it.
    for (const o of orbs) { o.tgt = { ...o.base }; o.ts = 1; o.ta = 1; }
    cam.tlx = 0; cam.tly = 0; cam.tk = cam.fit;                    // at rest the whole map fits the stage
    if (peek && sel.mode !== "none") {                              // looking around: everything back in place and clearly visible, the focus only marked
      const rel = related();
      for (const o of orbs) { o.ta = rel.has(o.id) ? 1 : 0.9; o.ts = rel.has(o.id) ? 1.18 : 1; }
      if (sel.mode === "focus") orbOf.get(sel.id).ts = 1.4;
      return;
    }
    if (sel.mode === "focus") {
      const f = orbOf.get(sel.id), { ins, outs } = neighbours(sel.id), near = new Set([...ins, ...outs]);
      cam.tlx = f.base.x; cam.tly = f.base.y; cam.tk = phaseB ? 0.92 : 1.18;
      f.tgt = { x: f.base.x, y: f.base.y, z: phaseB ? 150 : 430 }; f.ts = phaseB ? 1.55 : 2.2;
      const place = (list, centre) => {
        const n = list.length; if (!n) return;
        const R = Math.max(190, (105 * (n - 1)) / 2.5), span = Math.min(2.5, (105 * (n - 1)) / R);
        list.forEach((id, i) => {
          const o = orbOf.get(id), th = centre + (n === 1 ? 0 : -span / 2 + (span * i) / (n - 1));
          o.tgt = phaseB ? { x: f.base.x + R * Math.cos(th), y: f.base.y + R * Math.sin(th) * 0.9, z: 70 + (i % 2) * 30 } : { ...o.base, z: o.base.z + 50 };
          o.ts = phaseB ? 1.15 : 1.05;
        });
      };
      place(outs, 0); place(ins, Math.PI);
      for (const o of orbs) if (o !== f && !near.has(o.id)) { o.tgt = { ...o.base, z: o.base.z - 260 }; o.ts = 0.8; o.ta = 0.2; }
    } else if (sel.mode === "group") {
      const set = new Set(sel.ids), list = sel.ids.map((i) => orbOf.get(i));
      cam.tlx = list.reduce((a, o) => a + o.base.x, 0) / list.length; cam.tly = list.reduce((a, o) => a + o.base.y, 0) / list.length;
      for (const o of orbs) { if (set.has(o.id)) { o.tgt = { ...o.base, z: o.base.z + 140 }; o.ts = 1.3; } else { o.tgt = { ...o.base, z: o.base.z - 200 }; o.ts = 0.85; o.ta = 0.22; } }
    } else if (sel.mode === "filter") {
      const set = new Set(sel.ids);
      for (const o of orbs) if (!set.has(o.id)) { o.tgt = { ...o.base, z: o.base.z - 160 }; o.ta = 0.2; o.ts = 0.85; }
    }
  }
  const related = () => {
    const out = new Set();
    if (!sel) return out;
    if (sel.mode === "focus") { out.add(sel.id); const { ins, outs } = neighbours(sel.id); ins.concat(outs).forEach((x) => out.add(x)); }
    else if (sel.mode === "group" || sel.mode === "filter") sel.ids.forEach((x) => out.add(x));
    return out;
  };

  // ── pointer: pan, wheel, parallax ───────────────────────────────────
  let drag = null;
  const onDown = (e) => { if (e.target.closest(".o-orb") || e.button !== 0) return; drag = { x: e.clientX, y: e.clientY, tx: cam.tx, ty: cam.ty }; svg.setPointerCapture(e.pointerId); canvas.classList.add("panning"); };
  const onMove = (e) => {
    const r = canvas.getBoundingClientRect();
    if (drag) { cam.tx = drag.tx + e.clientX - drag.x; cam.ty = drag.ty + e.clientY - drag.y; return; }
    cam.mx = ((e.clientX - r.left) / r.width - 0.5) * 2; cam.my = ((e.clientY - r.top) / r.height - 0.5) * 2;
    // over the empty background: let the focus step aside so every orb is in view and can be chosen; it stays like that until the pointer leaves the stage or something is chosen
    if (sel && sel.mode !== "none" && !e.target.closest(".o-orb")) peek = true;
  };
  const onUp = () => { drag = null; canvas.classList.remove("panning"); };
  const onWheel = (e) => { e.preventDefault(); cam.uz = clamp(cam.uz * Math.exp(-e.deltaY * 0.0012), 0.3, 3); };
  function reset() { cam.tx = 0; cam.ty = 0; cam.uz = 1; }
  for (const [id, f] of [["zoomIn", 1.18], ["zoomOut", 1 / 1.18]]) document.getElementById(id).addEventListener("click", () => { if (running) cam.uz = clamp(cam.uz * f, 0.3, 3); });
  document.getElementById("zoomFit").addEventListener("click", () => { if (running) reset(); });

  // ── the frame ────────────────────────────────────────────────────────
  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    if (!sel) readSelection();
    aim(now);
    const idle = S.orbit && !drag && sel.mode === "none" ? Math.sin(now / 5200) * 0.12 : 0;
    cam.tyaw = cam.mx * 0.22 + idle; cam.tpitch = 0.2 - cam.my * 0.1 + (S.orbit && sel.mode === "none" ? Math.cos(now / 7000) * 0.03 : 0);
    for (const k of ["yaw", "pitch"]) cam[k] += (cam["t" + k] - cam[k]) * 0.06;
    cam.lx += (cam.tlx - cam.lx) * 0.07; cam.ly += (cam.tly - cam.ly) * 0.07;
    cam.k += (cam.tk - cam.k) * 0.08;

    const rel = related();
    const entranceDone = now - t0 > 2600;
    for (const o of orbs) {
      const wait = entranceDone ? 0 : o.lane * 160 + (o.base.y + 800) * 0.1;
      const live = now - t0 > wait;
      const rate = live ? 0.1 : 0;
      for (const k of ["x", "y", "z"]) o.pos[k] += (o.tgt[k] - o.pos[k]) * rate;
      o.s += ((o.ts * (hover === o.id ? 1.14 : 1)) - o.s) * (live ? 0.12 : 0); o.a += (o.ta - o.a) * (live ? 0.1 : 0);
    }
    const P_ = new Map();
    for (const o of orbs) P_.set(o.id, project(o.pos.x, o.pos.y, o.pos.z));

    // orbs, far to near
    const order = [...orbs].sort((a, b) => P_.get(a.id).z - P_.get(b.id).z);
    const key = order.map((o) => o.id).join("|");
    if (key !== lastOrder) { order.forEach((o) => gOrbs.append(o.g)); lastOrder = key; }
    const focusId = sel.mode === "focus" ? sel.id : null;
    for (const o of orbs) {
      const p = P_.get(o.id), sc = p.f * cam.k * cam.uz * o.s;
      const fog = clamp(1 - Math.max(0, -p.z) / 1500, 0.35, 1);
      const alpha = p.behind ? 0 : clamp(o.a * fog, 0, 1);
      o.g.setAttribute("transform", `translate(${p.x.toFixed(1)},${p.y.toFixed(1)}) scale(${sc.toFixed(3)})`);
      o.g.style.opacity = alpha.toFixed(2);
      o.g.style.pointerEvents = alpha < 0.08 ? "none" : "";
      o.g.classList.toggle("o-sel", o.id === focusId);
      o.g.classList.toggle("o-rel", rel.has(o.id) && o.id !== focusId);
      o.g.classList.toggle("o-off", !!sel && sel.mode !== "none" && !rel.has(o.id));
      o.g.querySelector(".o-label").style.opacity = String(clamp((sc - 0.45) * 2.2, 0, 1));
    }

    // connections: arched curves, lit when they touch what is in focus
    let dot = 0;
    for (const ed of edgeEls) {
      const a = ed.a, b = ed.b;
      if (ed.orig && ed.orig.classList.contains("off")) { ed.path.style.display = "none"; ed.label.style.display = "none"; continue; }   // switched off in the legend
      ed.path.style.display = "";
      const lit = focusId ? (ed.e.from === focusId || ed.e.to === focusId) : (sel.mode === "group" && sel.ids.includes(ed.e.from) && sel.ids.includes(ed.e.to));
      const dimmed = (sel.mode !== "none") && !lit, planned = !a.c.derived || a.status === "unbuilt" || b.status === "unbuilt";
      const A = a.pos, B = b.pos, lift = 60 + Math.hypot(A.x - B.x, A.y - B.y) * 0.18;
      const pts = [];
      for (let i = 0; i <= 18; i++) {
        const t = i / 18, u = 1 - t;
        const x = u * u * A.x + 2 * u * t * ((A.x + B.x) / 2) + t * t * B.x, y = u * u * A.y + 2 * u * t * ((A.y + B.y) / 2) + t * t * B.y, z = u * u * A.z + 2 * u * t * ((A.z + B.z) / 2 + lift) + t * t * B.z;
        pts.push(project(x, y, z));
      }
      const hidden = pts.some((q) => q.behind);
      ed.path.setAttribute("d", hidden ? "" : "M" + pts.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join("L"));
      ed.path.classList.toggle("lit", lit); ed.path.classList.toggle("o-dimmed", dimmed); ed.path.classList.toggle("o-planned", planned);
      ed.path.style.opacity = String(Math.min(a.a, b.a) * (lit ? 1 : dimmed ? 0.12 : 0.34));
      ed.label.style.display = lit && !hidden ? "" : "none";
      if (lit && !hidden) { const m = pts[9]; ed.label.setAttribute("x", m.x.toFixed(1)); ed.label.setAttribute("y", (m.y - 7).toFixed(1)); }
      if (lit && !hidden && dot < fxDots.length) {
        const d = fxDots[dot++], t = ((now / 1500) + edgeEls.indexOf(ed) * 0.31) % 1, q = pts[Math.min(18, Math.round(t * 18))];
        d.style.display = ""; d.setAttribute("cx", q.x.toFixed(1)); d.setAttribute("cy", q.y.toFixed(1)); d.style.fill = getComputedStyle(ed.path).stroke;
      }
    }
    for (; dot < fxDots.length; dot++) fxDots[dot].style.display = "none";
    hint.style.opacity = sel.mode !== "none" && !peek && now - sel.t > 1800 ? "0.9" : "0";
    drawStars(now);
  }
  function drawStars(now) {
    sctx.clearRect(0, 0, W, H);
    const light = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim().toLowerCase();
    const col = /^#(f|e)/.test(light) ? "70,90,130" : "190,210,255";
    for (const s of starField) {
      const par = 0.3 + s.d * 1.6;
      const x = (((s.x * W - cam.yaw * 520 * par - cam.lx * 0.05 * par + cam.tx * 0.1 * par) % W) + W) % W;
      const y = (((s.y * H + cam.pitch * 320 * par - cam.ly * 0.05 * par + cam.ty * 0.1 * par) % H) + H) % H;
      const a = (0.18 + 0.35 * s.d) * (0.75 + 0.25 * Math.sin(now / 900 + s.tw));
      sctx.fillStyle = `rgba(${col},${a.toFixed(2)})`; sctx.fillRect(x, y, 0.8 + s.d * 1.5, 0.8 + s.d * 1.5);
    }
  }

  // ── on and off ───────────────────────────────────────────────────────
  function set(on) {
    if (on && !running) {
      build(); running = true; t0 = performance.now(); sel = null; lastOrder = ""; cam.tx = 0; cam.ty = 0; cam.uz = 1; cam.k = cam.tk = cam.fit; cam.lx = cam.tlx = 0; cam.ly = cam.tly = 0;
      for (const o of orbs) { o.pos = { ...o.base, z: -1100 }; o.s = 0.2; o.a = 0; }
      requestAnimationFrame(frame);
    } else if (!on && running) {
      running = false; svg.remove(); stars.remove(); hint.remove(); svg = null; stars = null; hint = null;
    }
  }
  new ResizeObserver(() => { if (!running) return; W = canvas.clientWidth; H = canvas.clientHeight; cam.fit = fitK(); svg.setAttribute("width", W); svg.setAttribute("height", H); stars.width = W; stars.height = H; }).observe(canvas);
  window.__orbs = { set, orbs, cam, get sel() { return sel; }, get peek() { return peek; }, get running() { return running; }, project };
  if (S.orbs) set(true);
})();
