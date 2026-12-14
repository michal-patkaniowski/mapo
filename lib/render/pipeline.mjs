// The two use cases of the build side: check a feature (its structure and its theme), and write its page. They return what happened;
// the commands print it.
import fs from "node:fs";
import path from "node:path";
import { readJson } from "../adapters/fs.mjs";
import { featurePaths } from "../adapters/env.mjs";
import { validateFeature } from "../../core/validate.cjs";
import { loadVocabulary, renderHtml, buildModel } from "./build.mjs";
import { resolveTheme } from "./theme/index.mjs";
import { resolveLayout } from "../../core/lane-order.cjs";
import { toPosix } from "../../core/text.cjs";

/**
 * The layout of one map (config.json's `layout`, then the map's own), and what is wrong with it, as lines for the user.
 * @param {import("../../types/index.js").Env} env
 * @param {import("../../types/index.js").Feature} feature
 * @returns {{ layout: import("../../types/index.js").Layout, warnings: string[] }}
 */
function layoutOf(env, feature) {
  /** @type {string[]} */
  const warnings = [];
  const layout = resolveLayout(env.config.layout, feature.layout, (_level, p, message) => void warnings.push(`${p}: ${message}`));
  return { layout, warnings };
}

/**
 * Where the map's data is, as the page's notes tell an assistant: the feature file from where mapo ran, and the flag that finds the data folder.
 * @param {import("../../types/index.js").Env} env
 * @param {string} id
 * @param {string} featureFile
 * @returns {{ id: string, featureFile: string, dirFlag: string }}
 */
function sourceOf(env, id, featureFile) {
  const rel = (/** @type {string} */ p) => toPosix(path.relative(env.cwd, p));
  const dir = rel(env.dir);
  return { id, featureFile: rel(featureFile), dirFlag: dir === ".mapo" ? "" : `--dir ${dir || "."}` };
}

/**
 * Structure, ids, edge ends, vocabulary and the theme. Returns { errors, warnings, notes, presets }.
 * @param {import("../../types/index.js").Env} env
 * @param {string} id
 * @param {{ strict?: boolean }} [options]
 * @returns {{ errors: string[], warnings: string[], notes: string[], presets: string[] }}
 */
export function checkFeature(env, id, { strict = false } = {}) {
  const p = featurePaths(env, id);
  const feature = readJson(p.feature);
  const vocabulary = loadVocabulary(env);
  const { errors, warnings } = validateFeature(feature, vocabulary, { strict });
  /** @type {string[]} */
  const notes = [];
  const theme = resolveTheme({ env, feature, featureDir: p.dir, vocabulary });
  for (const w of layoutOf(env, feature).warnings) (strict ? errors : warnings).push(w);
  for (const i of theme.issues) {
    const text = `theme: ${i.path ? `${i.path}: ` : ""}${i.message}`;
    if (i.level === "error") errors.push(text); else if (i.level === "warn") (strict ? errors : warnings).push(text); else notes.push(text);
  }
  return { errors, warnings, notes, presets: theme.presets };
}

/**
 * Writes the page. Returns { file, bytes, noDerived, themeWarnings }.
 * @param {import("../../types/index.js").Env} env
 * @param {string} id
 * @param {{ out?: string }} [options]
 * @returns {{ file: string, bytes: number, noDerived: boolean, themeWarnings: string[] }}
 */
export function buildPage(env, id, { out } = {}) {
  const p = featurePaths(env, id);
  const feature = readJson(p.feature);
  const derived = fs.existsSync(p.derived) ? readJson(p.derived) : null;
  const vocabulary = loadVocabulary(env);
  const { layout, warnings: layoutWarnings } = layoutOf(env, feature);
  const model = buildModel({ feature, vocabulary, derived, layout });
  model.source = sourceOf(env, id, p.feature);
  const theme = resolveTheme({ env, feature, featureDir: p.dir, vocabulary });
  const themeWarnings = [...layoutWarnings, ...theme.issues.filter((i) => i.level !== "info").map((i) => `theme: ${i.path ? `${i.path}: ` : ""}${i.message}`)];
  const file = out ? path.resolve(out) : path.join(env.dir, "dist", `${id}.html`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, renderHtml(model, { theme }), "utf8");
  return { file, bytes: fs.statSync(file).size, noDerived: !derived, themeWarnings };
}
