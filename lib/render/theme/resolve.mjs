import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readJson } from "../../adapters/fs.mjs";
import tokens from "../../../core/theme-tokens.cjs";
import checks from "../../../core/theme-checks.cjs";
import { normalizeTheme } from "./normalize.mjs";

const { LIMITS } = tokens;
const { scanCss, deepMerge, checkGraph, checkContrast } = checks;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

/**
 * Where a preset comes from: the data folder's themes/<name>.json (which wins) or the one shipped with Mapo.
 * @param {string} name
 * @param {string} dataDir
 * @returns {{ file: string, source: string } | null}
 */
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
 * @param {{ env: Pick<import("../../../types/index.js").Env, "dir" | "config">, feature: import("../../../types/index.js").Feature, featureDir: string, vocabulary?: import("../../../types/index.js").Vocabulary }} input
 * @returns {import("../../../types/index.js").ResolvedTheme}
 */
export function resolveTheme({ env, feature, featureDir, vocabulary }) {
  /** @type {import("../../../types/index.js").Issue[]} */
  const issues = [];
  /** @type {string[]} */
  const presets = [];
  const vocabIds = vocabulary ? new Set(vocabulary.dimensions.map((/** @type {{ id: string }} */ d) => d.id)) : null;
  /** @type {import("../../../types/index.js").ThemeLayer[]} */
  const layers = [];

  /** @param {string} name @param {unknown} raw @param {string} baseDir */
  const buildLayer = (name, raw, baseDir) => {
    /** @type {import("../../../types/index.js").AddIssue} */
    const add = (level, p, message) => void issues.push({ level, path: name === "feature" ? `feature ${p}` : p, message });
    const own = normalizeTheme(raw, { baseDir, add, vocabIds });
    /** @type {import("../../../types/index.js").Theme} */
    let theme = own;
    if (own.preset) {
      const found = findPreset(own.preset, env.dir);
      if (!found) add("error", "theme.preset", `no preset named "${own.preset}" (shipped: ${shippedPresets().join(", ")})`);
      else {
        presets.push(`${own.preset}: ${found.source}`);
        /** @type {import("../../../types/index.js").AddIssue} */
        const pAdd = (level, p, message) => void issues.push({ level, path: `preset ${own.preset} ${p}`, message });
        let presetRaw;
        try { presetRaw = readJson(found.file); } catch (e) { pAdd("error", "", `cannot be read: ${/** @type {Error} */ (e).message}`); }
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
