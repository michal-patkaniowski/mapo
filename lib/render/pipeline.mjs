// The two use cases of the build side: check a feature (its structure and its theme), and write its page. They return what happened;
// the commands print it.
import fs from "node:fs";
import path from "node:path";
import { readJson } from "../adapters/fs.mjs";
import { featurePaths } from "../adapters/env.mjs";
import { validateFeature } from "../../core/validate.cjs";
import { loadVocabulary, renderHtml, buildModel } from "./build.mjs";
import { resolveTheme, checkGraphSize } from "./theme/index.mjs";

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
  checkGraphSize(theme.merged, (feature.components || []).length, theme.issues);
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
  const model = buildModel({ feature, vocabulary, derived });
  const theme = resolveTheme({ env, feature, featureDir: p.dir, vocabulary });
  checkGraphSize(theme.merged, (feature.components || []).length, theme.issues);
  const themeWarnings = theme.issues.filter((i) => i.level !== "info").map((i) => `theme: ${i.path ? `${i.path}: ` : ""}${i.message}`);
  const file = out ? path.resolve(out) : path.join(env.dir, "dist", `${id}.html`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, renderHtml(model, { theme }), "utf8");
  return { file, bytes: fs.statSync(file).size, noDerived: !derived, themeWarnings };
}
