/* PROTOTYPE: layers the "spectacular" and "modern" looks over the real viewer. Throwaway code, not shipped.
 *
 * How the depth works: the lanes and their boxes are moved into separate <svg> layers that sit at different depths inside a
 * 3D context (the camera). Every layer is scaled so that, at rest, it projects to exactly the same place and size as the flat
 * map; depth only shows once the camera moves (tilt, parallax, fly-to). The edges stay in one plane between them.
 */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const NS = "http://www.w3.org/2000/svg";
  const canvas = $("#canvas"), graph = $("#graph");
  const P = 1600;                                   // perspective distance in px (matches the css)
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const VB = graph.getAttribute("viewBox").split(/\s+/).map(Number);

  const OFF = { depth: 0, spread: 0, parallax: false, flow: false, particles: false, entrance: false, glow: false, fly: false, floor: false, fog: false, modern: false, orbs: false, orbit: false, ui: false, orbCaption: "inside", orbLook: "glossy", orbSize: "uniform" };
  const S = { ...OFF };
  // Individual options stay available in the panel; the presets are the combinations worth shipping.
  const PRESETS = {
    flat: { ...OFF },
    modern: { ...OFF, modern: true, ui: true },
    // everything on, cards included: today's chart with 3D, animation and lively panels
    spectacular: { ...OFF, depth: 90, spread: 110, parallax: true, flow: true, particles: true, entrance: true, fly: true, glow: true, floor: true, fog: true, modern: true, ui: true },
    // a different renderer over the same scene: orbs that come toward you and step back to show their connections
    immersive: { ...OFF, orbs: true, orbit: true, floor: true, ui: true, glow: true, entrance: true },
  };
  // The reader's choice survives a reload (kept in the browser, like the panel widths). Nothing stored: start in the spectacular preset.
  const KEY = "mapo-graph-style-prototype-2";
  const stored = (() => { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; } })();
  Object.assign(S, PRESETS.spectacular);
  if (stored && typeof stored === "object") for (const k of Object.keys(OFF)) if (k in stored && typeof stored[k] === typeof OFF[k]) S[k] = stored[k];
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private window: the choice just does not persist */ } };

  // ── take the graph apart into layers ───────────────────────────────
  const lanes = [...graph.querySelectorAll("rect.lane-bg")].map((r, i) => ({ rect: r, title: graph.querySelectorAll("text.lane-title")[i], x: +r.getAttribute("x"), w: +r.getAttribute("width"), nodes: [] }));
  graph.querySelectorAll("g.node").forEach((g) => {
    const x = +/translate\(([-\d.]+)/.exec(g.getAttribute("transform"))[1];
    (lanes.find((l) => x >= l.x && x < l.x + l.w) || lanes[0]).nodes.push(g);
  });
  const cam = document.createElement("div");
  cam.id = "cam";
  const mkLayer = () => { const s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", VB.join(" ")); return s; };
  lanes.forEach((l) => { l.bg = mkLayer(); l.bg.append(l.rect, l.title); l.fg = mkLayer(); l.fg.append(...l.nodes); });
  canvas.append(cam);
  lanes.forEach((l) => cam.append(l.bg));
  cam.append(graph);
  lanes.forEach((l) => cam.append(l.fg));
  const aurora = document.createElement("div"); aurora.className = "p-aurora";
  const floor = document.createElement("div"); floor.className = "p-floor";
  canvas.prepend(aurora, floor);
  const mid = (lanes.length - 1) / 2;

  // ── the camera ─────────────────────────────────────────────────────
  const cur = { tx: 0, ty: 0, k: 1, rx: 0, ry: 0 }, tgt = { ...cur };
  let size = { w: 0, h: 0 }, dirty = true, dragging = null;

  function measure() {
    size = { w: +graph.getAttribute("width") || graph.clientWidth, h: +graph.getAttribute("height") || graph.clientHeight };
    for (const el of [cam, ...lanes.flatMap((l) => [l.bg, l.fg])]) { el.style.width = size.w + "px"; el.style.height = size.h + "px"; if (el !== cam) { el.setAttribute("width", size.w); el.setAttribute("height", size.h); } }
    cam.style.transformOrigin = `${size.w / 2}px ${size.h / 2}px`;
  }
  const baseRx = () => S.depth * 0.14, parRange = () => (S.parallax ? S.depth * 0.13 : 0);
  function home() {
    const cw = canvas.clientWidth, ch = canvas.clientHeight;
    // centred when it fits; a map larger than the stage starts at its top left instead of being cut off at both ends
    Object.assign(tgt, { k: 1, tx: size.w <= cw ? (cw - size.w) / 2 : 10, ty: size.h <= ch ? (ch - size.h) / 2 : 10, rx: baseRx(), ry: 0 });
    dirty = true;
  }
  // The middle lane stands nearest to the viewer, the outer lanes behind it. All z are >= 0 on purpose: a layer that is scaled UP to
  // compensate for being far away is not hit-tested correctly by the browser, one scaled down is.
  const laneZ = (i) => (mid - Math.abs(i - mid)) * S.spread;
  const edgeZ = () => (mid * S.spread) / 2;

  function place(el, z, lx, ly) {
    el.style.transformOrigin = `${lx}px ${ly}px`;
    el.style.transform = `translateZ(${z}px) scale(${(P - z) / P})`;
  }
  function render() {
    const cw = canvas.clientWidth, ch = canvas.clientHeight;
    const ox = size.w / 2, oy = size.h / 2;
    cam.style.transform = `translate3d(${cur.tx}px, ${cur.ty}px, 0) scale(${cur.k}) rotateX(${cur.rx}deg) rotateY(${cur.ry}deg)`;
    // where the viewer's eye is, in the camera's own coordinates: layers are scaled around it so they stay put at rest
    const lx = ox + (cw * 0.5 - cur.tx - ox) / cur.k, ly = oy + (ch * 0.42 - cur.ty - oy) / cur.k;
    lanes.forEach((l, i) => {
      const z = laneZ(i), far = Math.abs(i - mid) / Math.max(1, mid);
      place(l.bg, z - 2, lx, ly);
      place(l.fg, z + 12, lx, ly);
      l.bg.style.opacity = S.fog ? String(1 - 0.28 * far * Math.min(1, S.spread / 60)) : "1";
    });
    place(graph, edgeZ(), lx, ly);
  }
  function frame() {
    let moving = false;
    for (const key of Object.keys(cur)) {
      const d = tgt[key] - cur[key];
      if (Math.abs(d) > (key === "k" ? 0.0005 : 0.02)) { cur[key] += d * (dragging && (key === "tx" || key === "ty") ? 1 : 0.14); moving = true; } else cur[key] = tgt[key];
    }
    if (moving || dirty) { render(); dirty = false; }
    requestAnimationFrame(frame);
  }

  // pan, zoom, parallax
  canvas.addEventListener("pointerdown", (e) => {
    if (S.orbs || e.target.closest(".node, #p-panel, #p-gear") || e.button !== 0) return;
    dragging = { x: e.clientX, y: e.clientY, tx: tgt.tx, ty: tgt.ty };
    canvas.classList.add("panning"); canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (S.orbs) return;
    const r = canvas.getBoundingClientRect();
    if (dragging) { tgt.tx = dragging.tx + e.clientX - dragging.x; tgt.ty = dragging.ty + e.clientY - dragging.y; return; }
    if (S.parallax && S.depth) {
      const nx = ((e.clientX - r.left) / r.width - 0.5) * 2, ny = ((e.clientY - r.top) / r.height - 0.5) * 2;
      tgt.ry = nx * parRange(); tgt.rx = baseRx() - ny * parRange() * 0.6;
    }
  });
  const stop = () => { dragging = null; canvas.classList.remove("panning"); };
  canvas.addEventListener("pointerup", stop); canvas.addEventListener("pointercancel", stop);
  canvas.addEventListener("pointerleave", () => { if (!S.orbs && !dragging && S.parallax) { tgt.rx = baseRx(); tgt.ry = 0; } });
  canvas.addEventListener("wheel", (e) => {
    if (S.orbs) return;
    e.preventDefault();
    const r = canvas.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top, ox = size.w / 2, oy = size.h / 2;
    const k = clamp(tgt.k * Math.exp(-e.deltaY * 0.0012), 0.35, 3);
    const lx = ox + (sx - tgt.tx - ox) / tgt.k, ly = oy + (sy - tgt.ty - oy) / tgt.k;
    tgt.tx = sx - ox - k * (lx - ox); tgt.ty = sy - oy - k * (ly - oy); tgt.k = k;
  }, { passive: false });
  canvas.addEventListener("dblclick", (e) => { if (!S.orbs && !e.target.closest(".node")) home(); });

  // fly to the selected component
  function flyTo(g) {
    if (S.orbs || !S.fly || !g) return;
    const m = /translate\(([-\d.]+),\s*([-\d.]+)\)/.exec(g.getAttribute("transform"));
    if (!m) return;
    const f = size.w / VB[2], cx = (+m[1] + 103) * f, cy = (+m[2] + 33) * f, ox = size.w / 2, oy = size.h / 2;
    const k = clamp(1.25, 0.5, 2), cw = canvas.clientWidth, ch = canvas.clientHeight;
    tgt.k = k; tgt.tx = cw / 2 - ox - k * (cx - ox); tgt.ty = ch * 0.5 - oy - k * (cy - oy);
  }
  const watch = new MutationObserver((muts) => {
    for (const m of muts) if (m.attributeName === "class" && m.target.classList.contains("sel") && !(m.oldValue || "").split(" ").includes("sel")) flyTo(m.target);
  });
  lanes.forEach((l) => l.nodes.forEach((g) => watch.observe(g, { attributes: true, attributeOldValue: true, attributeFilter: ["class"] })));

  // ── entrance: the layers arrive from the back, one lane after another ──
  function entrance() {
    if (S.orbs || !S.entrance || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const opts = (i, extra = 0) => ({ duration: 950, delay: i * 150 + extra, easing: "cubic-bezier(.16,.84,.24,1)", fill: "backwards" });
    lanes.forEach((l, i) => {
      for (const [el, lift] of [[l.bg, -2], [l.fg, 12]]) {
        const z = laneZ(i) + lift, s = (P - z) / P;
        el.animate([{ opacity: 0, transform: `translateZ(${z - 520}px) scale(${s * 1.3})` }, { opacity: 1, transform: `translateZ(${z}px) scale(${s})` }], opts(i, lift > 0 ? 120 : 0));
      }
    });
    graph.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900, delay: lanes.length * 150 + 200, fill: "backwards" });
  }

  // ── particles travelling along the edges ───────────────────────────
  const pg = document.createElementNS(NS, "g"); pg.id = "p-particles";
  function particles() {
    pg.replaceChildren();
    if (!S.particles) { pg.remove(); return; }
    graph.append(pg);
    // at most 14 lights, on a spread of the real edges: every moving element costs a repaint
    const all = [...graph.querySelectorAll("path.edge")].filter((p) => !p.classList.contains("planned") && !p.classList.contains("off"));
    const step = Math.max(1, Math.ceil(all.length / 14));
    all.filter((_, i) => i % step === 0).forEach((p, i) => {
      p.id = p.id || `p-edge-${i}`;
      const len = p.getTotalLength(), dur = clamp(len / 70, 2.2, 7);
      const c = document.createElementNS(NS, "circle");
      c.setAttribute("r", "3"); c.setAttribute("fill", getComputedStyle(p).stroke);
      c.dataset.edge = p.id;
      const a = document.createElementNS(NS, "animateMotion");
      a.setAttribute("dur", dur.toFixed(2) + "s"); a.setAttribute("repeatCount", "indefinite"); a.setAttribute("begin", "-" + (Math.random() * dur).toFixed(2) + "s");
      const mp = document.createElementNS(NS, "mpath"); mp.setAttribute("href", "#" + p.id);
      a.append(mp); c.append(a); pg.append(c);
    });
  }
  setInterval(() => { if (!S.particles) return; pg.querySelectorAll("circle").forEach((c) => { const e = document.getElementById(c.dataset.edge); c.style.display = e && (e.classList.contains("dim") || e.classList.contains("off")) ? "none" : ""; }); }, 250);

  // ── apply settings ──────────────────────────────────────────────────
  function apply() {
    const b = document.body.classList;
    b.toggle("p-flow", S.flow); b.toggle("p-glow", S.glow); b.toggle("p-floor-on", S.floor); b.toggle("p-modern", S.modern); b.toggle("p-ui", S.ui); b.toggle("p-orbs", S.orbs);
    cam.style.display = S.orbs ? "none" : "";
    if (window.__orbs) window.__orbs.set(S.orbs);
    particles();
    tgt.rx = baseRx(); if (!S.parallax) tgt.ry = 0;
    dirty = true; syncPanel(); save();
  }
  const api = { S, PRESETS, apply, home, entrance, flyTo, cur, tgt, lanes, render,
    preset(name) { Object.assign(S, PRESETS[name]); apply(); home(); } };
  window.__proto = api;

  // ── the control panel ───────────────────────────────────────────────
  const panel = document.createElement("div"); panel.id = "p-panel";
  const head = document.createElement("header"); head.textContent = "Graph style prototype";
  const caret = document.createElement("span"); caret.textContent = "▾"; head.append(caret);
  head.addEventListener("click", () => { panel.classList.toggle("closed"); caret.textContent = panel.classList.contains("closed") ? "▸" : "▾"; });
  const body = document.createElement("div"); body.className = "body";
  const ctl = {};
  const mk = (tag, props = {}, ...kids) => { const e = document.createElement(tag); Object.assign(e, props); e.append(...kids); return e; };
  const row = (...kids) => mk("div", { className: "row" }, ...kids);
  body.append(mk("h4", { textContent: "Presets" }), row(...Object.keys(PRESETS).map((n) => mk("button", { textContent: n, onclick: () => api.preset(n) }))));
  body.append(mk("h4", { textContent: "Depth" }));
  for (const [key, label, max] of [["depth", "Tilt", 100], ["spread", "Layers", 130]]) {
    const out = mk("span"), inp = mk("input", { type: "range", min: 0, max, value: S[key], oninput: () => { S[key] = +inp.value; out.textContent = inp.value; apply(); home(); } });
    ctl[key] = { inp, out }; body.append(mk("label", { className: "range" }, label, inp, out));
  }
  body.append(mk("h4", { textContent: "Motion" }));
  for (const [key, label] of [["parallax", "Parallax with the mouse"], ["flow", "Flow along the edges"], ["particles", "Particles on the edges"], ["entrance", "Entrance"], ["fly", "Fly to the selection"], ["orbit", "Slow orbit when idle"]]) {
    const cb = mk("input", { type: "checkbox", checked: S[key], onchange: () => { S[key] = cb.checked; apply(); } }); ctl[key] = { cb }; body.append(mk("label", {}, cb, label));
  }
  body.append(mk("h4", { textContent: "Look" }));
  for (const [key, label] of [["glow", "Glow on the selection"], ["floor", "Floor grid and light"], ["fog", "Far lanes fade"], ["modern", "Cards (modern)"], ["orbs", "Orbs instead of boxes (immersive)"], ["ui", "Animate the side panels"]]) {
    const cb = mk("input", { type: "checkbox", checked: S[key], onchange: () => { S[key] = cb.checked; apply(); } }); ctl[key] = { cb }; body.append(mk("label", {}, cb, label));
  }
  body.append(mk("h4", { textContent: "Orbs (immersive)" }));
  for (const [key, label, options] of [["orbCaption", "Caption", ["beside", "below", "inside"]], ["orbLook", "Look", ["glossy", "glass", "flat"]], ["orbSize", "Size", ["uniform", "connections"]]]) {
    const sel = mk("select", { onchange: () => { S[key] = sel.value; apply(); } }, ...options.map((o) => mk("option", { value: o, textContent: o })));
    ctl[key] = { sel }; body.append(mk("label", { className: "pick" }, label, sel));
  }
  body.append(row(mk("button", { textContent: "Replay entrance", onclick: entrance }), mk("button", { textContent: "Reset camera", onclick: home })));
  body.append(mk("small", { textContent: "Drag to pan · wheel to zoom · double-click to reset · click a component to fly to it" }));
  panel.append(head, body); panel.classList.add("hidden"); canvas.append(panel);
  // the panel is for trying things out: hidden until asked for
  const gear = document.createElement("button"); gear.id = "p-gear"; gear.type = "button"; gear.textContent = "⚙"; gear.title = "Graph style prototype"; gear.setAttribute("aria-label", "Show or hide the graph style prototype options");
  gear.addEventListener("click", () => panel.classList.toggle("hidden"));
  canvas.append(gear);
  function syncPanel() { for (const [k, c] of Object.entries(ctl)) { if (c.sel) c.sel.value = S[k]; if (c.cb) c.cb.checked = S[k]; if (c.inp) { c.inp.value = S[k]; c.out.textContent = S[k]; } } }

  // keep in step with the viewer's own zoom buttons, window size and fit
  new MutationObserver(() => { measure(); home(); }).observe(graph, { attributes: true, attributeFilter: ["width", "height"] });
  new ResizeObserver(() => { if (!dragging) home(); }).observe(canvas);
  measure(); apply(); home(); Object.assign(cur, tgt); render();
  requestAnimationFrame(frame);
  entrance();
})();
