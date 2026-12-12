/**
 * The "spectacular" graph style: today's chart with depth and motion.
 *
 * The lanes and their boxes are laid out in separate <svg> layers inside a 3D context (the camera); the connections stay in one layer
 * between them. Every layer is scaled so that, at rest, it projects exactly where the flat chart puts it, so switching the style on
 * moves nothing; depth shows when the camera moves (tilt, the mouse, flying to a component).
 *
 * Two rules came from building it:
 *  - A layer that is scaled UP is not hit-tested correctly by the browser (clicks fall through to the camera). The nearest lane is the
 *    middle one and the others sit behind it, so every layer is scaled to 1 or less.
 *  - Animating every connection costs the frames (60 down to 14 per second on 41 connections). Flow runs only along what is selected
 *    (a CSS rule), and at most MAX_LIGHTS small lights travel, spread over the connections.
 *
 * Which effects are on, and whether anything may move, is decided by style-rules.cjs; this file only draws. It is registered with
 * styles.js and started when the style becomes `spectacular`; stopping it puts the plain chart back.
 */
(function () {
  "use strict";
  const PERSPECTIVE = 1600;          // px, matches the CSS
  const SPREAD_PER_DEPTH = 1.2;      // layer spacing, in px, per point of `depth`
  const TILT_PER_DEPTH = 0.14;       // resting tilt of the camera, degrees per point of `depth`
  const PARALLAX_PER_DEPTH = 0.13;   // how far the mouse can turn the camera, degrees per point of `depth`
  const MAX_LIGHTS = 14;
  const NS = "http://www.w3.org/2000/svg";
  /** @param {number} v @param {number} a @param {number} b */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /** @type {StyleFactory} */
  function create(ctx) {
    const api = ctx.api, canvas = api.canvas, graph = api.graph;
    let alive = true;
    const abort = new AbortController();
    /** @template {keyof HTMLElementEventMap} T @param {HTMLElement} target @param {T} type @param {(e: HTMLElementEventMap[T]) => void} fn @param {AddEventListenerOptions} [opts] */
    const on = (target, type, fn, opts) => target.addEventListener(type, fn, { signal: abort.signal, ...opts });
    let st = ctx.state;

    // ── take the chart apart into layers ────────────────────────────────
    const viewBox = graph.getAttribute("viewBox") || "";
    const newLayer = () => { const s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", viewBox); return s; };
    const lanes = api.scene.lanes.map((lane, i) => {
      const parts = /** @type {{ rect: SVGRectElement, title: SVGTextElement }} */ (api.laneElements(i)); // one per lane the scene has
      const l = { nodes: /** @type {SVGGElement[]} */ (lane.items.map((id) => api.nodeElement(id))), rect: parts.rect, title: parts.title, back: newLayer(), front: newLayer() };
      l.back.append(l.rect, l.title);
      l.front.append(...l.nodes);
      return l;
    });
    const cam = document.createElement("div"); cam.id = "cam";
    canvas.classList.add("s-camera");
    canvas.append(cam);
    lanes.forEach((l) => cam.append(l.back));
    cam.append(graph);
    lanes.forEach((l) => cam.append(l.front));
    const middle = (lanes.length - 1) / 2;

    // ── the camera ───────────────────────────────────────────────────────
    /** @typedef {{ tx: number, ty: number, k: number, rx: number, ry: number }} Cam */
    /** @type {Cam} */
    const cur = { tx: 0, ty: 0, k: 1, rx: 0, ry: 0 }, goal = { ...cur };
    let size = { w: 0, h: 0 }, dirty = true, raf = 0;
    /** @type {{ x: number, y: number, tx: number, ty: number } | null} */
    let dragging = null;
    const spread = () => st.depth * SPREAD_PER_DEPTH;
    const baseTilt = () => st.depth * TILT_PER_DEPTH;
    const parallaxRange = () => (st.effects.parallax ? st.depth * PARALLAX_PER_DEPTH : 0);
    /** The middle lane is nearest, the others behind it. Never negative: see the first rule above. */
    /** @param {number} i */
    const laneZ = (i) => (middle - Math.abs(i - middle)) * spread();
    const planeZ = () => (middle * spread()) / 2;

    function measure() {
      const s = api.graphSize();
      size = { w: Math.round(s.width), h: Math.round(s.height) };
      for (const el of [cam, ...lanes.flatMap((l) => [l.back, l.front])]) {
        el.style.width = size.w + "px"; el.style.height = size.h + "px";
        if (el !== cam) { el.setAttribute("width", String(size.w)); el.setAttribute("height", String(size.h)); }
      }
      cam.style.transformOrigin = `${size.w / 2}px ${size.h / 2}px`;
    }
    function home() {
      const cw = canvas.clientWidth, ch = canvas.clientHeight;
      // centred when it fits; a chart bigger than the stage starts at its top left instead of being cut off at both ends
      Object.assign(goal, { k: 1, tx: size.w <= cw ? (cw - size.w) / 2 : 10, ty: size.h <= ch ? (ch - size.h) / 2 : 10, rx: baseTilt(), ry: 0 });
      dirty = true; kick();
    }

    /** Put a layer at depth z, scaled so that it projects where the flat chart would; `lx, ly` is the viewer's eye in the camera's coordinates. */
    /** @param {SVGElement} el @param {number} z @param {number} lx @param {number} ly */
    function place(el, z, lx, ly) {
      el.style.transformOrigin = `${lx}px ${ly}px`;
      el.style.transform = `translateZ(${z}px) scale(${(PERSPECTIVE - z) / PERSPECTIVE})`;
    }
    function render() {
      const cw = canvas.clientWidth, ch = canvas.clientHeight, ox = size.w / 2, oy = size.h / 2;
      cam.style.transform = `translate3d(${cur.tx}px, ${cur.ty}px, 0) scale(${cur.k}) rotateX(${cur.rx}deg) rotateY(${cur.ry}deg)`;
      const lx = ox + (cw * 0.5 - cur.tx - ox) / cur.k, ly = oy + (ch * 0.42 - cur.ty - oy) / cur.k;
      lanes.forEach((l, i) => {
        const z = laneZ(i), far = Math.abs(i - middle) / Math.max(1, middle);
        place(l.back, z, lx, ly);
        place(l.front, z + 14, lx, ly);
        l.back.style.opacity = st.effects.fade ? String(1 - 0.28 * far * Math.min(1, spread() / 70)) : "1";
      });
      place(graph, planeZ() + 7, lx, ly);
    }
    function frame() {
      raf = 0;
      let moving = false;
      for (const key of /** @type {(keyof Cam)[]} */ (Object.keys(cur))) {
        const d = goal[key] - cur[key];
        if (Math.abs(d) > (key === "k" ? 0.0005 : 0.02)) { cur[key] += d * (dragging && (key === "tx" || key === "ty") ? 1 : 0.14); moving = true; } else cur[key] = goal[key];
      }
      if (moving || dirty) { render(); dirty = false; }
      if (moving) kick();
    }
    const kick = () => { if (alive && !raf) raf = requestAnimationFrame(frame); };

    // pan, zoom and (if on) parallax. Dragging and the wheel are the reader's own doing, so they work with motion off too.
    on(canvas, "pointerdown", (e) => {
      if (/** @type {Element} */ (e.target).closest(".node, #settings-panel, #settings-btn") || e.button !== 0) return;
      dragging = { x: e.clientX, y: e.clientY, tx: goal.tx, ty: goal.ty };
      canvas.classList.add("panning"); canvas.setPointerCapture(e.pointerId);
    });
    on(canvas, "pointermove", (e) => {
      const r = canvas.getBoundingClientRect();
      if (dragging) { goal.tx = dragging.tx + e.clientX - dragging.x; goal.ty = dragging.ty + e.clientY - dragging.y; kick(); return; }
      if (st.effects.parallax && st.depth) {
        const nx = ((e.clientX - r.left) / r.width - 0.5) * 2, ny = ((e.clientY - r.top) / r.height - 0.5) * 2;
        goal.ry = nx * parallaxRange(); goal.rx = baseTilt() - ny * parallaxRange() * 0.6; kick();
      }
    });
    const release = () => { dragging = null; canvas.classList.remove("panning"); };
    on(canvas, "pointerup", release); on(canvas, "pointercancel", release);
    on(canvas, "pointerleave", () => { if (!dragging && st.effects.parallax) { goal.rx = baseTilt(); goal.ry = 0; kick(); } });
    on(canvas, "wheel", (e) => {
      e.preventDefault();
      const r = canvas.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top, ox = size.w / 2, oy = size.h / 2;
      const k = clamp(goal.k * Math.exp(-e.deltaY * 0.0012), 0.35, 3);
      const lx = ox + (sx - goal.tx - ox) / goal.k, ly = oy + (sy - goal.ty - oy) / goal.k;
      goal.tx = sx - ox - k * (lx - ox); goal.ty = sy - oy - k * (ly - oy); goal.k = k; kick();
    }, { passive: false });
    on(canvas, "dblclick", (e) => { if (!(/** @type {Element} */ (e.target)).closest(".node")) home(); });

    // ── fly to what is selected ──────────────────────────────────────────
    function flyToSelection() {
      if (!st.effects.fly) return;
      const sel = [...api.highlight().sel];
      if (sel.length !== 1) return;
      const p = api.scene.nodes.get(sel[0]);
      if (!p) return;
      const f = size.w / api.scene.width, cx = (p.x + (p.w || 206) / 2) * f, cy = (p.y + 33) * f, ox = size.w / 2, oy = size.h / 2, k = 1.25;
      goal.k = k; goal.tx = canvas.clientWidth / 2 - ox - k * (cx - ox); goal.ty = canvas.clientHeight * 0.5 - oy - k * (cy - oy); kick();
    }
    let lastSelected = "";
    api.onState(() => {
      if (!alive) return;
      const key = [...api.highlight().sel].join(",");
      if (key !== lastSelected) { lastSelected = key; flyToSelection(); }
    });
    api.onZoom(() => { if (alive) { measure(); home(); } });

    // ── the entrance: the layers arrive from the back, one lane after another ──
    function entrance() {
      if (!st.effects.entrance) return;
      /** @param {number} i @param {number} [extra] @returns {KeyframeAnimationOptions} */
      const opts = (i, extra = 0) => ({ duration: 950, delay: i * 150 + extra, easing: "cubic-bezier(.16,.84,.24,1)", fill: "backwards" });
      lanes.forEach((l, i) => {
        for (const [layer, lift] of /** @type {[SVGSVGElement, number][]} */ ([[l.back, 0], [l.front, 14]])) {
          const z = laneZ(i) + lift, s = (PERSPECTIVE - z) / PERSPECTIVE;
          layer.animate([{ opacity: 0, transform: `translateZ(${z - 520}px) scale(${s * 1.3})` }, { opacity: 1, transform: `translateZ(${z}px) scale(${s})` }], opts(i, lift ? 120 : 0));
        }
      });
      graph.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900, delay: lanes.length * 150 + 200, fill: "backwards" });
    }

    // ── lights travelling along a spread of the connections ──────────────
    const lights = document.createElementNS(NS, "g"); lights.id = "lights";
    function refreshLights() {
      lights.replaceChildren();
      if (!st.effects.lights) { lights.remove(); return; }
      graph.append(lights);
      /** @type {SVGPathElement[]} */
      const usable = [];
      api.edges.forEach((e, i) => { const path = api.edgeElement(i); if (path && !path.classList.contains("planned") && api.edgeVisible(i)) usable.push(path); });
      const step = Math.max(1, Math.ceil(usable.length / MAX_LIGHTS));
      usable.filter((_, i) => i % step === 0).slice(0, MAX_LIGHTS).forEach((path, i) => {
        path.id = path.id || `edge-${i}`;
        const length = path.getTotalLength(), seconds = clamp(length / 70, 2.2, 7);
        const dot = document.createElementNS(NS, "circle");
        dot.setAttribute("r", "3"); dot.setAttribute("class", "light"); dot.style.fill = getComputedStyle(path).stroke;
        const motion = document.createElementNS(NS, "animateMotion");
        motion.setAttribute("dur", seconds.toFixed(2) + "s"); motion.setAttribute("repeatCount", "indefinite"); motion.setAttribute("begin", "-" + (((i * 0.37) % 1) * seconds).toFixed(2) + "s");
        const along = document.createElementNS(NS, "mpath"); along.setAttribute("href", "#" + path.id);
        motion.append(along); dot.append(motion); lights.append(dot);
      });
    }

    // ── what the reader can switch ───────────────────────────────────────
    let first = true;
    /** @param {GraphState} next */
    function update(next) {
      const before = st;
      st = next;
      if (first) measure();
      if (first || before.effects.lights !== st.effects.lights) refreshLights();
      if (first) { home(); Object.assign(cur, goal); render(); entrance(); first = false; }
      else { goal.rx = baseTilt(); goal.ry = 0; dirty = true; kick(); }        // a setting changed: keep where the reader has panned and zoomed to
    }
    const resizing = new ResizeObserver(() => { if (alive && !dragging) { measure(); home(); } });
    resizing.observe(canvas);

    function stop() {
      alive = false; abort.abort(); resizing.disconnect(); if (raf) cancelAnimationFrame(raf);
      canvas.classList.remove("s-camera", "panning");
      canvas.append(graph);                      // out of the camera, so redrawing finds it where it started
      graph.getAnimations().forEach((x) => x.cancel());
      Object.assign(graph.style, { transform: "", transformOrigin: "", opacity: "" });      // the layer placement the camera gave it
      cam.remove(); lights.remove();
      api.redraw();                              // the plain chart again: lanes, connections and boxes in their own places
    }
    return { update, stop };
  }

  window.MapoStyles.register("spectacular", create);
})();
