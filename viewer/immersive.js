/**
 * The "immersive" graph style: the components as orbs in a small 3D space instead of boxes.
 *
 * Same data and the same lanes in the same order as the chart; only the drawing differs. Lanes stand as glass slabs at different
 * depths and each component is an orb with its caption inside, below or beside it. The mouse tilts the view a little.
 *
 * NOTHING MOVES when the reader interacts. Hover an orb (or give it keyboard focus): it grows, the orbs it is connected to keep their
 * colour, every other orb turns grey, and its connections light up and are named. Choose it: the same emphasis stays until the
 * selection is cleared. The orbs only move when the page opens, when they arrive from the back.
 *
 * Layout, captions, which orbs are emphasised and the projection are pure functions in style-rules.cjs (unit tested). This file draws
 * them and listens. Selection, filters and the legend stay with the chart's own nodes and edges, reached through the interface the
 * viewer hands over; the chart is only hidden while this style is on. Everything written into the page uses textContent.
 */
(function () {
  "use strict";
  const Rules = window.MapoStyleRules;
  const NS = "http://www.w3.org/2000/svg";
  /** @typedef {{ x: number, y: number, z: number }} Point3 */
  /** @typedef {ReturnType<typeof Rules.orbLayout>["boxes"][number]} Slab */
  /** @typedef {ReturnType<typeof Rules.project>} Projected */
  /** @typedef {{ id: string, c: ModelComponent, lane: number, base: Point3, pos: Point3, scale: number, tScale: number, alpha: number, tAlpha: number, r: number, status: string, questions: number, risks: number, g?: SVGGElement, lastTransform?: string, lastOpacity?: string, lastFade?: string, lastMark?: number }} Orb an orb: the component, where it rests, where it is drawn, and what was last written to its element */
  /** @typedef {{ e: ModelEdge, i: number, path: SVGPathElement, label: SVGTextElement, a: Orb, b: Orb, wasLit?: boolean, planned?: boolean }} EdgeEl */
  const PERSPECTIVE = 1100;
  const MAX_LIGHTS = 14;
  /** @param {number} v @param {number} a @param {number} b */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  /**
   * @template {keyof SVGElementTagNameMap} K
   * @param {K} tag
   * @param {Record<string, string | number | null | undefined>} [attrs]
   * @param {...(Node | string)} kids
   * @returns {SVGElementTagNameMap[K]}
   */
  const make = (tag, attrs = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, String(v)); e.append(...kids); return e; };

  /** @type {Record<string, string>} */
  const STATUS_VAR = { new: "--new", modified: "--modified", deleted: "--deleted", missing: "--missing", untouched: "--untouched", unbuilt: "--unbuilt" };
  /** @type {Record<string, string>} */
  const STATUS_LABEL = { new: "new", modified: "modified", deleted: "deleted", untouched: "unchanged", unbuilt: "not built", missing: "path missing" };
  /** @param {string} actual */
  const statusOf = (actual) => (STATUS_VAR[actual] ? actual : "unbuilt");
  /** @param {string} s @param {number} n */
  const shorten = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

  /** @type {StyleFactory} */
  function create(ctx) {
    const api = ctx.api, canvas = api.canvas;
    const abort = new AbortController();
    /** @template {keyof SVGElementEventMap} T @param {SVGElement} target @param {T} type @param {(e: SVGElementEventMap[T]) => void} fn @param {AddEventListenerOptions} [opts] */
    const on = (target, type, fn, opts) => target.addEventListener(type, fn, { signal: abort.signal, ...opts });
    let st = ctx.state, alive = true;
    /** @type {Orb[]} */
    let orbs = [];
    /** @type {Map<string, Orb>} */
    let byId = new Map();
    /** @type {Slab[]} */
    let slabs = [];
    let extent = { w: 0, h: 0 };
    let builtKey = "", raf = 0;
    /** @type {SVGSVGElement | null} */
    let svg = null;
    // made by build()
    /** @type {SVGGElement} */
    let gSlabs;
    /** @type {SVGGElement} */
    let gEdges;
    /** @type {SVGGElement} */
    let gLights;
    /** @type {SVGGElement} */
    let gOrbs;
    /** @type {HTMLDivElement | null} */
    let hint = null;
    /** @type {HTMLCanvasElement | null} */
    let stars = null;
    /** @type {CanvasRenderingContext2D | null} */
    let starCtx = null;
    /** @type {EdgeEl[]} */
    const edgeEls = [];
    /** @type {SVGCircleElement[]} */
    const lightEls = [];
    /** @type {{ b: Slab, path: SVGPathElement, title: SVGTextElement }[]} */
    const slabEls = [];
    const cam = { lx: 0, ly: 0, tx: 0, ty: 0, k: 1, uz: 1, fit: 1, yaw: 0, pitch: 0.2, goalYaw: 0, goalPitch: 0.2, mx: 0, my: 0 };
    let lastDraw = 0, lastPointer = 0;
    let view = { w: 0, h: 0 }, t0 = 0, lastOrder = "", baseZoom = 1;
    /** @type {string | null} */
    let hovered = null;
    /** @type {string | null} */
    let focused = null;
    /** @type {{ x: number, y: number, tx: number, ty: number } | null} */
    let drag = null;
    /** @type {{ selected: Picked | null, sel: Set<string>, ring: Set<string>, filtered: Set<string> | null }} */
    let selection = { selected: null, sel: new Set(), ring: new Set(), filtered: null };
    const starField = Array.from({ length: 110 }, () => ({ x: Math.random(), y: Math.random(), d: Math.random(), tw: Math.random() * 6 }));

    /** @param {GraphState} s */
    const optionsKey = (s) => `${s.orbs.caption}|${s.orbs.look}|${s.orbs.size}`;
    /** @param {number} X @param {number} Y @param {number} Z */
    const project = (X, Y, Z) => Rules.project(cam, view, X, Y, Z, PERSPECTIVE);
    const fitZoom = () => clamp(Math.min((view.w - 150) / extent.w, (view.h - 120) / extent.h), 0.35, 1.2);

    // ── the data, laid out ───────────────────────────────────────────────
    function layOut() {
      const lanes = api.scene.lanes.map((l) => ({ label: l.label, items: l.items }));
      const { centres, boxes, extent: ext } = Rules.orbLayout(lanes, st.orbs.caption);
      extent = ext; slabs = boxes;
      /** @type {Map<string, number>} */
      const connections = new Map();
      for (const e of api.edges) { connections.set(e.from, (connections.get(e.from) || 0) + 1); connections.set(e.to, (connections.get(e.to) || 0) + 1); }
      const radius = Rules.ORB_GRID[st.orbs.caption].radius;
      orbs = api.components.map((c) => {
        const home = /** @type {{ x: number, y: number, z: number, lane: number }} */ (centres.get(c.id)), counts = api.openCounts(c.id), base = { x: home.x, y: home.y, z: home.z };
        return {
          id: c.id, c, lane: home.lane, base, pos: { ...base, z: -1100 }, scale: 0.2, tScale: 1, alpha: 0, tAlpha: 1,
          r: radius + (st.orbs.size === "connections" ? Math.min(8, (connections.get(c.id) || 0) * 1.1) : 0), status: statusOf(c.derived && c.derived.actual),
          questions: counts.questions, risks: counts.risks,
        };
      });
      byId = new Map(orbs.map((o) => [o.id, o]));
    }

    // ── the drawing ─────────────────────────────────────────────────────
    /** @type {Map<string | undefined, string | undefined>} */
    const glyphOf = new Map(api.vocabulary.componentKinds.map((k) => [k.id, k.glyph]));
    /** @param {Orb} o */
    function drawOrb(o) {
      const g = make("g", { class: "o-orb", tabindex: 0, role: "button", "aria-label": `${o.c.name}, ${STATUS_LABEL[o.status]}`, style: `--c: var(${STATUS_VAR[o.status]})` });
      g.append(make("title", {}, `${o.c.name}\n${o.c.kind || "component"} · ${STATUS_LABEL[o.status]}\n${o.c.path || "(no code yet)"}`));
      g.append(make("circle", { class: "o-halo", r: o.r * 1.3 }));
      g.append(make("circle", { class: "o-body" + (o.status === "unbuilt" ? " o-unbuilt" : ""), r: o.r, fill: `url(#rg-${o.status})` }));
      g.append(make("circle", { class: "o-grey-body", r: o.r, fill: "url(#rg-unbuilt)" }));
      g.append(make("ellipse", { class: "o-spec", cx: -o.r * 0.3, cy: -o.r * 0.42, rx: o.r * 0.42, ry: o.r * 0.22 }));
      /** @param {string} cls @param {Record<string, string | number>} attrs @param {string} content */
      const text = (cls, attrs, content) => { const t = make("text", { class: cls, ...attrs }); t.textContent = content; g.append(t); };
      const glyph = glyphOf.get(o.c.kind) || "•";
      if (st.orbs.caption === "inside") {
        text("o-glyph", { y: -o.r * 0.5, "font-size": 12 }, glyph);
        Rules.nameLines(o.c.name, 11, 3).forEach((line, i, all) => text("o-in", { y: o.r * 0.16 + (i - (all.length - 1) / 2) * 12.5 + 4 }, line));
      } else {
        text("o-glyph", { y: o.r * 0.34, "font-size": o.r * 0.95 }, glyph);
        if (st.orbs.caption === "beside") {
          text("o-name", { x: o.r + 11, y: -1 }, shorten(o.c.name, 24));
          text("o-sub", { x: o.r + 11, y: 13 }, `${o.c.kind || "component"} · ${STATUS_LABEL[o.status]}`);
        } else text("o-label", { y: o.r + 15 }, shorten(o.c.name, 22));
      }
      let bx = o.r * 0.78;
      for (const [n, cls, mark] of /** @type {[number, string, string][]} */ ([[o.questions, "o-bq", "?"], [o.risks, "o-br", "!"]])) if (n) {
        g.append(make("circle", { class: "o-badge " + cls, cx: bx, cy: -o.r * 0.78, r: 8.5 }));
        const t = make("text", { class: "o-bt", x: bx, y: -o.r * 0.78 + 3.4 }); t.textContent = `${mark}${n}`; g.append(t);
        bx -= 19;
      }
      const choose = () => api.select("component", o.id);
      g.addEventListener("click", choose);
      g.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); choose(); } });
      g.addEventListener("pointerenter", () => { hovered = o.id; });
      g.addEventListener("pointerleave", () => { if (hovered === o.id) hovered = null; });
      g.addEventListener("focus", () => { if (g.matches(":focus-visible")) focused = o.id; });      // keyboard focus emphasises exactly as hover does (a mouse click also focuses, and must not)
      g.addEventListener("blur", () => { if (focused === o.id) focused = null; });
      o.g = g; gOrbs.append(g);
    }

    function build() {
      view = { w: canvas.clientWidth, h: canvas.clientHeight }; cam.fit = fitZoom();
      svg = make("svg", { id: "orbs", class: `look-${st.orbs.look} cap-${st.orbs.caption}`, width: view.w, height: view.h, role: "group", "aria-label": "Component graph as orbs" });
      const defs = make("defs");
      for (const [status, v] of Object.entries(STATUS_VAR)) {
        defs.append(make("radialGradient", { id: `rg-${status}`, cx: "36%", cy: "30%", r: "78%" },
          make("stop", { offset: "0", style: `stop-color: color-mix(in srgb, var(${v}) 45%, white)` }),
          make("stop", { offset: ".5", style: `stop-color: var(${v})` }),
          make("stop", { offset: "1", style: `stop-color: color-mix(in srgb, var(${v}) 52%, black)` })));
      }
      svg.append(defs);
      gSlabs = make("g"); gEdges = make("g"); gLights = make("g"); gOrbs = make("g");
      svg.append(gSlabs, gEdges, gLights, gOrbs);
      slabEls.length = 0;
      for (const b of slabs) {
        const path = make("path", { class: "o-slab" }), title = make("text", { class: "o-lane" }); title.textContent = b.title;
        gSlabs.append(path, title); slabEls.push({ b, path, title });
      }
      edgeEls.length = 0;
      api.edges.forEach((e, i) => {
        const path = make("path", { class: "o-edge", style: `stroke: var(--dim-${e.dimension}, var(--untouched))` });
        const label = make("text", { class: "o-etype" }); label.textContent = e.type;
        gEdges.append(path, label);
        edgeEls.push({ e, i, path, label, a: /** @type {Orb} */ (byId.get(e.from)), b: /** @type {Orb} */ (byId.get(e.to)) });
      });
      orbs.forEach(drawOrb);
      lightEls.length = 0;
      for (let i = 0; i < MAX_LIGHTS; i++) { const d = make("circle", { class: "o-dot", r: 3.2 }); d.style.display = "none"; gLights.append(d); lightEls.push(d); }
      canvas.append(svg);
      hint = document.createElement("div"); hint.className = "o-hint"; hint.textContent = "Hover an orb to see what it connects to · click to open it · Esc to clear"; canvas.append(hint);
      stars = document.createElement("canvas"); stars.className = "o-stars"; stars.width = view.w; stars.height = view.h; starCtx = stars.getContext("2d"); canvas.prepend(stars);
      const board = svg; // (the const keeps the svg that was just made for the handlers below)
      on(board, "pointerdown", (e) => { if (/** @type {Element} */ (e.target).closest(".o-orb") || e.button !== 0) return; drag = { x: e.clientX, y: e.clientY, tx: cam.tx, ty: cam.ty }; board.setPointerCapture(e.pointerId); canvas.classList.add("panning"); });
      on(board, "pointermove", (e) => {
        const r = canvas.getBoundingClientRect();
        if (drag) { cam.tx = drag.tx + e.clientX - drag.x; cam.ty = drag.ty + e.clientY - drag.y; return; }
        cam.mx = ((e.clientX - r.left) / r.width - 0.5) * 2; cam.my = ((e.clientY - r.top) / r.height - 0.5) * 2; lastPointer = performance.now();
      });
      const release = () => { drag = null; canvas.classList.remove("panning"); };
      on(board, "pointerup", release); on(board, "pointercancel", release);
      on(board, "wheel", (e) => { e.preventDefault(); cam.uz = clamp(cam.uz * Math.exp(-e.deltaY * 0.0012), 0.3, 3); }, { passive: false });
      on(board, "dblclick", (e) => { if (!(/** @type {Element} */ (e.target)).closest(".o-orb")) { cam.tx = 0; cam.ty = 0; cam.uz = 1; } });
    }
    function teardown() { for (const e of [svg, stars, hint]) if (e) e.remove(); svg = stars = hint = null; }

    // ── what the chart says is selected ─────────────────────────────────
    function readSelection() {
      const h = api.highlight();
      const dimmed = orbs.filter((o) => { const n = api.nodeElement(o.id); return n && n.classList.contains("dim"); });
      selection = { selected: api.selected(), sel: h.sel, ring: h.ring, filtered: !h.any && dimmed.length ? new Set(orbs.filter((o) => !dimmed.includes(o)).map((o) => o.id)) : null };
    }
    api.onState(() => { if (alive && svg) readSelection(); });
    api.onZoom(() => { if (alive) cam.uz = clamp(api.zoom() / baseZoom, 0.3, 3); });

    // ── one frame ────────────────────────────────────────────────────────
    /** @param {number} now */
    function frame(now) {
      raf = 0;
      if (!alive || !svg) return;
      raf = requestAnimationFrame(frame);
      const idle = !drag && !hovered && !focused && now - lastPointer > 400 && now - t0 > 2800 && !Rules.emphasisOf({ hover: null, ...selection }, api.edges, orbs.map((o) => o.id));
      if (idle && now - lastDraw < 33) return;      // resting: only the slow sway moves, half the frames are plenty
      lastDraw = now;
      const moving = st.moving, emph = Rules.emphasisOf({ hover: hovered || focused, ...selection }, api.edges, orbs.map((o) => o.id));
      const resting = !emph && !drag;
      cam.goalYaw = moving ? cam.mx * 0.2 + (st.orbs.orbit && resting ? Math.sin(now / 5200) * 0.07 : 0) : 0;
      cam.goalPitch = 0.2 - (moving ? cam.my * 0.09 + (st.orbs.orbit && resting ? Math.cos(now / 7000) * 0.025 : 0) : 0);
      cam.yaw += (cam.goalYaw - cam.yaw) * 0.06; cam.pitch += (cam.goalPitch - cam.pitch) * 0.06;
      cam.k = cam.fit;        // a change of the stage's size (the side panel settling, a resized window) is applied at once: the orbs must not glide

      const entering = st.effects.entrance && now - t0 <= 2600;
      for (const o of orbs) {
        const inSet = !emph || emph.set.has(o.id);
        o.tScale = !emph ? 1 : o.id === emph.focus ? 1.42 : inSet ? 1.12 : 0.94;
        o.tAlpha = !emph || inSet ? 1 : 0.62;
        const live = !entering || now - t0 > o.lane * 160 + (o.base.y + 800) * 0.1;      // at the start the orbs arrive from the back, lane by lane; after that they never move
        const arrive = st.effects.entrance && moving ? (live ? 0.1 : 0) : 1;
        for (const k of /** @type {("x" | "y" | "z")[]} */ (["x", "y", "z"])) o.pos[k] += (o.base[k] - o.pos[k]) * arrive;
        const rate = moving ? (live ? 0.16 : 0) : 1;
        o.scale += (o.tScale - o.scale) * rate; o.alpha += (o.tAlpha - o.alpha) * (moving ? (live ? 0.12 : 0) : 1);
      }
      /** @type {Map<string, Projected>} */
      const at = new Map(orbs.map((o) => /** @type {[string, Projected]} */ ([o.id, project(o.pos.x, o.pos.y, o.pos.z)])));
      /** @param {string} id */
      const P = (id) => /** @type {Projected} */ (at.get(id)); // every orb has a point

      for (const s of slabEls) {
        const q = [[s.b.x0, s.b.y0], [s.b.x1, s.b.y0], [s.b.x1, s.b.y1], [s.b.x0, s.b.y1]].map(([x, y]) => project(x, y, s.b.z));
        s.path.setAttribute("d", q.some((p) => p.behind) ? "" : "M" + q.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join("L") + "Z");
        const t = project(s.b.x0 + 14, s.b.y0 + 22, s.b.z);
        s.title.setAttribute("transform", `translate(${t.x.toFixed(1)},${t.y.toFixed(1)}) scale(${(t.f * cam.k * cam.uz).toFixed(3)})`);
      }

      /** @param {Orb} o */
      const lift = (o) => (emph && o.id === emph.focus ? 6000 : emph && emph.set.has(o.id) ? 3000 : 0);       // the emphasised orbs are painted on top
      const order = [...orbs].sort((a, b) => P(a.id).z + lift(a) - (P(b.id).z + lift(b))), key = order.map((o) => o.id).join("|");
      // Re-ordering moves elements, and moving a focused element drops its keyboard focus: so while an orb has focus the order is left alone,
      // and otherwise only the elements whose place changed are moved.
      if (key !== lastOrder && !focused) { order.forEach((o, i) => { const here = gOrbs.children[i]; if (here !== o.g) gOrbs.insertBefore(/** @type {SVGGElement} */ (o.g), here || null); }); lastOrder = key; }
      for (const o of orbs) {
        const g = /** @type {SVGGElement} */ (o.g); // drawn by build()
        const p = P(o.id), sc = p.f * cam.k * cam.uz * o.scale, fog = clamp(1 - Math.max(0, -p.z) / 1500, 0.35, 1), a = p.behind ? 0 : clamp(o.alpha * fog, 0, 1);
        const transform = `translate(${p.x.toFixed(1)},${p.y.toFixed(1)}) scale(${sc.toFixed(3)})`, opacity = a.toFixed(2), fade = clamp((sc - 0.4) * 2.4, 0, 1).toFixed(2);
        if (transform !== o.lastTransform) { g.setAttribute("transform", transform); o.lastTransform = transform; }
        if (opacity !== o.lastOpacity) { g.style.opacity = opacity; g.style.pointerEvents = a < 0.08 ? "none" : ""; o.lastOpacity = opacity; }
        if (fade !== o.lastFade) { g.style.setProperty("--text-fade", fade); o.lastFade = fade; }
        const mark = !emph ? 0 : o.id === emph.focus ? 1 : emph.set.has(o.id) ? 2 : 3;      // none, the focus, a neighbour, greyed
        if (mark !== o.lastMark) {
          g.classList.toggle("o-sel", mark === 1); g.classList.toggle("o-rel", mark === 2); g.classList.toggle("o-grey", mark === 3);
          o.lastMark = mark;
        }
      }

      let used = 0;
      for (const ed of edgeEls) {
        if (!api.edgeVisible(ed.i)) { ed.path.style.display = "none"; ed.label.style.display = "none"; continue; }       // switched off in the legend
        ed.path.style.display = "";
        const lit = !!emph && (emph.focus ? ed.e.from === emph.focus || ed.e.to === emph.focus : emph.set.has(ed.e.from) && emph.set.has(ed.e.to));
        const A = ed.a.pos, B = ed.b.pos, lift2 = 60 + Math.hypot(A.x - B.x, A.y - B.y) * 0.18;
        /** @type {Projected[]} */
        const pts = [];
        const steps = lit ? 18 : 10;      // the lit ones are looked at (and carry a label and a light); the quiet ones need less
        for (let i = 0; i <= steps; i++) {
          const t = i / steps, u = 1 - t;
          pts.push(project(u * u * A.x + 2 * u * t * ((A.x + B.x) / 2) + t * t * B.x, u * u * A.y + 2 * u * t * ((A.y + B.y) / 2) + t * t * B.y, u * u * A.z + 2 * u * t * ((A.z + B.z) / 2 + lift2) + t * t * B.z));
        }
        const hidden = pts.some((q) => q.behind);
        ed.path.setAttribute("d", hidden ? "" : "M" + pts.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join("L"));
        if (lit !== ed.wasLit) { ed.path.classList.toggle("lit", lit); ed.wasLit = lit; }
        if (ed.planned === undefined) { ed.planned = ed.a.status === "unbuilt" || ed.b.status === "unbuilt"; ed.path.classList.toggle("o-planned", ed.planned); }
        ed.path.style.opacity = String(Math.min(ed.a.alpha, ed.b.alpha) * (lit ? 1 : emph ? 0.1 : 0.26));
        ed.label.style.display = lit && !hidden ? "" : "none";
        if (lit && !hidden) { const m = pts[steps / 2]; ed.label.setAttribute("x", m.x.toFixed(1)); ed.label.setAttribute("y", (m.y - 7).toFixed(1)); }
        if (lit && !hidden && moving && used < lightEls.length) {
          const d = lightEls[used++], t = ((now / 1500) + ed.i * 0.31) % 1, q = pts[Math.min(steps, Math.round(t * steps))];
          d.style.display = ""; d.setAttribute("cx", q.x.toFixed(1)); d.setAttribute("cy", q.y.toFixed(1));
        }
      }
      for (; used < lightEls.length; used++) lightEls[used].style.display = "none";
      /** @type {HTMLDivElement} */ (hint).style.opacity = emph || now - t0 < 4000 ? "0" : "0.75";
      drawStars(now, moving);
    }
    let starColour = "gray", frames = 0;
    /** @param {number} now @param {boolean} moving */
    function drawStars(now, moving) {
      const sky = /** @type {CanvasRenderingContext2D} */ (starCtx); // made with the canvas
      if (frames++ % 90 === 0) starColour = getComputedStyle(document.documentElement).getPropertyValue("--muted").trim() || "gray";      // (a theme toggle changes it)
      sky.clearRect(0, 0, view.w, view.h);
      sky.fillStyle = starColour;
      for (const s of starField) {
        const par = 0.3 + s.d * 1.6;
        const x = (((s.x * view.w - cam.yaw * 520 * par + cam.tx * 0.1 * par) % view.w) + view.w) % view.w;
        const y = (((s.y * view.h + cam.pitch * 320 * par + cam.ty * 0.1 * par) % view.h) + view.h) % view.h;
        sky.globalAlpha = (0.12 + 0.26 * s.d) * (moving ? 0.75 + 0.25 * Math.sin(now / 900 + s.tw) : 0.9);
        sky.fillRect(x, y, 0.8 + s.d * 1.4, 0.8 + s.d * 1.4);
      }
      sky.globalAlpha = 1;
    }

    // ── starting, changing options, stopping ─────────────────────────────
    function start() {
      canvas.classList.add("s-orbs");        // first: it removes the flat chart's scrollbar, which changes the stage's width
      builtKey = optionsKey(st); layOut(); build();
      t0 = performance.now(); lastOrder = ""; hovered = focused = null;
      Object.assign(cam, { tx: 0, ty: 0, uz: 1, k: cam.fit });
      baseZoom = api.zoom();
      readSelection();
      raf = requestAnimationFrame(frame);
    }
    /** @param {GraphState} next */
    function update(next) {
      st = next;
      if (!svg) start();
      else if (optionsKey(st) !== builtKey) { cancelAnimationFrame(raf); teardown(); start(); }      // an orb option changed: start again with it
    }
    const resizing = new ResizeObserver(() => { if (!alive || !svg) return; view = { w: canvas.clientWidth, h: canvas.clientHeight }; cam.fit = fitZoom(); svg.setAttribute("width", String(view.w)); svg.setAttribute("height", String(view.h)); if (stars) { stars.width = view.w; stars.height = view.h; } });
    resizing.observe(canvas);
    function stop() {
      alive = false; abort.abort(); resizing.disconnect(); if (raf) cancelAnimationFrame(raf);
      teardown(); canvas.classList.remove("s-orbs", "panning");          // the chart was only hidden: it comes back as it was
    }
    return { update, stop };
  }

  window.MapoStyles.register("immersive", create);
})();
