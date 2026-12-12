/**
 * What makes a theme value acceptable, and the checks on a whole theme: colours, font stacks, text, URLs, a theme.css text, the
 * contrast of the palettes, the graph options against the styles this version can draw, and how layers merge. Pure: values in, answers
 * and issues out; nothing here reads a file.
 */
const Rules = require("./style-rules.cjs");
const { LIMITS, DEFAULTS, AVAILABLE_STYLES } = require("./theme-tokens.cjs");

/**
 * @param {unknown} v
 * @returns {boolean}
 */
const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);

const NUM = "-?(?:\\d+\\.?\\d*|\\.\\d+)(?:%|deg)?";
const SEP = "(?:\\s*,\\s*|\\s+|\\s*/\\s*)";
const HEX = /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const COLOR_FN = new RegExp(`^(?:rgb|rgba|hsl|hsla)\\(\\s*${NUM}(?:${SEP}${NUM}){2,3}\\s*\\)$`);
/**
 * @param {unknown} v
 * @returns {boolean}
 */
const isColor = (v) => typeof v === "string" && v.length <= 64 && (HEX.test(v) || COLOR_FN.test(v));

/**
 * @param {unknown} v
 * @returns {boolean}
 */
function isFontStack(v) {
  if (typeof v !== "string" || !/^[A-Za-z0-9 ,.'"_-]{1,200}$/.test(v)) return false;
  return (v.match(/"/g) || []).length % 2 === 0 && (v.match(/'/g) || []).length % 2 === 0;
}

/**
 * @param {unknown} v
 * @param {number} max
 * @returns {boolean}
 */
const isPlainText = (v, max) => typeof v === "string" && v.trim().length > 0 && v.length <= max && !/[\u0000-\u001f\u007f]/.test(v);
/**
 * @param {unknown} v
 * @returns {boolean}
 */
const isHttpUrl = (v) => {
  if (typeof v !== "string" || v.length > LIMITS.url || /[\s"'<>\\]/.test(v)) return false;
  try { return /^https?:$/.test(new URL(v).protocol); } catch { return false; }
};
const SAFE_ID = /^[A-Za-z][A-Za-z0-9_-]*$/;

/**
 * Problems in a theme.css text, as [{ line, message }]. Comments are blanked (keeping line numbers) before the CSS-level checks.
 * @param {string} text
 * @returns {{ line: number, message: string }[]}
 */
function scanCss(text) {
  /** @type {{ line: number, message: string }[]} */
  const problems = [];
  /** @param {number} i */
  const lineOf = (i) => text.slice(0, i).split("\n").length;
  /** @type {[RegExp, string][]} */
  const raw = [[/<\/style/i, "contains \"</style\""], [/<!--/, "contains \"<!--\""], [/<script/i, "contains \"<script\""]];
  for (const [re, message] of raw) { const m = re.exec(text); if (m) problems.push({ line: lineOf(m.index), message }); }
  const bare = text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
  /** @type {[RegExp, string][]} */
  const css = [
    [/@import\b/i, "@import is not allowed (a map never fetches anything)"],
    [/\\/, "backslash escapes are not allowed (they would hide what the file does from the check)"],
    [/(?:-webkit-)?image-set\s*\(/i, "image-set() is not allowed (it can load remote images)"],
    [/expression\s*\(/i, "expression() is not allowed"],
    [/behavior\s*:|-moz-binding\s*:/i, "behavior and -moz-binding are not allowed"],
  ];
  for (const [re, message] of css) { const m = re.exec(bare); if (m) problems.push({ line: lineOf(m.index), message }); }
  const url = /url\s*\(\s*(['"]?)([^)]*)/gi;
  for (let m; (m = url.exec(bare));) if (!/^data:/i.test(m[2].trim())) problems.push({ line: lineOf(m.index), message: "url() may only point to a data: URI (a map never fetches anything)" });
  return problems.sort((a, b) => a.line - b.line);
}

const REPLACED = new Set(["logo"]); // a logo is one thing: a later layer's logo replaces the earlier one instead of mixing with it
/**
 * Merges two theme objects of any depth; what they hold has been checked by now, and the logo is replaced, not mixed.
 * @param {any} a
 * @param {any} b
 * @returns {any}
 */
const deepMerge = (a, b) => {
  if (!isObj(a) || !isObj(b)) return b === undefined ? a : b;
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = k in a && !REPLACED.has(k) ? deepMerge(a[k], v) : v;
  return out;
};

/**
 * @param {import("../types/index.js").Theme} merged
 * @param {import("../types/index.js").Issue[]} issues
 * @returns {string} the style that will be drawn
 */
function checkGraph(merged, issues) {
  const g = merged.graph || {};
  /** @param {string} p @param {string} message */
  const warn = (p, message) => issues.push({ level: "warn", path: `theme.graph.${p}`, message });
  const legacy = g.style ? Rules.LEGACY_STYLES[g.style] : undefined;
  if (g.style === "flat") warn("style", "\"flat\" is now the modern style with every effect off; name \"modern\" and switch the effects you want (see docs/theming.md)");
  else if (legacy) warn("style", `"${g.style}" is now the modern style (the 3D camera is gone; the other effects are modern's)`);
  else if (g.style && !AVAILABLE_STYLES.includes(g.style)) warn("style", `"${g.style}" is not available in this version of Mapo yet; the modern style is used`);
  const style = legacy || (g.style && AVAILABLE_STYLES.includes(g.style) ? g.style : "modern");
  const named = style;
  if (g.depth !== undefined) warn("depth", "depth belonged to the 3D camera, which is gone; the setting is ignored");
  if (g.orbs && Object.keys(g.orbs).length && named !== "immersive") warn("orbs", `orb options only apply to the immersive style, not ${named}; the settings are ignored`);
  return style;
}

/**
 * The immersive style is not offered for a map with too many components; say so (the page falls back by itself).
 * @param {import("../types/index.js").Theme} merged
 * @param {number} componentCount
 * @param {import("../types/index.js").Issue[]} issues
 * @returns {void}
 */
function checkGraphSize(merged, componentCount, issues) {
  const g = merged.graph || {};
  if (g.style === "immersive" && componentCount > Rules.LIMITS.immersiveComponents) {
    issues.push({ level: "warn", path: "theme.graph.style", message: `the immersive style is limited to ${Rules.LIMITS.immersiveComponents} components and this map has ${componentCount}; the modern style is used` });
  }
}

/**
 * [r, g, b] 0-255 of a colour value, or null when it cannot be worked out (or is not opaque).
 * @param {unknown} v
 * @returns {number[] | null}
 */
function parseColor(v) {
  if (typeof v !== "string") return null;
  let m;
  if ((m = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(v))) {
    let h = m[1];
    if (h.length <= 4) h = [...h].map((c) => c + c).join("");
    if (h.length === 8 && parseInt(h.slice(6), 16) < 255) return null;
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  }
  const fn = /^(rgba?|hsla?)\(\s*(.+?)\s*\)$/i.exec(v);
  if (!fn) return null;
  const parts = fn[2].split(/\s*[,/]\s*|\s+/).filter(Boolean);
  if (parts.length === 4 && parseFloat(parts[3]) * (parts[3].endsWith("%") ? 0.01 : 1) < 1) return null;
  /** @param {string} p */
  const num = (p) => parseFloat(p);
  if (/^rgb/i.test(fn[1])) return parts.slice(0, 3).map((p) => Math.max(0, Math.min(255, p.endsWith("%") ? (num(p) * 255) / 100 : num(p))));
  const h = (((num(parts[0]) % 360) + 360) % 360) / 360, s = num(parts[1]) / 100, l = num(parts[2]) / 100;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  /** @param {number} t */
  const f = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)].map((x) => x * 255);
}

/**
 * @param {number[]} rgb
 * @returns {number}
 */
const luminance = ([r, g, b]) => {
  const c = [r, g, b].map((/** @type {number} */ x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
/**
 * @param {unknown} a
 * @param {unknown} b
 * @returns {number | null}
 */
function contrastRatio(a, b) {
  const x = parseColor(a), y = parseColor(b);
  if (!x || !y) return null;
  const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}

/** @type {[string, string, number][]} */
const TEXT_PAIRS = [["text", "bg", 4.5], ["text", "panel", 4.5], ["muted", "panel", 4.5], ["accent", "panel", 3]];
const SIGNALS = ["new", "modified", "deleted", "missing", "question", "risk", "ok", "warn"];

/**
 * Warn about low contrast, only for pairs the theme touched (the built-in defaults are not the owner's doing).
 * @param {import("../types/index.js").Theme} merged
 * @param {import("../types/index.js").Issue[]} issues
 * @returns {void}
 */
function checkContrast(merged, issues) {
  for (const mode of /** @type {("light" | "dark")[]} */ (["light", "dark"])) {
    const set = (merged.colors && merged.colors[mode]) || {};
    /** @param {string} name @returns {string} */
    const eff = (name) => set[name] ?? (name === "missing" ? set.deleted ?? DEFAULTS[mode].deleted : DEFAULTS[mode][name]);
    /** @param {string} name */
    const touched = (name) => set[name] !== undefined || (name === "missing" && set.deleted !== undefined);
    /** @type {[string, string, number][]} */
    const pairs = [...TEXT_PAIRS, ...SIGNALS.map((s) => /** @type {[string, string, number]} */ ([s, "panel", 3]))];
    for (const [fg, bg, need] of pairs) {
      if (!touched(fg) && !touched(bg)) continue;
      const p = `theme.colors.${mode}.${touched(fg) ? fg : bg}`;
      const r = contrastRatio(eff(fg), eff(bg));
      if (r === null) issues.push({ level: "info", path: p, message: `${fg} on ${bg}: contrast not checked (the colour is transparent or cannot be worked out)` });
      else if (r < need) issues.push({ level: "warn", path: p, message: `${fg} ${eff(fg)} on ${bg} ${eff(bg)}: contrast ${r.toFixed(1)}:1, below ${need}:1` });
    }
  }
}

module.exports = { isObj, HEX, SAFE_ID, isColor, isFontStack, isPlainText, isHttpUrl, scanCss, deepMerge, checkGraph, checkGraphSize, parseColor, contrastRatio, checkContrast };
