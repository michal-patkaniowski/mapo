import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { readJson } from "./adapters/fs.mjs";

/**
 * Themes and branding.
 *
 * A theme is a small JSON object (colour tokens for the light and dark palettes, fonts, a brand, graph options) that the
 * owner writes in config.json (for a whole data folder) or in feature.json (for one map). Everything here works on
 * the DISPLAY side only: nothing in this file touches the data model, and the viewer's data is the same whatever the theme.
 *
 * Safety by construction: every value is validated against a strict pattern and then written into the page by this code,
 * never pasted. The one raw input, theme.css, is scanned. Brand images are embedded, so a page never fetches anything.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// The rules about graph styles are shared with the viewer (one file, no copy): which styles exist, which are drawable, which effects and options.
const Rules = createRequire(import.meta.url)("../core/style-rules.cjs");
const PKG = readJson(path.join(ROOT, "package.json"));

// ───────────────────────── the public token set ─────────────────────────

/** JSON name -> CSS custom property. These names are the stable interface; the CSS names are internal. */
export const COLOR_TOKENS = {
  bg: "--bg", panel: "--panel", panel2: "--panel2", line: "--line", text: "--text", muted: "--muted",
  accent: "--accent", accentSoft: "--accent-soft",
  new: "--new", modified: "--modified", deleted: "--deleted", missing: "--missing", untouched: "--untouched", unbuilt: "--unbuilt",
  question: "--q", risk: "--risk", ok: "--ok", warn: "--warn",
};
export const SYNTAX_TOKENS = {
  keyword: "--tk-k", string: "--tk-s", comment: "--tk-c", number: "--tk-n", function: "--tk-f", type: "--tk-t", variable: "--tk-v", attribute: "--tk-a",
};
export const GRAPH_STYLES = Rules.STYLES;
/** Styles this version can draw. Others are accepted in a theme (so a newer theme file does not break) but fall back to flat. */
export const AVAILABLE_STYLES = Rules.IMPLEMENTED;
const STYLE_HAS_DEPTH = { spectacular: true };
export const GRAPH_EFFECTS = Rules.EFFECTS;
export const MODES = ["auto", "light", "dark"];
export const MOTIONS = Rules.MOTIONS;

/** The built-in palettes. A test keeps these equal to the :root blocks in viewer/viewer.css. */
export const DEFAULTS = {
  light: {
    bg: "#f6f7f9", panel: "#ffffff", panel2: "#f0f2f5", line: "#d8dde3", text: "#1b2330", muted: "#5d6b7c",
    accent: "#2f6fed", accentSoft: "#e4edff",
    new: "#1f9d55", modified: "#c98a00", deleted: "#d64545", untouched: "#8793a3", unbuilt: "#8793a3",
    question: "#7a4cd8", risk: "#d64545", ok: "#1f9d55", warn: "#c98a00",
  },
  dark: {
    bg: "#0e0e0e", panel: "#151515", panel2: "#1d1d1d", line: "#2d2d2d", text: "#e8e8e8", muted: "#9b9b9b",
    accent: "#6b9bff", accentSoft: "#1a1f2b",
    new: "#3fb97a", modified: "#e0a526", deleted: "#f06a6a", untouched: "#8c8c8c", unbuilt: "#8c8c8c",
    question: "#a98bff", risk: "#f06a6a", ok: "#3fb97a", warn: "#e0a526",
  },
};
export const SYNTAX_DEFAULTS = {
  light: { keyword: "#cf222e", string: "#0a3069", comment: "#5b6572", number: "#0550ae", function: "#8250df", type: "#953800", variable: "#0550ae", attribute: "#116329" },
  dark: { keyword: "#ff7b72", string: "#a5d6ff", comment: "#8b949e", number: "#79c0ff", function: "#d2a8ff", type: "#ffa657", variable: "#79c0ff", attribute: "#7ee787" },
};

export const LIMITS = { imageBytes: 128 * 1024, cssBytes: 256 * 1024, glyph: 4, name: 80, helpLabel: 60, url: 500 };
export const REPO_URL = (PKG.homepage || "https://github.com/michal-patkaniowski/mapo").replace(/#.*$/, "");
export const VERSION = PKG.version;

// ───────────────────────── value checks ─────────────────────────

const NUM = "-?(?:\\d+\\.?\\d*|\\.\\d+)(?:%|deg)?";
const SEP = "(?:\\s*,\\s*|\\s+|\\s*/\\s*)";
const HEX = /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const COLOR_FN = new RegExp(`^(?:rgb|rgba|hsl|hsla)\\(\\s*${NUM}(?:${SEP}${NUM}){2,3}\\s*\\)$`);
export const isColor = (v) => typeof v === "string" && v.length <= 64 && (HEX.test(v) || COLOR_FN.test(v));

export function isFontStack(v) {
  if (typeof v !== "string" || !/^[A-Za-z0-9 ,.'"_-]{1,200}$/.test(v)) return false;
  return (v.match(/"/g) || []).length % 2 === 0 && (v.match(/'/g) || []).length % 2 === 0;
}

const isPlainText = (v, max) => typeof v === "string" && v.trim().length > 0 && v.length <= max && !/[\u0000-\u001f\u007f]/.test(v);
const isHttpUrl = (v) => {
  if (typeof v !== "string" || v.length > LIMITS.url || /[\s"'<>\\]/.test(v)) return false;
  try { return /^https?:$/.test(new URL(v).protocol); } catch { return false; }
};
const SAFE_ID = /^[A-Za-z][A-Za-z0-9_-]*$/;

// ───────────────────────── theme.css scan ─────────────────────────

/** Problems in a theme.css text, as [{ line, message }]. Comments are blanked (keeping line numbers) before the CSS-level checks. */
export function scanCss(text) {
  const problems = [];
  const lineOf = (i) => text.slice(0, i).split("\n").length;
  const raw = [[/<\/style/i, "contains \"</style\""], [/<!--/, "contains \"<!--\""], [/<script/i, "contains \"<script\""]];
  for (const [re, message] of raw) { const m = re.exec(text); if (m) problems.push({ line: lineOf(m.index), message }); }
  const bare = text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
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

// ───────────────────────── images ─────────────────────────

const IMAGE_TYPES = { svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", ico: "image/x-icon" };
const IMAGE_RE = /\.(svg|png|jpe?g|webp|gif|ico)$/i;

function looksLike(ext, buf) {
  const head = buf.subarray(0, 16);
  if (ext === "png") return head.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  if (ext === "jpg" || ext === "jpeg") return head[0] === 0xff && head[1] === 0xd8;
  if (ext === "gif") return head.subarray(0, 3).toString("latin1") === "GIF";
  if (ext === "webp") return head.subarray(0, 4).toString("latin1") === "RIFF" && head.subarray(8, 12).toString("latin1") === "WEBP";
  if (ext === "ico") return head[0] === 0 && head[1] === 0 && head[2] === 1 && head[3] === 0;
  if (ext === "svg") return /^\s*(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(buf.toString("utf8", 0, 2048).replace(/^﻿/, ""));
  return false;
}

/** Read a brand image and return a data: URI, or report why not. */
function readImage(file, add, where) {
  const fail = (message) => { add("error", where, message); return null; };
  const ext = (file.match(IMAGE_RE) || [])[1]?.toLowerCase();
  if (!ext) return fail(`"${file}" is not an image file (svg, png, jpg, webp, gif or ico)`);
  let buf;
  try { buf = fs.readFileSync(file); } catch { return fail(`cannot read ${file}`); }
  if (buf.length > LIMITS.imageBytes) return fail(`${path.basename(file)} is ${Math.ceil(buf.length / 1024)} KB, the limit is ${LIMITS.imageBytes / 1024} KB`);
  if (!looksLike(ext, buf)) return fail(`${path.basename(file)} does not look like a ${ext} file`);
  if (ext === "svg" && /<script|javascript:|\son[a-z]+\s*=/i.test(buf.toString("utf8"))) return fail(`${path.basename(file)} contains script; an svg logo must be a plain image`);
  return `data:${IMAGE_TYPES[ext]};base64,${buf.toString("base64")}`;
}

// ───────────────────────── normalising one theme object ─────────────────────────

const KNOWN = {
  top: ["preset", "mode", "brand", "fonts", "colors", "syntax", "graph"],
  brand: ["name", "logo", "favicon", "helpUrl", "helpLabel"],
  fonts: ["ui", "mono"],
  graph: ["style", "motion", "depth", "picker", "effects", "orbs"],
  orbs: [...Object.keys(Rules.ORB_OPTIONS), "orbit"],
};
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);

/**
 * Check a raw theme object and return only what is valid, in the normal shape. Invalid values are reported and dropped.
 * ctx: { baseDir (for image paths), add(level, path, message), vocabIds (Set or null) }
 */
export function normalizeTheme(raw, ctx) {
  const { baseDir, add, vocabIds } = ctx;
  const out = {};
  if (raw == null) return out;
  if (!isObj(raw)) { add("error", "theme", "must be an object"); return out; }
  const unknown = (obj, allowed, where) => { for (const k of Object.keys(obj)) if (!allowed.includes(k)) add("warn", `${where}.${k}`.replace(/^\./, ""), `unknown setting "${k}"`); };
  unknown(raw, KNOWN.top, "theme");

  if (raw.preset !== undefined) {
    if (typeof raw.preset === "string" && /^[a-z0-9-]{1,40}$/.test(raw.preset)) out.preset = raw.preset;
    else add("error", "theme.preset", "must be lowercase letters, digits and hyphens");
  }
  if (raw.mode !== undefined) {
    if (MODES.includes(raw.mode)) out.mode = raw.mode; else add("error", "theme.mode", `must be one of ${MODES.join(", ")}`);
  }

  if (raw.fonts !== undefined) {
    if (!isObj(raw.fonts)) add("error", "theme.fonts", "must be an object");
    else {
      unknown(raw.fonts, KNOWN.fonts, "theme.fonts");
      for (const k of KNOWN.fonts) if (raw.fonts[k] !== undefined) {
        if (isFontStack(raw.fonts[k])) (out.fonts ||= {})[k] = raw.fonts[k];
        else add("error", `theme.fonts.${k}`, "a font stack may contain letters, digits, spaces, commas, hyphens, periods and balanced quotes");
      }
    }
  }

  for (const [section, tokens] of [["colors", COLOR_TOKENS], ["syntax", SYNTAX_TOKENS]]) {
    const val = raw[section];
    if (val === undefined) continue;
    if (!isObj(val)) { add("error", `theme.${section}`, "must be an object with light and dark"); continue; }
    unknown(val, ["light", "dark"], `theme.${section}`);
    for (const mode of ["light", "dark"]) {
      const pal = val[mode];
      if (pal === undefined) continue;
      if (!isObj(pal)) { add("error", `theme.${section}.${mode}`, "must be an object"); continue; }
      const here = `theme.${section}.${mode}`;
      unknown(pal, section === "colors" ? [...Object.keys(tokens), "dimensions"] : Object.keys(tokens), here);
      for (const name of Object.keys(tokens)) if (pal[name] !== undefined) {
        if (isColor(pal[name])) ((out[section] ||= {})[mode] ||= {})[name] = pal[name];
        else add("error", `${here}.${name}`, `"${String(pal[name]).slice(0, 40)}" is not a colour (use #rgb, #rrggbb, #rrggbbaa, rgb(), rgba(), hsl() or hsla())`);
      }
      if (section === "colors" && pal.dimensions !== undefined) {
        if (!isObj(pal.dimensions)) { add("error", `${here}.dimensions`, "must be an object of edge dimension id to colour"); continue; }
        for (const [id, c] of Object.entries(pal.dimensions)) {
          if (!SAFE_ID.test(id)) { add("error", `${here}.dimensions.${id}`, "not a usable dimension id"); continue; }
          if (vocabIds && !vocabIds.has(id)) add("warn", `${here}.dimensions.${id}`, `no edge dimension "${id}" in the vocabulary`);
          if (isColor(c)) (((out.colors ||= {})[mode] ||= {}).dimensions ||= {})[id] = c;
          else add("error", `${here}.dimensions.${id}`, `"${String(c).slice(0, 40)}" is not a colour`);
        }
      }
    }
  }

  if (raw.graph !== undefined) {
    if (!isObj(raw.graph)) add("error", "theme.graph", "must be an object");
    else {
      const g = raw.graph;
      unknown(g, KNOWN.graph, "theme.graph");
      if (g.style !== undefined) { if (GRAPH_STYLES.includes(g.style)) (out.graph ||= {}).style = g.style; else add("error", "theme.graph.style", `must be one of ${GRAPH_STYLES.join(", ")}`); }
      if (g.motion !== undefined) { if (MOTIONS.includes(g.motion)) (out.graph ||= {}).motion = g.motion; else add("error", "theme.graph.motion", `must be one of ${MOTIONS.join(", ")}`); }
      if (g.depth !== undefined) { if (typeof g.depth === "number" && g.depth >= 0 && g.depth <= 100) (out.graph ||= {}).depth = g.depth; else add("error", "theme.graph.depth", "must be a number from 0 to 100"); }
      if (g.picker !== undefined) { if (typeof g.picker === "boolean") (out.graph ||= {}).picker = g.picker; else add("error", "theme.graph.picker", "must be true or false"); }
      if (g.effects !== undefined) {
        if (!isObj(g.effects)) add("error", "theme.graph.effects", `must be an object of switches (${GRAPH_EFFECTS.join(", ")})`);
        else for (const [k, v] of Object.entries(g.effects)) {
          if (!GRAPH_EFFECTS.includes(k)) add("warn", `theme.graph.effects.${k}`, `unknown effect "${k}" (known: ${GRAPH_EFFECTS.join(", ")})`);
          else if (typeof v !== "boolean") add("error", `theme.graph.effects.${k}`, "must be true or false");
          else ((out.graph ||= {}).effects ||= {})[k] = v;
        }
      }
      if (g.orbs !== undefined) {
        if (!isObj(g.orbs)) add("error", "theme.graph.orbs", "must be an object");
        else {
          unknown(g.orbs, KNOWN.orbs, "theme.graph.orbs");
          for (const [k, spec] of Object.entries(Rules.ORB_OPTIONS)) if (g.orbs[k] !== undefined) {
            if (spec.values.includes(g.orbs[k])) ((out.graph ||= {}).orbs ||= {})[k] = g.orbs[k]; else add("error", `theme.graph.orbs.${k}`, `must be one of ${spec.values.join(", ")}`);
          }
          if (g.orbs.orbit !== undefined) { if (typeof g.orbs.orbit === "boolean") ((out.graph ||= {}).orbs ||= {}).orbit = g.orbs.orbit; else add("error", "theme.graph.orbs.orbit", "must be true or false"); }
        }
      }
    }
  }

  if (raw.brand !== undefined) {
    if (!isObj(raw.brand)) add("error", "theme.brand", "must be an object");
    else {
      const b = raw.brand, o = (out.brand = {});
      unknown(b, KNOWN.brand, "theme.brand");
      if (b.name !== undefined) { if (isPlainText(b.name, LIMITS.name)) o.name = b.name.trim(); else add("error", "theme.brand.name", `must be text of up to ${LIMITS.name} characters`); }
      if (b.helpLabel !== undefined) { if (isPlainText(b.helpLabel, LIMITS.helpLabel)) o.helpLabel = b.helpLabel.trim(); else add("error", "theme.brand.helpLabel", `must be text of up to ${LIMITS.helpLabel} characters`); }
      if (b.helpUrl !== undefined) { if (isHttpUrl(b.helpUrl)) o.helpUrl = b.helpUrl; else add("error", "theme.brand.helpUrl", "must be an http or https URL"); }
      if (b.logo !== undefined) {
        if (typeof b.logo !== "string" || !b.logo) add("error", "theme.brand.logo", "must be an image file or a short text");
        else if (IMAGE_RE.test(b.logo)) { const uri = readImage(path.resolve(baseDir, b.logo), add, "theme.brand.logo"); if (uri) o.logo = { image: uri }; }
        else if ([...b.logo].length <= LIMITS.glyph && !/[\u0000-\u001f<>&"]/.test(b.logo) && !/[./\\]/.test(b.logo)) o.logo = { glyph: b.logo };
        else add("error", "theme.brand.logo", `is neither an image file (${Object.keys(IMAGE_TYPES).join(", ")}) nor a text of up to ${LIMITS.glyph} characters`);
      }
      if (b.favicon !== undefined) {
        if (typeof b.favicon === "string" && IMAGE_RE.test(b.favicon)) { const uri = readImage(path.resolve(baseDir, b.favicon), add, "theme.brand.favicon"); if (uri) o.favicon = uri; }
        else add("error", "theme.brand.favicon", "must be an image file (svg, png, jpg, webp, gif or ico)");
      }
      if (!Object.keys(o).length) delete out.brand;
    }
  }
  return out;
}

const REPLACED = new Set(["logo"]); // a logo is one thing: a later layer's logo replaces the earlier one instead of mixing with it
const deepMerge = (a, b) => {
  if (!isObj(a) || !isObj(b)) return b === undefined ? a : b;
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = k in a && !REPLACED.has(k) ? deepMerge(a[k], v) : v;
  return out;
};

// ───────────────────────── presets, layers, the whole resolution ─────────────────────────

/** Where a preset comes from: the data folder's themes/<name>.json (which wins) or the one shipped with Mapo. */
export function findPreset(name, dataDir) {
  if (!/^[a-z0-9-]{1,40}$/.test(name)) return null;
  for (const [source, dir] of [["data folder", path.join(dataDir, "themes")], ["shipped", path.join(ROOT, "themes")]]) {
    const file = path.join(dir, `${name}.json`);
    if (fs.existsSync(file)) return { file, source };
  }
  return null;
}

/**
 * Resolve the theme of one feature.
 * Layers, lowest first, later wins:  folder preset, folder tokens, folder theme.css, feature preset, feature tokens, feature theme.css.
 * @returns {{ layers: {name:string, theme:object, css:string}[], merged: object, issues: {level:string, path:string, message:string}[], presets: string[] }}
 */
export function resolveTheme({ env, feature, featureDir, vocabulary }) {
  const issues = [];
  const presets = [];
  const vocabIds = vocabulary ? new Set(vocabulary.dimensions.map((d) => d.id)) : null;
  const layers = [];

  const buildLayer = (name, raw, baseDir) => {
    const add = (level, p, message) => issues.push({ level, path: name === "feature" ? `feature ${p}` : p, message });
    const own = normalizeTheme(raw, { baseDir, add, vocabIds });
    let theme = own;
    if (own.preset) {
      const found = findPreset(own.preset, env.dir);
      if (!found) add("error", "theme.preset", `no preset named "${own.preset}" (shipped: ${shippedPresets().join(", ")})`);
      else {
        presets.push(`${own.preset}: ${found.source}`);
        const pAdd = (level, p, message) => issues.push({ level, path: `preset ${own.preset} ${p}`, message });
        let presetRaw;
        try { presetRaw = readJson(found.file); } catch (e) { pAdd("error", "", `cannot be read: ${e.message}`); }
        const base = presetRaw ? normalizeTheme(presetRaw, { baseDir: path.dirname(found.file), add: pAdd, vocabIds }) : {};
        if (base.preset) { pAdd("error", "preset", "a preset cannot name another preset"); delete base.preset; }
        theme = deepMerge(base, own);
      }
    }
    let css = "";
    const cssFile = path.join(baseDir, "theme.css");
    if (fs.existsSync(cssFile)) {
      const text = fs.readFileSync(cssFile, "utf8");
      const where = path.relative(process.cwd(), cssFile) || cssFile;
      if (Buffer.byteLength(text) > LIMITS.cssBytes) add("error", where, `is larger than ${LIMITS.cssBytes / 1024} KB`);
      else {
        const problems = scanCss(text);
        for (const p of problems) add("error", `${where}:${p.line}`, p.message);
        if (!problems.length) css = text;
      }
    }
    layers.push({ name, theme, css });
  };

  buildLayer("folder", env.config && env.config.theme, env.dir);
  buildLayer("feature", feature && feature.theme, featureDir);

  const merged = layers.reduce((acc, l) => deepMerge(acc, l.theme), {});
  checkGraph(merged, issues);
  checkContrast(merged, issues);
  return { layers, merged, issues, presets };
}

function shippedPresets() {
  try { return fs.readdirSync(path.join(ROOT, "themes")).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort(); } catch { return []; }
}

function checkGraph(merged, issues) {
  const g = merged.graph || {};
  const warn = (p, message) => issues.push({ level: "warn", path: `theme.graph.${p}`, message });
  if (g.style && !AVAILABLE_STYLES.includes(g.style)) warn("style", `"${g.style}" is not available in this version of Mapo yet; the flat style is used`);
  const style = AVAILABLE_STYLES.includes(g.style) ? g.style : "flat";
  const named = g.style || "flat";
  if (g.depth !== undefined && !STYLE_HAS_DEPTH[named]) warn("depth", `the ${named} style has no depth; the setting is ignored`);
  if (g.effects && Object.keys(g.effects).length && named === "flat") warn("effects", "the flat style has no effects; the settings are ignored");
  if (g.orbs && Object.keys(g.orbs).length && named !== "immersive") warn("orbs", `orb options only apply to the immersive style, not ${named}; the settings are ignored`);
  return style;
}

/** The immersive style is not offered for a map with too many components; say so (the page falls back by itself). */
export function checkGraphSize(merged, componentCount, issues) {
  const g = merged.graph || {};
  if (g.style === "immersive" && componentCount > Rules.LIMITS.immersiveComponents) {
    issues.push({ level: "warn", path: "theme.graph.style", message: `the immersive style is limited to ${Rules.LIMITS.immersiveComponents} components and this map has ${componentCount}; the flat style is used` });
  }
}

// ───────────────────────── contrast ─────────────────────────

/** [r, g, b] 0-255 of a colour value, or null when it cannot be worked out (or is not opaque). */
export function parseColor(v) {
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
  const num = (p) => parseFloat(p);
  if (/^rgb/i.test(fn[1])) return parts.slice(0, 3).map((p) => Math.max(0, Math.min(255, p.endsWith("%") ? (num(p) * 255) / 100 : num(p))));
  const h = (((num(parts[0]) % 360) + 360) % 360) / 360, s = num(parts[1]) / 100, l = num(parts[2]) / 100;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)].map((x) => x * 255);
}

const luminance = ([r, g, b]) => {
  const c = [r, g, b].map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
export function contrastRatio(a, b) {
  const x = parseColor(a), y = parseColor(b);
  if (!x || !y) return null;
  const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT_PAIRS = [["text", "bg", 4.5], ["text", "panel", 4.5], ["muted", "panel", 4.5], ["accent", "panel", 3]];
const SIGNALS = ["new", "modified", "deleted", "missing", "question", "risk", "ok", "warn"];

/** Warn about low contrast, only for pairs the theme touched (the built-in defaults are not the owner's doing). */
function checkContrast(merged, issues) {
  for (const mode of ["light", "dark"]) {
    const set = (merged.colors && merged.colors[mode]) || {};
    const eff = (name) => set[name] ?? (name === "missing" ? set.deleted ?? DEFAULTS[mode].deleted : DEFAULTS[mode][name]);
    const touched = (name) => set[name] !== undefined || (name === "missing" && set.deleted !== undefined);
    const pairs = [...TEXT_PAIRS, ...SIGNALS.map((s) => [s, "panel", 3])];
    for (const [fg, bg, need] of pairs) {
      if (!touched(fg) && !touched(bg)) continue;
      const p = `theme.colors.${mode}.${touched(fg) ? fg : bg}`;
      const r = contrastRatio(eff(fg), eff(bg));
      if (r === null) issues.push({ level: "info", path: p, message: `${fg} on ${bg}: contrast not checked (the colour is transparent or cannot be worked out)` });
      else if (r < need) issues.push({ level: "warn", path: p, message: `${fg} ${eff(fg)} on ${bg} ${eff(bg)}: contrast ${r.toFixed(1)}:1, below ${need}:1` });
    }
  }
}

// ───────────────────────── rendering into the page ─────────────────────────

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function declarations(theme, mode) {
  const out = [];
  const colors = (theme.colors && theme.colors[mode]) || {};
  for (const [name, prop] of Object.entries(COLOR_TOKENS)) if (colors[name] !== undefined) out.push(`${prop}:${colors[name]}`);
  for (const [id, c] of Object.entries(colors.dimensions || {})) out.push(`--dim-${id}:${c}`);
  const syntax = (theme.syntax && theme.syntax[mode]) || {};
  for (const [name, prop] of Object.entries(SYNTAX_TOKENS)) if (syntax[name] !== undefined) out.push(`${prop}:${syntax[name]}`);
  return out;
}

/** CSS for one layer's tokens, in the same selector structure as the built-in palettes so it wins at equal specificity. */
function layerCss(theme) {
  const light = declarations(theme, "light"), dark = declarations(theme, "dark");
  const fonts = [];
  if (theme.fonts && theme.fonts.ui) fonts.push(`--font:${theme.fonts.ui}`);
  if (theme.fonts && theme.fonts.mono) fonts.push(`--mono:${theme.fonts.mono}`);
  const out = [];
  if (light.length || fonts.length) out.push(`:root{${[...fonts, ...light].join(";")}}`);
  if (dark.length) {
    out.push(`@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){${dark.join(";")}}}`);
    out.push(`:root[data-theme="dark"]{${dark.join(";")}}`);
  }
  return out.join("\n");
}

/** The vocabulary's edge colours as --dim-<id> defaults (validated like any other colour). */
function dimensionDefaults(vocabulary) {
  const out = [];
  for (const d of (vocabulary && vocabulary.dimensions) || []) if (SAFE_ID.test(d.id || "") && isColor(d.color)) out.push(`--dim-${d.id}:${d.color}`);
  return out.length ? `:root{${out.join(";")}}` : "";
}

const builtinFavicon = (accent) => {
  const c = isColor(accent) && HEX.test(accent) ? accent : DEFAULTS.light.accent;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M16 3 29 16 16 29 3 16Z" fill="none" stroke="${c}" stroke-width="3"/><path d="M16 10 22 16 16 22 10 16Z" fill="${c}"/></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
};

/**
 * Everything the page template needs from a resolved theme.
 * @returns {{ head:string, attrs:string, logo:string, brandName:string, powered:string, title:(featureTitle:string)=>string }}
 */
export function renderTheme(resolved, vocabulary) {
  const merged = (resolved && resolved.merged) || {};
  const layers = (resolved && resolved.layers) || [];
  const brand = merged.brand || {};

  const css = [dimensionDefaults(vocabulary), ...layers.flatMap((l) => [layerCss(l.theme), l.css])].filter(Boolean).join("\n");
  const favicon = brand.favicon || (brand.logo && brand.logo.image) || builtinFavicon(merged.colors && merged.colors.light && merged.colors.light.accent);
  const head = `<link rel="icon" href="${favicon}">\n<style id="mapo-theme">\n${css}\n</style>`;

  const g = merged.graph || {};
  const style = AVAILABLE_STYLES.includes(g.style) ? g.style : "flat";
  const attrs = [
    merged.mode === "light" || merged.mode === "dark" ? `data-theme="${merged.mode}"` : null,
    `data-graph="${style}"`,
    `data-motion="${g.motion || "auto"}"`,
    `data-depth="${STYLE_HAS_DEPTH[style] && g.depth !== undefined ? g.depth : 0}"`,
    `data-picker="${g.picker === false ? "false" : "true"}"`,
    `data-graph-config="${esc(JSON.stringify(g))}"`,
  ].filter(Boolean).join(" ");

  const logo = brand.logo && brand.logo.image
    ? `<img class="logo-img" src="${brand.logo.image}" alt="">`
    : `<span class="logo" aria-hidden="true">${esc((brand.logo && brand.logo.glyph) || "◈")}</span>`;
  const brandName = brand.name ? `\n        <div class="brandname">${esc(brand.name)}</div>` : "";
  const help = brand.helpUrl ? ` <a href="${esc(brand.helpUrl)}" target="_blank" rel="noopener noreferrer">${esc(brand.helpLabel || "How to use these maps")}</a>` : "";
  const powered = `<a href="${esc(REPO_URL)}" target="_blank" rel="noopener">Powered by Mapo ${esc(VERSION)}</a>${help}`;
  return { head, attrs, logo, brandName, powered, title: (t) => (brand.name ? `${t} · ${brand.name}` : t) };
}
