import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readJson, scriptSafeJson } from "./util.mjs";
import { buildModel, mergeVocabulary } from "./model.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function loadVocabulary(env) {
  const base = readJson(path.join(ROOT, "schema", "vocabulary.default.json"));
  const extraFile = path.join(env.dir, "vocabulary.json");
  return fs.existsSync(extraFile) ? mergeVocabulary(base, readJson(extraFile)) : base;
}

/** Inline viewer css/js and the model into one self-contained HTML string. */
export function renderHtml(model, { title } = {}) {
  const dir = path.join(ROOT, "viewer");
  const html = fs.readFileSync(path.join(dir, "viewer.html"), "utf8");
  const css = fs.readFileSync(path.join(dir, "viewer.css"), "utf8");
  const js = fs.readFileSync(path.join(dir, "viewer.js"), "utf8");
  const hl = fs.readFileSync(path.join(dir, "highlight.cjs"), "utf8");
  const md = fs.readFileSync(path.join(dir, "markdown.cjs"), "utf8");
  const layout = fs.readFileSync(path.join(dir, "layout.cjs"), "utf8");
  // function replacers: the inlined text may contain "$&" sequences that String.replace would interpret
  return html
    .replace("/*__CSS__*/", () => css)
    .replace("/*__HL__*/", () => hl)
    .replace("/*__MD__*/", () => md)
    .replace("/*__LAYOUT__*/", () => layout)
    .replace("/*__JS__*/", () => js)
    .replace("/*__MODEL__*/null", () => scriptSafeJson(model))
    .replace("<!--__TITLE__-->", () => escapeHtml(title ?? model.feature.title ?? "mapo"));
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}

export { buildModel };
