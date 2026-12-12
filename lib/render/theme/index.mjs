/**
 * Themes and branding.
 *
 * A theme is a small JSON object (colour tokens for the light and dark palettes, fonts, a brand, graph options) that the
 * owner writes in config.json (for a whole data folder) or in feature.json (for one map). Everything here works on
 * the DISPLAY side only: nothing in this folder touches the data model, and the viewer's data is the same whatever the theme.
 *
 * Safety by construction: every value is validated against a strict pattern and then written into the page by this code,
 * never pasted. The one raw input, theme.css, is scanned. Brand images are embedded, so a page never fetches anything.
 *
 * The parts: core/theme-tokens.cjs (the vocabulary and defaults), core/theme-checks.cjs (what is acceptable, pure),
 * images.mjs, normalize.mjs (one raw theme to a valid one), resolve.mjs (presets, layers, theme.css), render.mjs (into the page).
 * This file is the one place the rest of the code imports from.
 */
import tokens from "../../../core/theme-tokens.cjs";
import checks from "../../../core/theme-checks.cjs";

export const { COLOR_TOKENS, SYNTAX_TOKENS, GRAPH_STYLES, AVAILABLE_STYLES, GRAPH_EFFECTS, MODES, MOTIONS, DEFAULTS, SYNTAX_DEFAULTS, LIMITS } = tokens;
export const { isColor, isFontStack, scanCss, parseColor, contrastRatio, checkGraphSize } = checks;
export { normalizeTheme } from "./normalize.mjs";
export { findPreset, resolveTheme } from "./resolve.mjs";
export { renderTheme, REPO_URL, VERSION } from "./render.mjs";
