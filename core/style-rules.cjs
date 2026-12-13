/**
 * The decisions behind the graph's look, as pure functions (no DOM, no storage), so they can be unit tested:
 * which style, look and effects are in force, whether anything may move, and what a stored reader's choice is allowed to say.
 *
 * Order of authority for every setting: the reader's choice (if the picker is on and the value is valid), then the theme, then the
 * built-in default. A value that is not valid is ignored, never trusted.
 *
 * Works in the browser (window.MapoStyleRules) and in node (require).
 */
"use strict";

const STYLES = ["modern"];
/** The styles this version can draw. A theme may name others (a newer theme file does not break); they are reported and the modern style is used. */
const IMPLEMENTED = ["modern"];
/**
 * Names that older versions drew, still accepted in a theme and in a reader's stored choice. "spectacular" was modern with a 3D camera
 * (the camera is gone; its effects are modern's); "flat" was the same chart with nothing switched on, so it is modern with every effect off;
 * "immersive" drew the components as orbs (gone: it is modern, and its `orbs` options are ignored).
 * @type {Record<string, string>}
 */
const LEGACY_STYLES = { flat: "modern", spectacular: "modern", immersive: "modern" };
const STYLE_NAMES = [...STYLES, ...Object.keys(LEGACY_STYLES)];

/**
 * The looks of the modern style: the same chart, drawn with other values of a few custom properties (radius, border, shadow, the
 * lane's fill, the width of the connections; see "looks" in viewer/styles.css). A look changes no geometry and runs no script.
 */
const LOOKS = ["soft", "crisp", "bold", "band"];
const DEFAULT_LOOK = "soft";

/** Effects that the modern style switches on by itself. A theme or the reader can switch each one on or off. */
const EFFECTS = ["cards", "entrance", "flow", "lights", "glow", "panels"];
/** @type {Record<string, string[]>} */
const STYLE_EFFECTS = {
  modern: ["cards", "entrance", "flow", "lights", "glow", "panels"],
};
/** Effects that are an animation, and so are off whenever motion is not allowed. */
const MOTION_EFFECTS = ["entrance", "flow", "lights"];

const MOTIONS = ["auto", "off"];

const LIMITS = { motionComponents: 150 };

/** @typedef {{ style?: string, look?: string, motion?: string, effects?: Record<string, boolean> }} GraphChoice */

/** @param {unknown} v @returns {v is Record<string, unknown>} */
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
/** The value if it is one of the allowed ones, else undefined. @param {unknown} v @param {string[]} allowed @returns {string | undefined} */
const oneOf = (v, allowed) => (typeof v === "string" && allowed.includes(v) ? v : undefined);

/**
 * Keep only what a stored reader's choice may validly say. Anything else (unknown names, wrong types, garbage, the options of the
 * orbs that are gone) is dropped.
 * @param {unknown} raw
 * @returns {GraphChoice}
 */
function normalizeChoice(raw) {
  /** @type {GraphChoice} */
  const out = {};
  if (!isObject(raw)) return out;
  const style = oneOf(raw.style, STYLE_NAMES); if (style) out.style = style;
  const look = oneOf(raw.look, LOOKS); if (look) out.look = look;
  const motion = oneOf(raw.motion, MOTIONS); if (motion) out.motion = motion;
  if (isObject(raw.effects)) {
    /** @type {Record<string, boolean>} */
    const effects = {};
    for (const name of EFFECTS) { const v = raw.effects[name]; if (typeof v === "boolean") effects[name] = v; }
    if (Object.keys(effects).length) out.effects = effects;
  }
  return out;
}

/**
 * May anything animate?
 * @param {{ motion?: string, reducedMotion?: boolean, print?: boolean, components?: number }} [options]
 * @returns {boolean}
 */
function motionAllowed({ motion = "auto", reducedMotion = false, print = false, components = 0 } = {}) {
  if (reducedMotion || print) return false;
  if (motion === "off") return false;
  if (motion === "auto" && components > LIMITS.motionComponents) return false;
  return true;
}

/**
 * The style, look and settings in force.
 * @param {unknown} theme     the theme's `graph` settings as the build embedded them (already validated)
 * @param {unknown} choice    the reader's stored choice, as read (it is normalised here)
 * @param {{reducedMotion?:boolean, print?:boolean, components?:number}} env
 */
function resolveGraph(theme, choice, env = {}) {
  /** @type {GraphChoice & { picker?: boolean }} */
  const t = isObject(theme) ? theme : {};
  const picker = t.picker !== false;
  const c = picker ? normalizeChoice(choice) : {};
  const components = env.components || 0;

  const named = oneOf(c.style, STYLE_NAMES) || oneOf(t.style, STYLE_NAMES) || "modern";
  const style = LEGACY_STYLES[named] || named;
  const plain = named === "flat";                 // modern with nothing on, unless the theme or the reader switches something on
  const look = oneOf(c.look, LOOKS) || oneOf(t.look, LOOKS) || DEFAULT_LOOK;

  const motion = c.motion || oneOf(t.motion, MOTIONS) || "auto";
  const moving = motionAllowed({ motion, reducedMotion: env.reducedMotion, print: env.print, components });

  const requested = { ...(isObject(t.effects) ? t.effects : {}), ...(c.effects || {}) };
  /** @type {Record<string, boolean>} */
  const effects = {};
  for (const name of EFFECTS) {
    let on = !plain && STYLE_EFFECTS[style].includes(name);
    if (typeof requested[name] === "boolean") on = requested[name];
    if (!moving && MOTION_EFFECTS.includes(name)) on = false;
    effects[name] = on;
  }

  return { style, look, motion, moving, effects, picker, chosen: c };
}

module.exports = { STYLES, IMPLEMENTED, LEGACY_STYLES, STYLE_NAMES, LOOKS, DEFAULT_LOOK, EFFECTS, STYLE_EFFECTS, MOTION_EFFECTS, MOTIONS, LIMITS, normalizeChoice, motionAllowed, resolveGraph };
