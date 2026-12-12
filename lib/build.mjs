import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readJson } from "./adapters/fs.mjs";
import { scriptSafeJson } from "../core/text.cjs";
import { buildModel, mergeVocabulary } from "../core/model.cjs";
import { renderTheme } from "./theme.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function loadVocabulary(env) {
  const base = readJson(path.join(ROOT, "schema", "vocabulary.default.json"));
  const extraFile = path.join(env.dir, "vocabulary.json");
  return fs.existsSync(extraFile) ? mergeVocabulary(base, readJson(extraFile)) : base;
}

/**
 * Inline viewer css/js and the model into one self-contained HTML string.
 * `theme` is the result of resolveTheme(); without one the page gets the built-in look. The model is never touched by it.
 */
export function renderHtml(model, { title, theme } = {}) {
  const t = renderTheme(theme, model.vocabulary);
  const dir = path.join(ROOT, "viewer");
  const html = fs.readFileSync(path.join(dir, "viewer.html"), "utf8");
  const css = [fs.readFileSync(path.join(dir, "viewer.css"), "utf8"), fs.readFileSync(path.join(dir, "styles.css"), "utf8")].join(String.fromCharCode(10));
  const js = fs.readFileSync(path.join(dir, "viewer.js"), "utf8");
  const hl = fs.readFileSync(path.join(dir, "highlight.cjs"), "utf8");
  const md = fs.readFileSync(path.join(dir, "markdown.cjs"), "utf8");
  const layout = fs.readFileSync(path.join(dir, "layout.cjs"), "utf8");
  const nav = fs.readFileSync(path.join(dir, "nav.cjs"), "utf8");
  const keys = fs.readFileSync(path.join(dir, "keys.cjs"), "utf8");
  const badges = fs.readFileSync(path.join(dir, "badges.cjs"), "utf8");
  const scene = fs.readFileSync(path.join(dir, "scene.cjs"), "utf8");
  const styleRules = fs.readFileSync(path.join(ROOT, "core", "style-rules.cjs"), "utf8");
  const styles = fs.readFileSync(path.join(dir, "styles.js"), "utf8");
  const spectacular = fs.readFileSync(path.join(dir, "spectacular.js"), "utf8");
  const immersive = fs.readFileSync(path.join(dir, "immersive.js"), "utf8");
  // One pass over the template: text that was inserted (a theme's css, a brand name, the model) is never scanned for placeholders again,
  // so a "/*__JS__*/" inside a theme.css comment stays a comment. A function replacer also avoids "$&" being interpreted.
  const values = {
    "data-theme-slot": t.attrs, "<!--__THEME__-->": t.head, "<!--__LOGO__-->": t.logo, "<!--__BRANDNAME__-->": t.brandName, "<!--__POWERED__-->": t.powered,
    "<!--__TITLE__-->": escapeHtml(title ?? t.title(model.feature.title ?? "mapo")),
    "/*__CSS__*/": css, "/*__HL__*/": hl, "/*__MD__*/": md, "/*__LAYOUT__*/": layout, "/*__NAV__*/": nav, "/*__KEYS__*/": keys, "/*__BADGES__*/": badges, "/*__SCENE__*/": scene, "/*__STYLE_RULES__*/": styleRules, "/*__JS__*/": js, "/*__STYLES__*/": styles, "/*__SPECTACULAR__*/": spectacular, "/*__IMMERSIVE__*/": immersive, "/*__MODEL__*/null": scriptSafeJson(model),
  };
  return html.replace(/data-theme-slot|<!--__[A-Z_]+__-->|\/\*__[A-Z_]+__\*\/(?:null)?/g, (m) => (m in values ? values[m] : m));
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}

export { buildModel };
