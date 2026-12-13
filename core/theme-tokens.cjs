/**
 * The theme's vocabulary: the public token names, the built-in palettes, the limits, and the style rules the theme may name.
 * Pure data, shared by the checks (core/theme-checks.cjs) and the render side. A test keeps DEFAULTS equal to the :root blocks in viewer/viewer.css.
 */
const Rules = require("./style-rules.cjs"); // which styles exist, which are drawable, which effects and options: one file, shared with the viewer

/** JSON name -> CSS custom property. These names are the stable interface; the CSS names are internal. */
const COLOR_TOKENS = {
  bg: "--bg", panel: "--panel", panel2: "--panel2", line: "--line", text: "--text", muted: "--muted",
  accent: "--accent", accentSoft: "--accent-soft",
  new: "--new", modified: "--modified", deleted: "--deleted", missing: "--missing", untouched: "--untouched", unbuilt: "--unbuilt",
  question: "--q", risk: "--risk", ok: "--ok", warn: "--warn",
};
const SYNTAX_TOKENS = {
  keyword: "--tk-k", string: "--tk-s", comment: "--tk-c", number: "--tk-n", function: "--tk-f", type: "--tk-t", variable: "--tk-v", attribute: "--tk-a",
};
/** Every name a theme may use: the styles, and the two older names (flat, spectacular) that now mean modern (see style-rules.cjs). */
const GRAPH_STYLES = Rules.STYLE_NAMES;
/** Styles this version can draw. Others are accepted in a theme (so a newer theme file does not break) but fall back to modern. */
const AVAILABLE_STYLES = Rules.IMPLEMENTED;
/** The looks of the modern style: the same chart with other values of its custom properties (soft is the default). */
const GRAPH_LOOKS = Rules.LOOKS;
const GRAPH_EFFECTS = Rules.EFFECTS;
/** Effects that are gone (the 3D camera's, and the orbs' floor): still accepted in a theme, and ignored with a warning. */
const REMOVED_EFFECTS = ["parallax", "fade", "fly", "floor"];
const MODES = ["auto", "light", "dark"];
const MOTIONS = Rules.MOTIONS;

/** The built-in palettes. A test keeps these equal to the :root blocks in viewer/viewer.css. */
/** @type {Record<"light" | "dark", Record<string, string>>} */
const DEFAULTS = {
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
/** @type {Record<"light" | "dark", Record<string, string>>} */
const SYNTAX_DEFAULTS = {
  light: { keyword: "#cf222e", string: "#0a3069", comment: "#5b6572", number: "#0550ae", function: "#8250df", type: "#953800", variable: "#0550ae", attribute: "#116329" },
  dark: { keyword: "#ff7b72", string: "#a5d6ff", comment: "#8b949e", number: "#79c0ff", function: "#d2a8ff", type: "#ffa657", variable: "#79c0ff", attribute: "#7ee787" },
};

const LIMITS = { imageBytes: 128 * 1024, cssBytes: 256 * 1024, glyph: 4, name: 80, helpLabel: 60, url: 500 };

module.exports = { COLOR_TOKENS, SYNTAX_TOKENS, GRAPH_STYLES, AVAILABLE_STYLES, LEGACY_STYLES: Rules.LEGACY_STYLES, GRAPH_LOOKS, GRAPH_EFFECTS, REMOVED_EFFECTS, MODES, MOTIONS, DEFAULTS, SYNTAX_DEFAULTS, LIMITS };
