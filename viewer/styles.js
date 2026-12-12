/**
 * Graph styles in the browser: works out which style and effects are in force (the theme's settings, then the reader's remembered
 * choice, through the pure rules in style-rules.cjs), puts the matching classes on <body>, offers the picker (a section of the viewer's Settings panel), and gives the side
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

  /**
   * @template {keyof HTMLElementTagNameMap} K
   * @param {K} tag
   * @param {Record<string, unknown>} [props] set on the element as it is (className, textContent, onclick, ...)
   * @param {...(Node | string)} kids
   * @returns {HTMLElementTagNameMap[K]}
   */
  const el = (tag, props, ...kids) => { const e = document.createElement(tag); Object.assign(e, props || {}); e.append(...kids); return e; };

  // ── the reader's remembered choice ───────────────────────────────────
  /** @returns {import("../core/style-rules.cjs").GraphChoice | null} */
  function readChoice() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); } catch (e) { return null; }       // blocked or unreadable: no choice
  }
  /** @param {import("../core/style-rules.cjs").GraphChoice | null} choice */
  function writeChoice(choice) {
    try { if (choice && Object.keys(choice).length) localStorage.setItem(STORAGE_KEY, JSON.stringify(choice)); else localStorage.removeItem(STORAGE_KEY); } catch (e) { /* not remembered, still works */ }
  }
  /**
   * Merge a change into a stored choice; `effects` and `orbs` merge key by key.
   * @param {unknown} current
   * @param {import("../core/style-rules.cjs").GraphChoice} patch
   * @returns {import("../core/style-rules.cjs").GraphChoice}
   */
  function mergeChoice(current, patch) {
    const next = /** @type {Record<string, unknown>} */ ({ ...Rules.normalizeChoice(current) });
    for (const [k, v] of Object.entries(patch)) {
      if (k === "effects" || k === "orbs") next[k] = { .../** @type {object} */ (next[k] || {}), .../** @type {object} */ (v) };
      else next[k] = v;
    }
    return Rules.normalizeChoice(next);
  }

  // ── the theme's settings, as the build embedded them ─────────────────
  /** @returns {Record<string, unknown>} */
  function readThemeGraph() {
    try { const g = JSON.parse(root.getAttribute("data-graph-config") || "{}"); return g && typeof g === "object" ? g : {}; } catch (e) { return {}; }
  }

  /** @type {Record<string, string>} */
  const EFFECT_LABELS = {
    cards: "Cards", parallax: "Camera follows the mouse", entrance: "Entrance animation", flow: "Light flowing along the selected component's connections",
    lights: "Lights travelling on the connections", glow: "Glow on the selection", floor: "Floor grid and light", fade: "Far lanes fade",
    fly: "Fly to the selected component", panels: "Animate the side panels",
  };
  /** @type {Record<string, string>} */
  const STYLE_LABELS = { flat: "Flat", modern: "Modern (cards)", spectacular: "Spectacular (depth and motion)", immersive: "Immersive (orbs)" };
  /** @type {Record<string, string>} */
  const ORB_LABELS = { caption: "Caption", look: "Look", size: "Size" };

  /** Which effects a style can use at all, so the picker lists only those. */
  /** @type {Record<string, string[]>} */
  const EFFECTS_OF = {
    flat: [],
    modern: ["cards", "glow", "panels"],
    spectacular: Rules.EFFECTS,
    immersive: ["glow", "floor", "entrance", "panels"],
  };

  /** Styles that draw something of their own (spectacular, immersive) register a factory here: name -> (context) => { update(state), stop() }. */
  /** @type {Record<string, StyleFactory>} */
  const factories = {};
  /**
   * @param {string} name
   * @param {StyleFactory} factory
   */
  function register(name, factory) { factories[name] = factory; }

  /**
   * @param {StyleApi} api
   * @returns {ReturnType<StyleRegistry["start"]>}
   */
  function start(api) {
    const themeGraph = readThemeGraph();
    /** @type {Pick<MediaQueryList, "matches"> & Partial<MediaQueryList>} */
    const reducedQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
    const count = api.components.length;
    let choice = readChoice();
    /** @type {{ name: string, instance: StyleInstance } | null} */
    let active = null;
    /** @type {((state: GraphState, before: GraphState | null) => void)[]} */
    const listeners = [];

    const resolve = () => Rules.resolveGraph(themeGraph, choice, { reducedMotion: reducedQuery.matches, print: false, components: count });
    let state = resolve();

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

    /** @param {import("../core/style-rules.cjs").GraphChoice} patch */
    function setChoice(patch) { choice = mergeChoice(choice, patch); writeChoice(choice); apply(); }
    function clearChoice() { choice = null; writeChoice(null); apply(); }

    // ── the picker: a section of the viewer's Settings panel ─────────────
    /** @type {{ refresh(): void } | null} */
    let picker = null;
    function buildPicker() {
      /** @param {string} label @param {string} value @param {[string, string][]} options @param {(v: string) => void} onChange @param {string[]} [disabled] */
      function selectRow(label, value, options, onChange, disabled) {
        const sel = el("select");
        for (const [v, text] of options) { const o = el("option", { value: v, textContent: text }); if (disabled && disabled.includes(v)) o.disabled = true; sel.append(o); }
        sel.value = value; sel.addEventListener("change", () => onChange(sel.value));
        return el("label", { className: "row" }, label, sel);
      }
      /** The section's content; `box` is its element, which outlives a redraw (it remembers whether Details is open). */
      /** @param {HTMLElement} box @returns {Kid[]} */
      function build(box) {
        /** @type {Kid[]} */
        const out = [];
        const styles = Rules.STYLES.filter((s) => Rules.IMPLEMENTED.includes(s));
        const limited = Rules.STYLES.filter((s) => s === "immersive" && count > Rules.LIMITS.immersiveComponents);
        out.push(selectRow("Style", state.style, styles.filter((s) => !limited.includes(s)).map((s) => [s, STYLE_LABELS[s]]), (v) => setChoice({ style: v })));
        out.push(selectRow("Motion", state.motion, [["auto", "On (automatic)"], ["off", "Off"]], (v) => setChoice({ motion: v })));
        const why = reducedQuery.matches ? "Your system asks for reduced motion, so nothing moves." : count > Rules.LIMITS.motionComponents && state.motion === "auto" ? `This map has more than ${Rules.LIMITS.motionComponents} components, so motion is off.` : "";
        if (why) out.push(el("p", { className: "note", textContent: why }));
        if (limited.length) out.push(el("p", { className: "note", textContent: `The immersive style is limited to ${Rules.LIMITS.immersiveComponents} components; this map has ${count}.` }));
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
          if (state.style === "immersive") for (const [name, spec] of Object.entries(Rules.ORB_OPTIONS)) details.append(selectRow(ORB_LABELS[name], String(/** @type {Record<string, unknown>} */ (state.orbs)[name]), spec.values.map((v) => [v, v]), (v) => setChoice({ orbs: { [name]: v } })));
          details.open = box.dataset.open === "1";
          details.addEventListener("toggle", () => { box.dataset.open = details.open ? "1" : "0"; });
          out.push(details);
        }
        out.push(el("button", { className: "reset", type: "button", textContent: "Use the map's own settings", onclick: clearChoice }));
        return out;
      }
      const section = api.settings.section("graph", "Graph style", build, 30);
      return { refresh: () => section.refresh() };
    }

    // ── side panels: motion only when another item is chosen ─────────────
    function panelMotion() {
      const detail = /** @type {HTMLElement} */ (document.getElementById("detail")), tabpanel = /** @type {HTMLElement} */ (document.getElementById("tabpanel"));
      const sweep = el("div", { id: "sweep" }); body.append(sweep);
      let lastItem = (detail.querySelector("h2") || {}).textContent || "", /** @type {string | null} */ lastTab = null;
      const tabKey = () => { const t = document.querySelector('#tabs button[aria-selected="true"]'); return t ? t.textContent : ""; };
      /** @param {HTMLElement} box */
      const number = (box) => { [...box.children].forEach((c, i) => /** @type {HTMLElement} */ (c).style.setProperty("--i", String(Math.min(i, 14)))); };
      /** @param {HTMLElement} parent @param {string} selector */
      const index = (parent, selector) => /** @type {NodeListOf<HTMLElement>} */ (parent.querySelectorAll(selector)).forEach((c, i) => c.style.setProperty("--i", String(Math.min(i, 40))));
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
      /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll("#legend > *, #statusChips > *")).forEach((c, i) => c.style.setProperty("--i", String(Math.min(i, 12))));
      // the panels slide in once at load, and the numbers in "How to read this" count up
      if (body.classList.contains("fx-panels") && state.moving) {
        body.classList.add("s-boot"); setTimeout(() => body.classList.remove("s-boot"), 1400);
        document.querySelectorAll(".glance b").forEach((b) => {
          const n = parseInt(b.textContent, 10);
          if (!(n > 0) || String(n) !== b.textContent.trim()) return;
          const t0 = performance.now();
          /** @param {number} t */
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
      /** @param {(state: GraphState, before: GraphState | null) => void} f */
      onChange(f) { listeners.push(f); },
      api,
    };
  }

  window.MapoStyles = { start, register };
})();
