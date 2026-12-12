import path from "node:path";
import Rules from "../../../core/style-rules.cjs";
import tokens from "../../../core/theme-tokens.cjs";
import checks from "../../../core/theme-checks.cjs";
import { IMAGE_TYPES, IMAGE_RE, readImage } from "./images.mjs";

const { COLOR_TOKENS, SYNTAX_TOKENS, GRAPH_STYLES, GRAPH_EFFECTS, REMOVED_EFFECTS, MODES, MOTIONS, LIMITS } = tokens;
const { isObj, SAFE_ID, isColor, isFontStack, isPlainText, isHttpUrl } = checks;

const KNOWN = {
  top: ["preset", "mode", "brand", "fonts", "colors", "syntax", "graph"],
  brand: ["name", "logo", "favicon", "helpUrl", "helpLabel"],
  fonts: /** @type {("ui" | "mono")[]} */ (["ui", "mono"]),
  graph: ["style", "motion", "depth", "picker", "effects", "orbs"],
  orbs: [...Object.keys(Rules.ORB_OPTIONS), "orbit"],
};

/**
 * Check a raw theme object and return only what is valid, in the normal shape. Invalid values are reported and dropped.
 * @param {any} raw a theme somebody wrote: it is untrusted, and every value of it is checked in here
 * @param {import("../../../types/index.js").ThemeContext} ctx baseDir is where image paths start, add reports a problem, vocabIds are the edge dimensions the vocabulary has
 * @returns {import("../../../types/index.js").Theme}
 */
export function normalizeTheme(raw, ctx) {
  const { baseDir, add, vocabIds } = ctx;
  /** @type {import("../../../types/index.js").Theme} */
  const out = {};
  if (raw == null) return out;
  if (!isObj(raw)) { add("error", "theme", "must be an object"); return out; }
  /** @param {Record<string, unknown>} obj @param {string[]} allowed @param {string} where */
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

  /** @type {["colors" | "syntax", Record<string, string>][]} */
  const sections = [["colors", COLOR_TOKENS], ["syntax", SYNTAX_TOKENS]];
  for (const [section, tokens] of sections) {
    const val = raw[section];
    if (val === undefined) continue;
    if (!isObj(val)) { add("error", `theme.${section}`, "must be an object with light and dark"); continue; }
    unknown(val, ["light", "dark"], `theme.${section}`);
    for (const mode of /** @type {import("../../../types/index.js").Mode[]} */ (["light", "dark"])) {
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
          if (REMOVED_EFFECTS.includes(k)) add("warn", `theme.graph.effects.${k}`, `"${k}" is gone (it belonged to the 3D camera, or to the orbs' floor); the setting is ignored`);
          else if (!GRAPH_EFFECTS.includes(k)) add("warn", `theme.graph.effects.${k}`, `unknown effect "${k}" (known: ${GRAPH_EFFECTS.join(", ")})`);
          else if (typeof v !== "boolean") add("error", `theme.graph.effects.${k}`, "must be true or false");
          else ((out.graph ||= {}).effects ||= {})[k] = v;
        }
      }
      if (g.orbs !== undefined) {
        if (!isObj(g.orbs)) add("error", "theme.graph.orbs", "must be an object");
        else {
          unknown(g.orbs, KNOWN.orbs, "theme.graph.orbs");
          for (const [k, spec] of Object.entries(Rules.ORB_OPTIONS)) if (g.orbs[k] !== undefined) {
            const v = Rules.orbValue(k, g.orbs[k]);          // an older value (glossy, glass, flat) is read as what it became
            if (v) ((out.graph ||= {}).orbs ||= {})[k] = v; else add("error", `theme.graph.orbs.${k}`, `must be one of ${spec.values.join(", ")}`);
          }
          if (g.orbs.orbit !== undefined) { if (typeof g.orbs.orbit === "boolean") ((out.graph ||= {}).orbs ||= {}).orbit = g.orbs.orbit; else add("error", "theme.graph.orbs.orbit", "must be true or false"); }
        }
      }
    }
  }

  if (raw.brand !== undefined) {
    if (!isObj(raw.brand)) add("error", "theme.brand", "must be an object");
    else {
      const b = raw.brand, o = (out.brand = /** @type {NonNullable<import("../../../types/index.js").Theme["brand"]>} */ ({}));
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
