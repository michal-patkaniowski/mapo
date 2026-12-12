import path from "node:path";
import { fileURLToPath } from "node:url";
import { readJson } from "../../adapters/fs.mjs";
import tokens from "../../../core/theme-tokens.cjs";
import checks from "../../../core/theme-checks.cjs";

const { COLOR_TOKENS, SYNTAX_TOKENS, AVAILABLE_STYLES, STYLE_HAS_DEPTH, DEFAULTS } = tokens;
const { SAFE_ID, HEX, isColor } = checks;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const PKG = readJson(path.join(ROOT, "package.json"));
export const REPO_URL = (PKG.homepage || "https://github.com/michal-patkaniowski/mapo").replace(/#.*$/, "");
export const VERSION = PKG.version;

// The theme turned into what the page template needs: the <head> block with the css, the attributes on <html>, the logo, the brand name.
/** @type {Record<string, string>} */
const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
/** @param {unknown} s @returns {string} */
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ENTITIES[c]);

/**
 * @param {import("../../../types/index.js").Theme} theme
 * @param {import("../../../types/index.js").Mode} mode
 * @returns {string[]}
 */
function declarations(theme, mode) {
  const out = [];
  const colors = (theme.colors && theme.colors[mode]) || {};
  for (const [name, prop] of Object.entries(COLOR_TOKENS)) if (colors[name] !== undefined) out.push(`${prop}:${colors[name]}`);
  for (const [id, c] of Object.entries(colors.dimensions || {})) out.push(`--dim-${id}:${c}`);
  const syntax = (theme.syntax && theme.syntax[mode]) || {};
  for (const [name, prop] of Object.entries(SYNTAX_TOKENS)) if (syntax[name] !== undefined) out.push(`${prop}:${syntax[name]}`);
  return out;
}

/**
 * CSS for one layer's tokens, in the same selector structure as the built-in palettes so it wins at equal specificity.
 * @param {import("../../../types/index.js").Theme} theme
 * @returns {string}
 */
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

/**
 * The vocabulary's edge colours as --dim-<id> defaults (validated like any other colour).
 * @param {import("../../../types/index.js").Vocabulary | undefined} vocabulary
 * @returns {string}
 */
function dimensionDefaults(vocabulary) {
  const out = [];
  for (const d of (vocabulary && vocabulary.dimensions) || []) if (SAFE_ID.test(d.id || "") && isColor(d.color)) out.push(`--dim-${d.id}:${d.color}`);
  return out.length ? `:root{${out.join(";")}}` : "";
}

/** @param {unknown} accent */
const builtinFavicon = (accent) => {
  const c = typeof accent === "string" && isColor(accent) && HEX.test(accent) ? accent : DEFAULTS.light.accent;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M16 3 29 16 16 29 3 16Z" fill="none" stroke="${c}" stroke-width="3"/><path d="M16 10 22 16 16 22 10 16Z" fill="${c}"/></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
};

/**
 * Everything the page template needs from a resolved theme.
 * @param {import("../../../types/index.js").ResolvedTheme | null | undefined} resolved
 * @param {import("../../../types/index.js").Vocabulary | undefined} [vocabulary]
 * @returns {import("../../../types/index.js").RenderedTheme}
 */
export function renderTheme(resolved, vocabulary) {
  const merged = (resolved && resolved.merged) || {};
  const layers = (resolved && resolved.layers) || [];
  const brand = merged.brand || {};

  const css = [dimensionDefaults(vocabulary), ...layers.flatMap((l) => [layerCss(l.theme), l.css])].filter(Boolean).join("\n");
  const favicon = brand.favicon || (brand.logo && brand.logo.image) || builtinFavicon(merged.colors && merged.colors.light && merged.colors.light.accent);
  const head = `<link rel="icon" href="${favicon}">\n<style id="mapo-theme">\n${css}\n</style>`;

  const g = merged.graph || {};
  const style = g.style && AVAILABLE_STYLES.includes(g.style) ? g.style : "flat";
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
