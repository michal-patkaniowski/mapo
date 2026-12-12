import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readJson } from "../adapters/fs.mjs";
import { scriptSafeJson } from "../../core/text.cjs";
import { buildModel, mergeVocabulary } from "../../core/model.cjs";
import { renderTheme } from "./theme/index.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

export function loadVocabulary(env) {
  const base = readJson(path.join(ROOT, "schema", "vocabulary.default.json"));
  const extraFile = path.join(env.dir, "vocabulary.json");
  return fs.existsSync(extraFile) ? mergeVocabulary(base, readJson(extraFile)) : base;
}

/**
 * Inline viewer css/js and the model into one self-contained HTML string.
 * `theme` is the result of resolveTheme(); without one the page gets the built-in look. The model is never touched by it.
 * @param {import("../../types/index.js").Model} model
 * @param {{ title?: string, theme?: any, manifest?: { styles: string[], scripts: string[] } }} [options] `theme` is what resolveTheme returned
 * @returns {string}
 */
export function renderHtml(model, { title, theme, manifest: given } = {}) {
  const t = renderTheme(theme, model.vocabulary);
  const dir = path.join(ROOT, "viewer");
  const html = fs.readFileSync(path.join(dir, "viewer.html"), "utf8");
  const manifest = given ?? JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8")); // `manifest` is only passed by a test
  const fromRoot = (f) => {
    try { return fs.readFileSync(path.join(ROOT, f), "utf8"); } catch (e) { throw new Error(`viewer/manifest.json lists ${f}, which cannot be read`); }
  };
  const css = manifest.styles.map(fromRoot).join(String.fromCharCode(10));
  const scripts = manifest.scripts.map((f) => `<script>\n${fromRoot(f)}\n</script>`).join("\n");
  // One pass over the template: text that was inserted (a theme's css, a brand name, the model) is never scanned for placeholders again,
  // so a "/*__JS__*/" inside a theme.css comment stays a comment. A function replacer also avoids "$&" being interpreted.
  const values = {
    "data-theme-slot": t.attrs, "<!--__THEME__-->": t.head, "<!--__LOGO__-->": t.logo, "<!--__BRANDNAME__-->": t.brandName, "<!--__POWERED__-->": t.powered,
    "<!--__TITLE__-->": escapeHtml(title ?? t.title(model.feature.title ?? "mapo")),
    "/*__CSS__*/": css, "<!--__SCRIPTS__-->": scripts, "/*__MODEL__*/null": scriptSafeJson(model),
  };
  return html.replace(/data-theme-slot|<!--__[A-Z_]+__-->|\/\*__[A-Z_]+__\*\/(?:null)?/g, (m) => (m in values ? values[m] : m));
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}

export { buildModel };
