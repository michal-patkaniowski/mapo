/**
 * The "modern" graph style: cards, and the two effects that need script (the rest is CSS in styles.css, switched by classes on <body>).
 *
 *  - entrance: the lanes arrive one after another, each box a little after its lane, then the connections fade in.
 *  - lights: a few small lights travel along the connections (at most MAX_LIGHTS, spread over them).
 *
 * It draws on the plain chart; nothing is moved into layers or a camera, so clicks, pan and zoom (views/graph.js) work as in any style.
 * Animating every connection costs frames (60 down to 14 per second on 41 connections), so flow runs only along what is selected (a CSS
 * rule) and the lights are few. Which effects are on, and whether anything may move, is decided by core/style-rules.cjs; this file only
 * draws. It is registered with styles.js and started when the style is `modern`; stopping it takes the lights away.
 */
(function () {
  "use strict";
  const MAX_LIGHTS = 14;
  const NS = "http://www.w3.org/2000/svg";
  const clamp = (/** @type {number} */ v, /** @type {number} */ a, /** @type {number} */ b) => Math.max(a, Math.min(b, v));

  /** @type {StyleFactory} */
  function create(ctx) {
    const api = ctx.api, graph = api.graph;
    let st = ctx.state;

    // ── the entrance: lane by lane, a little rise and fade (the `translate` property, so a box keeps its own transform) ──
    function entrance() {
      if (!st.effects.entrance) return;
      const ease = "cubic-bezier(.16,.84,.24,1)";
      api.scene.lanes.forEach((lane, i) => {
        const parts = api.laneElements(i);
        const boxes = /** @type {SVGGElement[]} */ (lane.items.map((id) => api.nodeElement(id)).filter(Boolean));
        if (parts) for (const el of [parts.rect, parts.title]) el.animate([{ opacity: 0, translate: "0 14px" }, { opacity: 1, translate: "0 0" }], { duration: 600, delay: i * 130, easing: ease, fill: "backwards" });
        boxes.forEach((el, j) => el.animate([{ opacity: 0, translate: "0 18px" }, { opacity: 1, translate: "0 0" }], { duration: 650, delay: i * 130 + 120 + Math.min(j, 12) * 24, easing: ease, fill: "backwards" }));
      });
      const after = api.scene.lanes.length * 130 + 200;
      api.edges.forEach((_, i) => { const el = api.edgeElement(i); if (el) el.animate([{ opacity: 0 }], { duration: 700, delay: after, fill: "backwards" }); });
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
      if (first || before.effects.lights !== st.effects.lights) refreshLights();
      if (first) { entrance(); first = false; }
    }

    // the chart drawn again (its direction changed): the connections the lights ran along are gone, take the new ones
    const redrawn = () => refreshLights();
    graph.addEventListener("mapo-redraw", redrawn);

    function stop() { lights.remove(); graph.removeEventListener("mapo-redraw", redrawn); }
    return { update, stop };
  }

  window.MapoStyles.register("modern", create);
})();
