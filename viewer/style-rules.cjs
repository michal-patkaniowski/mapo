/**
 * The decisions behind the graph styles, as pure functions (no DOM, no storage), so they can be unit tested:
 * which style and effects are in force, whether anything may move, and what a stored reader's choice is allowed to say.
 *
 * Order of authority for every setting: the reader's choice (if the picker is on and the value is valid), then the theme, then the
 * built-in default of the style. A value that is not valid is ignored, never trusted.
 *
 * Works in the browser (window.MapoStyleRules) and in node (require).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MapoStyleRules = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const STYLES = ["flat", "modern", "spectacular", "immersive"];
  /** The styles this version can draw. A theme may name the others; they are reported and the flat style is used. */
  const IMPLEMENTED = ["flat", "modern", "spectacular"];

  /** Effects that a style switches on by itself. A theme or the reader can switch each one on or off. */
  const EFFECTS = ["cards", "parallax", "entrance", "flow", "lights", "glow", "floor", "fade", "fly", "panels"];
  const STYLE_EFFECTS = {
    flat: [],
    modern: ["cards", "panels"],
    spectacular: EFFECTS.slice(),
    immersive: ["panels", "glow", "floor", "entrance"],
  };
  /** Effects that are a camera or an animation, and so are off whenever motion is not allowed. */
  const MOTION_EFFECTS = ["parallax", "entrance", "flow", "lights", "fly"];

  const ORB_OPTIONS = {
    caption: { values: ["inside", "below", "beside"], default: "inside" },
    look: { values: ["glossy", "glass", "flat"], default: "glossy" },
    size: { values: ["uniform", "connections"], default: "uniform" },
  };
  const MOTIONS = ["auto", "off"];

  const LIMITS = { motionComponents: 150, immersiveComponents: 120, depthDefault: 90 };

  const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  const oneOf = (v, allowed) => (allowed.includes(v) ? v : undefined);

  /**
   * Keep only what a stored reader's choice may validly say. Anything else (unknown names, wrong types, garbage) is dropped.
   * @returns {{style?:string, motion?:string, depth?:number, effects?:Object<string,boolean>, orbs?:Object}}
   */
  function normalizeChoice(raw) {
    const out = {};
    if (!isObject(raw)) return out;
    const style = oneOf(raw.style, STYLES); if (style) out.style = style;
    const motion = oneOf(raw.motion, MOTIONS); if (motion) out.motion = motion;
    if (typeof raw.depth === "number" && raw.depth >= 0 && raw.depth <= 100) out.depth = raw.depth;
    if (isObject(raw.effects)) {
      const effects = {};
      for (const name of EFFECTS) if (typeof raw.effects[name] === "boolean") effects[name] = raw.effects[name];
      if (Object.keys(effects).length) out.effects = effects;
    }
    if (isObject(raw.orbs)) {
      const orbs = {};
      for (const [name, spec] of Object.entries(ORB_OPTIONS)) { const v = oneOf(raw.orbs[name], spec.values); if (v) orbs[name] = v; }
      if (typeof raw.orbs.orbit === "boolean") orbs.orbit = raw.orbs.orbit;
      if (Object.keys(orbs).length) out.orbs = orbs;
    }
    return out;
  }

  /** May anything animate or move the camera? */
  function motionAllowed({ motion = "auto", reducedMotion = false, print = false, components = 0 } = {}) {
    if (reducedMotion || print) return false;
    if (motion === "off") return false;
    if (motion === "auto" && components > LIMITS.motionComponents) return false;
    return true;
  }

  /**
   * The style and settings in force.
   * @param {object} theme      the theme's `graph` settings as the build embedded them (already validated)
   * @param {object} choice     the reader's stored choice, as read (it is normalised here)
   * @param {{reducedMotion?:boolean, print?:boolean, components?:number}} env
   */
  function resolveGraph(theme, choice, env = {}) {
    const t = isObject(theme) ? theme : {};
    const picker = t.picker !== false;
    const c = picker ? normalizeChoice(choice) : {};
    const components = env.components || 0;

    const immersiveOk = components <= LIMITS.immersiveComponents;
    const available = STYLES.filter((s) => IMPLEMENTED.includes(s) && (s !== "immersive" || immersiveOk));
    let style = oneOf(c.style, available) || oneOf(t.style, available);
    if (!style) style = "flat";
    const sizeLimited = !immersiveOk && (c.style === "immersive" || t.style === "immersive");

    const motion = c.motion || oneOf(t.motion, MOTIONS) || "auto";
    const moving = motionAllowed({ motion, reducedMotion: env.reducedMotion, print: env.print, components });

    const requested = { ...(isObject(t.effects) ? t.effects : {}), ...(c.effects || {}) };
    const effects = {};
    for (const name of EFFECTS) {
      let on = STYLE_EFFECTS[style].includes(name);
      if (style !== "flat" && typeof requested[name] === "boolean") on = requested[name];
      if (style === "flat") on = false;
      if (!moving && MOTION_EFFECTS.includes(name)) on = false;
      effects[name] = on;
    }
    const depth = style === "spectacular" ? (c.depth ?? (typeof t.depth === "number" ? t.depth : LIMITS.depthDefault)) : 0;
    const orbs = { caption: ORB_OPTIONS.caption.default, look: ORB_OPTIONS.look.default, size: ORB_OPTIONS.size.default, orbit: true };
    for (const source of [isObject(t.orbs) ? t.orbs : {}, c.orbs || {}]) {
      for (const [name, spec] of Object.entries(ORB_OPTIONS)) { const v = oneOf(source[name], spec.values); if (v) orbs[name] = v; }
      if (typeof source.orbit === "boolean") orbs.orbit = source.orbit;
    }
    if (!moving) orbs.orbit = false;

    return { style, motion, moving, effects, depth, orbs, picker, available, sizeLimited, chosen: c };
  }

  return { STYLES, IMPLEMENTED, EFFECTS, STYLE_EFFECTS, MOTION_EFFECTS, ORB_OPTIONS, MOTIONS, LIMITS, normalizeChoice, motionAllowed, resolveGraph };
});
