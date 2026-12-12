/**
 * The decisions behind the graph styles, as pure functions (no DOM, no storage), so they can be unit tested:
 * which style and effects are in force, whether anything may move, and what a stored reader's choice is allowed to say.
 *
 * Order of authority for every setting: the reader's choice (if the picker is on and the value is valid), then the theme, then the
 * built-in default of the style. A value that is not valid is ignored, never trusted.
 *
 * Works in the browser (window.MapoStyleRules) and in node (require).
 */
"use strict";

const STYLES = ["modern", "immersive"];
/** The styles this version can draw. A theme may name others (a newer theme file does not break); they are reported and the modern style is used. */
const IMPLEMENTED = ["modern", "immersive"];
/**
 * Names that older versions drew, still accepted in a theme and in a reader's stored choice. "spectacular" was modern with a 3D camera
 * (the camera is gone; its effects are modern's); "flat" was the same chart with nothing switched on, so it is modern with every effect off.
 * @type {Record<string, string>}
 */
const LEGACY_STYLES = { flat: "modern", spectacular: "modern" };
const STYLE_NAMES = [...STYLES, ...Object.keys(LEGACY_STYLES)];

/** Effects that a style switches on by itself. A theme or the reader can switch each one on or off. */
const EFFECTS = ["cards", "entrance", "flow", "lights", "glow", "panels"];
/** @type {Record<string, string[]>} */
const STYLE_EFFECTS = {
  modern: ["cards", "entrance", "flow", "lights", "glow", "panels"],
  immersive: ["panels", "glow", "entrance"],
};
/** Effects that are an animation, and so are off whenever motion is not allowed. */
const MOTION_EFFECTS = ["entrance", "flow", "lights"];

/** @type {Record<string, { values: string[], default: string }>} */
const ORB_OPTIONS = {
  caption: { values: ["inside", "below", "beside"], default: "below" },
  look: { values: ["quiet", "solid"], default: "quiet" },
  size: { values: ["uniform", "connections"], default: "uniform" },
};
/** Values older versions had, still accepted and read as what they became: the glossy and glass balls are `quiet`, the flat discs `solid`. */
/** @type {Record<string, Record<string, string>>} */
const ORB_ALIASES = { look: { glossy: "quiet", glass: "quiet", flat: "solid" } };
const MOTIONS = ["auto", "off"];

/**
 * The value an orb option means: itself when it is one of the allowed ones, what an older value became, else undefined.
 * @param {string} name  the option: caption, look or size
 * @param {unknown} v
 * @returns {string | undefined}
 */
function orbValue(name, v) {
  const spec = ORB_OPTIONS[name];
  if (!spec || typeof v !== "string") return undefined;
  if (spec.values.includes(v)) return v;
  return (ORB_ALIASES[name] || {})[v];
}

const LIMITS = { motionComponents: 150, immersiveComponents: 120 };

/** @typedef {{ style?: string, motion?: string, effects?: Record<string, boolean>, orbs?: Record<string, string | boolean> }} GraphChoice */

/** @param {unknown} v @returns {v is Record<string, unknown>} */
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
/** The value if it is one of the allowed ones, else undefined. @param {unknown} v @param {string[]} allowed @returns {string | undefined} */
const oneOf = (v, allowed) => (typeof v === "string" && allowed.includes(v) ? v : undefined);

/**
 * Keep only what a stored reader's choice may validly say. Anything else (unknown names, wrong types, garbage) is dropped.
 * @param {unknown} raw
 * @returns {GraphChoice}
 */
function normalizeChoice(raw) {
  /** @type {GraphChoice} */
  const out = {};
  if (!isObject(raw)) return out;
  const style = oneOf(raw.style, STYLE_NAMES); if (style) out.style = style;
  const motion = oneOf(raw.motion, MOTIONS); if (motion) out.motion = motion;
  if (isObject(raw.effects)) {
    /** @type {Record<string, boolean>} */
    const effects = {};
    for (const name of EFFECTS) { const v = raw.effects[name]; if (typeof v === "boolean") effects[name] = v; }
    if (Object.keys(effects).length) out.effects = effects;
  }
  if (isObject(raw.orbs)) {
    /** @type {Record<string, string | boolean>} */
    const orbs = {};
    for (const name of Object.keys(ORB_OPTIONS)) { const v = orbValue(name, raw.orbs[name]); if (v) orbs[name] = v; }
    if (typeof raw.orbs.orbit === "boolean") orbs.orbit = raw.orbs.orbit;
    if (Object.keys(orbs).length) out.orbs = orbs;
  }
  return out;
}

/**
 * May anything animate or move the camera?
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
 * The style and settings in force.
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

  const immersiveOk = components <= LIMITS.immersiveComponents;
  const available = STYLES.filter((s) => IMPLEMENTED.includes(s) && (s !== "immersive" || immersiveOk));
  const named = oneOf(c.style, [...available, ...Object.keys(LEGACY_STYLES)]) || oneOf(t.style, [...available, ...Object.keys(LEGACY_STYLES)]) || "modern";
  const style = LEGACY_STYLES[named] || named;
  const plain = named === "flat";                 // modern with nothing on, unless the theme or the reader switches something on
  const sizeLimited = !immersiveOk && (c.style === "immersive" || t.style === "immersive");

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
  /** @type {{ caption: string, look: string, size: string, orbit: boolean }} */
  const orbs = { caption: ORB_OPTIONS.caption.default, look: ORB_OPTIONS.look.default, size: ORB_OPTIONS.size.default, orbit: true };
  for (const source of /** @type {Record<string, unknown>[]} */ ([isObject(t.orbs) ? t.orbs : {}, c.orbs || {}])) {
    for (const name of Object.keys(ORB_OPTIONS)) { const v = orbValue(name, source[name]); if (v) /** @type {Record<string, unknown>} */ (orbs)[name] = v; }
    if (typeof source.orbit === "boolean") orbs.orbit = source.orbit;
  }
  if (!moving) orbs.orbit = false;

  return { style, motion, moving, effects, orbs, picker, available, sizeLimited, chosen: c };
}

// ── the immersive style: pure parts ──────────────────────────────────

/** Cell sizes per caption position. A lane with more items than `rows` wraps into further columns, so a long lane stays compact. */
/** @type {Record<string, { rows: number, cellX: number, cellY: number, radius: number }>} */
const ORB_GRID = {
  beside: { rows: 10, cellX: 216, cellY: 68, radius: 19 },
  below: { rows: 8, cellX: 124, cellY: 94, radius: 21 },
  inside: { rows: 8, cellX: 120, cellY: 100, radius: 38 },
};
const ORB_LANE_GAP = 70, ORB_LANE_DEPTH = 70;

/**
 * Where the orbs go. The lanes keep their order, left to right; each is a slab, and a lane with more items than the grid has rows
 * wraps into further columns. The middle lane is nearest the viewer. Coordinates are centred on (0, 0).
 * @param {{label:string, items:string[]}[]} lanes
 * @param {string} caption  where the caption goes: inside, below or beside
 * @returns {{centres:Map<string,{x:number,y:number,z:number,lane:number}>, boxes:{ title: string, x0: number, x1: number, y0: number, y1: number, z: number }[], extent:{w:number,h:number}}}
 */
function orbLayout(lanes, caption) {
  const g = ORB_GRID[caption] || ORB_GRID.inside, middle = (lanes.length - 1) / 2;
  /** @type {Map<string, { x: number, y: number, z: number, lane: number }>} */
  const centres = new Map();
  /** @type {{ title: string, x0: number, x1: number, y0: number, y1: number, z: number }[]} */
  const boxes = [];
  let x = 0, tallest = 0;
  lanes.forEach((lane, li) => {
    const cols = Math.ceil(lane.items.length / g.rows), rows = Math.min(g.rows, lane.items.length), z = (middle - Math.abs(li - middle)) * ORB_LANE_DEPTH;
    tallest = Math.max(tallest, rows);
    lane.items.forEach((id, j) => centres.set(id, { x: x + Math.floor(j / g.rows) * g.cellX + (caption === "beside" ? 32 : g.cellX / 2), y: ((j % g.rows) - (rows - 1) / 2) * g.cellY, z, lane: li }));
    boxes.push({ title: lane.label, x0: x - 14, x1: x + cols * g.cellX + 6, y0: -((rows - 1) / 2) * g.cellY - g.cellY / 2 - 34, y1: ((rows - 1) / 2) * g.cellY + g.cellY / 2 + 12, z: z - 8 });
    x += cols * g.cellX + ORB_LANE_GAP;
  });
  const total = Math.max(0, x - ORB_LANE_GAP);
  for (const c of centres.values()) c.x -= total / 2;
  for (const b of boxes) { b.x0 -= total / 2; b.x1 -= total / 2; }
  return { centres, boxes, extent: { w: total + 60, h: tallest * g.cellY + 120 } };
}

/** Break a name into a few short lines for a caption inside an orb: after spaces, dots, dashes and slashes, and between camelCase words. */
/** @param {string} name @param {number} perLine @param {number} maxLines @returns {string[]} */
function nameLines(name, perLine, maxLines) {
  const BREAK = String.fromCharCode(0x200b);      // an invisible mark where a camelCase name may break
  const parts = String(name).replace(/([a-z0-9])([A-Z])/g, "$1" + BREAK + "$2").split(new RegExp("(?<=[\\s.\\-_/" + BREAK + "])")).filter(Boolean);
  const lines = [""];
  for (const p of parts) {
    const cur = lines[lines.length - 1];
    if (!cur || (cur + p).trim().length <= perLine) lines[lines.length - 1] = cur + p;
    else if (lines.length < maxLines) lines.push(p);
    else lines[lines.length - 1] += p;
  }
  return lines.map((l) => l.split(BREAK).join("").trim()).map((l) => (l.length > perLine ? l.slice(0, perLine - 1) + "…" : l));
}

/** What `id` depends on (`ins`: edges that arrive at it) and what depends on it (`outs`), each component once. */
/** @param {{ from: string, to: string }[]} edges @param {string} id @returns {{ ins: string[], outs: string[] }} */
function neighbours(edges, id) {
  /** @type {string[]} */
  const outs = [];
  /** @type {string[]} */
  const ins = [];
  for (const e of edges) {
    if (e.from === id && e.to !== id && !outs.includes(e.to)) outs.push(e.to);
    if (e.to === id && e.from !== id && !ins.includes(e.from) && !outs.includes(e.from)) ins.push(e.from);
  }
  return { ins: ins.filter((x) => !outs.includes(x)), outs };
}

/**
 * What is emphasised: the orb under the pointer (or with the keyboard focus) and what it is connected to; else what is selected
 * (one component and its connections, or the components a question, risk, flow or commit concerns); else what a filter leaves.
 * @param {{hover?:string|null, selected?:{type:string,id:string}|null, sel:Set<string>, ring:Set<string>, filtered?:Set<string>|null}} state
 *        `selected` is what the reader chose (a component, a question, a flow step, ...); `sel` and `ring` are the components it highlights
 * @param {{ from: string, to: string }[]} edges
 * @param {Iterable<string>} knownIds
 * @returns {{focus:string|null, set:Set<string>}|null}
 */
function emphasisOf({ hover = null, selected = null, sel, ring, filtered = null }, edges, knownIds) {
  const known = new Set(knownIds);
  /** @param {string} id */
  const around = (id) => { const { ins, outs } = neighbours(edges, id); return new Set([id, ...ins, ...outs]); };
  if (hover && known.has(hover)) return { focus: hover, set: around(hover) };
  if (selected && selected.type === "component") return known.has(selected.id) ? { focus: selected.id, set: around(selected.id) } : null;
  if (sel.size || ring.size) return { focus: null, set: new Set([...sel, ...ring].filter((id) => known.has(id))) };
  if (filtered && filtered.size && filtered.size < known.size) return { focus: null, set: new Set(filtered) };
  return null;
}

/**
 * Perspective projection of a point in the orbs' space for a camera `cam` looking at a W x H stage.
 * @param {{ lx?: number, ly?: number, tx?: number, ty?: number, k: number, uz: number, yaw: number, pitch: number }} cam
 * @param {{ w: number, h: number }} view
 * @param {number} X @param {number} Y @param {number} Z
 * @param {number} [perspective]
 * @returns {{ x: number, y: number, f: number, z: number, behind: boolean }}
 */
function project(cam, view, X, Y, Z, perspective) {
  const P = perspective || 1100;
  X -= cam.lx || 0; Y -= cam.ly || 0;
  const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cx = Math.cos(cam.pitch), sx = Math.sin(cam.pitch);
  const x1 = X * cy + Z * sy, z1 = -X * sy + Z * cy;
  const y2 = Y * cx - z1 * sx, z2 = Y * sx + z1 * cx;
  const f = P / Math.max(80, P - z2);
  return { x: view.w / 2 + (cam.tx || 0) + x1 * f * cam.k * cam.uz, y: view.h / 2 + (cam.ty || 0) + y2 * f * cam.k * cam.uz, f, z: z2, behind: z2 > P - 90 };
}

module.exports = { ORB_GRID, orbLayout, nameLines, neighbours, emphasisOf, project, STYLES, IMPLEMENTED, LEGACY_STYLES, STYLE_NAMES, EFFECTS, STYLE_EFFECTS, MOTION_EFFECTS, ORB_OPTIONS, ORB_ALIASES, orbValue, MOTIONS, LIMITS, normalizeChoice, motionAllowed, resolveGraph };
