/**
 * Graph styles in the browser: works out which style and effects are in force (the theme's settings, then the reader's remembered
 * choice, through the pure rules in style-rules.cjs), puts the matching classes on <body>, offers the picker, and gives the side
 * panels their motion.
 *
 * It gets everything it needs from the viewer through one object (see `start`), and reads nothing else from the page.
 * Everything it writes into the page is built with textContent; nothing here is ever HTML from data.
 */
(function () {
  "use strict";
  const Rules = window.MapoStyleRules;
  const STORAGE_KEY = "mapo-graph-style";
  const body = document.body;
  const root = document.documentElement;

  const el = (tag, props, ...kids) => { const e = document.createElement(tag); Object.assign(e, props || {}); e.append(...kids); return e; };

  // ── the reader's remembered choice ───────────────────────────────────
  function readChoice() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); } catch (e) { return null; }       // blocked or unreadable: no choice
  }
  function writeChoice(choice) {
    try { if (choice && Object.keys(choice).length) localStorage.setItem(STORAGE_KEY, JSON.stringify(choice)); else localStorage.removeItem(STORAGE_KEY); } catch (e) { /* not remembered, still works */ }
  }
  /** Merge a change into a stored choice; `effects` and `orbs` merge key by key. */
  function mergeChoice(current, patch) {
    const next = { ...Rules.normalizeChoice(current) };
    for (const [k, v] of Object.entries(patch)) {
      if (k === "effects" || k === "orbs") next[k] = { ...(next[k] || {}), ...v };
      else next[k] = v;
    }
    return Rules.normalizeChoice(next);
  }

  // ── the theme's settings, as the build embedded them ─────────────────
  function readThemeGraph() {
    try { const g = JSON.parse(root.getAttribute("data-graph-config") || "{}"); return g && typeof g === "object" ? g : {}; } catch (e) { return {}; }
  }

  const EFFECT_LABELS = {
    cards: "Cards", parallax: "Camera follows the mouse", entrance: "Entrance animation", flow: "Light flowing along the selected component's connections",
    lights: "Lights travelling on the connections", glow: "Glow on the selection", floor: "Floor grid and light", fade: "Far lanes fade",
    fly: "Fly to the selected component", panels: "Animate the side panels",
  };
  const STYLE_LABELS = { flat: "Flat", modern: "Modern (cards)", spectacular: "Spectacular (depth and motion)", immersive: "Immersive (orbs)" };
  const ORB_LABELS = { caption: "Caption", look: "Look", size: "Size" };

  /** Which effects a style can use at all, so the picker lists only those. */
  const EFFECTS_OF = {
    flat: [],
    modern: ["cards", "glow", "panels"],
    spectacular: Rules.EFFECTS,
    immersive: ["glow", "floor", "entrance", "panels"],
  };

  /** Styles that draw something of their own (spectacular, immersive) register a factory here: name -> (context) => { update(state), stop() }. */
  const factories = {};
  function register(name, factory) { factories[name] = factory; }

  function start(api) {
    const themeGraph = readThemeGraph();
    const reducedQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
    const count = api.components.length;
    let choice = readChoice();
    let state = null, active = null;
    const listeners = [];

    const resolve = () => Rules.resolveGraph(themeGraph, choice, { reducedMotion: reducedQuery.matches, print: false, components: count });

    function apply() {
      const before = state;
      state = resolve();
      const classes = [`g-${state.style}`];
      if (state.style !== "flat") classes.push("g-rich");
      if (!state.moving) classes.push("g-still");
      for (const [name, on] of Object.entries(state.effects)) if (on) classes.push(`fx-${name}`);
      for (const c of [...body.classList]) if (/^(g-|fx-)/.test(c)) body.classList.remove(c);
      body.classList.add(...classes);
      root.setAttribute("data-style", state.style);
      syncStyle();
      if (picker) picker.refresh();
      for (const f of listeners) f(state, before);
    }

    /** Start the style's own drawing when the style changes to it, stop it when it changes away, and tell it about every other change. */
    function syncStyle() {
      if (active && active.name !== state.style) { active.instance.stop(); active = null; }
      if (!active && factories[state.style]) active = { name: state.style, instance: factories[state.style]({ api, get state() { return state; } }) };
      if (active) active.instance.update(state);
    }

    function setChoice(patch) { choice = mergeChoice(choice, patch); writeChoice(choice); apply(); }
    function clearChoice() { choice = null; writeChoice(null); apply(); }

    // ── the picker ───────────────────────────────────────────────────────
    let picker = null;
    function buildPicker() {
      const gear = el("button", { id: "styles-gear", className: "icon-btn", type: "button", title: "Graph style", textContent: "⚙" });
      gear.setAttribute("aria-label", "Graph style options"); gear.setAttribute("aria-expanded", "false"); gear.setAttribute("aria-controls", "styles-panel");
      const panel = el("div", { id: "styles-panel", hidden: true });
      panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Graph style");
      const zoom = document.querySelector(".zoom");
      (zoom || document.querySelector("#toolbar")).append(gear);
      document.querySelector("#stage").append(panel);
      const toggle = (open) => { const show = open ?? panel.hidden; panel.hidden = !show; gear.setAttribute("aria-expanded", String(show)); if (show) refresh(); };
      gear.addEventListener("click", () => toggle());
      document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !panel.hidden) { toggle(false); gear.focus(); e.stopPropagation(); } }, true);
      document.addEventListener("click", (e) => { if (!panel.hidden && !panel.contains(e.target) && e.target !== gear) toggle(false); });

      function selectRow(label, value, options, onChange, disabled) {
        const sel = el("select");
        for (const [v, text] of options) { const o = el("option", { value: v, textContent: text }); if (disabled && disabled.includes(v)) o.disabled = true; sel.append(o); }
        sel.value = value; sel.addEventListener("change", () => onChange(sel.value));
        return el("label", { className: "row" }, label, sel);
      }
      function refresh() {
        if (panel.hidden) return;
        panel.replaceChildren(el("h3", { textContent: "Graph style" }));
        const styles = Rules.STYLES.filter((s) => Rules.IMPLEMENTED.includes(s));
        const limited = Rules.STYLES.filter((s) => s === "immersive" && count > Rules.LIMITS.immersiveComponents);
        panel.append(selectRow("Style", state.style, styles.filter((s) => !limited.includes(s)).map((s) => [s, STYLE_LABELS[s]]), (v) => setChoice({ style: v })));
        panel.append(selectRow("Motion", state.motion, [["auto", "On (automatic)"], ["off", "Off"]], (v) => setChoice({ motion: v })));
        const why = reducedQuery.matches ? "Your system asks for reduced motion, so nothing moves." : count > Rules.LIMITS.motionComponents && state.motion === "auto" ? `This map has more than ${Rules.LIMITS.motionComponents} components, so motion is off.` : "";
        if (why) panel.append(el("p", { className: "note", textContent: why }));
        if (limited.length) panel.append(el("p", { className: "note", textContent: `The immersive style is limited to ${Rules.LIMITS.immersiveComponents} components; this map has ${count}.` }));
        const names = EFFECTS_OF[state.style] || [];
        if (names.length || state.style === "immersive") {
          const details = el("details"); details.append(el("summary", { textContent: "Details" }));
          for (const name of names) {
            const cb = el("input", { type: "checkbox", checked: !!state.effects[name] });
            cb.disabled = !state.moving && Rules.MOTION_EFFECTS.includes(name);
            cb.addEventListener("change", () => setChoice({ effects: { [name]: cb.checked } }));
            details.append(el("label", { className: "check" }, cb, EFFECT_LABELS[name]));
          }
          if (state.style === "spectacular") {
            const depth = el("input", { type: "range", min: 0, max: 100, step: 5, value: String(state.depth) });
            depth.addEventListener("change", () => setChoice({ depth: Number(depth.value) }));
            details.append(el("label", { className: "row" }, "Depth", depth));
          }
          if (state.style === "immersive") for (const [name, spec] of Object.entries(Rules.ORB_OPTIONS)) details.append(selectRow(ORB_LABELS[name], state.orbs[name], spec.values.map((v) => [v, v]), (v) => setChoice({ orbs: { [name]: v } })));
          panel.append(details); details.open = panel.dataset.open === "1";
          details.addEventListener("toggle", () => { panel.dataset.open = details.open ? "1" : "0"; });
        }
        panel.append(el("button", { className: "reset", type: "button", textContent: "Use the map's own settings", onclick: clearChoice }));
      }
      return { refresh, toggle, gear, panel };
    }

    // ── side panels: motion only when another item is chosen ─────────────
    function panelMotion() {
      const detail = document.getElementById("detail"), tabpanel = document.getElementById("tabpanel");
      const sweep = el("div", { id: "sweep" }); body.append(sweep);
      let lastItem = (detail.querySelector("h2") || {}).textContent || "", lastTab = null;
      const tabKey = () => { const t = document.querySelector('#tabs button[aria-selected="true"]'); return t ? t.textContent : ""; };
      const number = (box) => { [...box.children].forEach((c, i) => c.style.setProperty("--i", String(Math.min(i, 14)))); };
      const index = (parent, selector) => parent.querySelectorAll(selector).forEach((c, i) => c.style.setProperty("--i", String(Math.min(i, 40))));
      lastTab = tabKey();
      new MutationObserver(() => {
        // "the same item" is told by its heading: a change of the panel's own tab re-renders it with the same heading
        const key = (detail.querySelector("h2") || {}).textContent || "", same = key !== "" && key === lastItem;
        detail.classList.toggle("same-item", same); lastItem = key; number(detail); index(detail, ".cl, .dl");
        if (same || !body.classList.contains("fx-panels") || !state.moving) return;
        const r = detail.getBoundingClientRect();
        Object.assign(sweep.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
        sweep.style.setProperty("--sweep", r.height + 110 + "px");
        sweep.classList.remove("go"); void sweep.offsetWidth; sweep.classList.add("go");
      }).observe(detail, { childList: true });
      new MutationObserver(() => { const k = tabKey(); tabpanel.classList.toggle("same-item", k === lastTab); lastTab = k; number(tabpanel); }).observe(tabpanel, { childList: true });
      number(tabpanel);
      document.querySelectorAll("#legend > *, #statusChips > *").forEach((c, i) => c.style.setProperty("--i", String(Math.min(i, 12))));
      // the panels slide in once at load, and the numbers in the header count up
      if (body.classList.contains("fx-panels") && state.moving) {
        body.classList.add("s-boot"); setTimeout(() => body.classList.remove("s-boot"), 1400);
        document.querySelectorAll(".pill b").forEach((b) => {
          const n = parseInt(b.textContent, 10);
          if (!(n > 0) || String(n) !== b.textContent.trim()) return;
          const t0 = performance.now();
          const tick = (t) => { const p = Math.min(1, (t - t0) / 900); b.textContent = String(Math.round(n * (1 - Math.pow(1 - p, 3)))); if (p < 1) requestAnimationFrame(tick); else b.textContent = String(n); };
          b.textContent = "0"; requestAnimationFrame(tick);
        });
      }
    }

    apply();
    if (state.picker && Rules.IMPLEMENTED.length > 1) { picker = buildPicker(); picker.refresh(); }
    panelMotion();
    if (reducedQuery.addEventListener) reducedQuery.addEventListener("change", apply);

    return {
      get state() { return state; }, setChoice, clearChoice, apply,
      onChange(f) { listeners.push(f); },
      api,
    };
  }

  window.MapoStyles = { start, register };
})();
