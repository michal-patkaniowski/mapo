/**
 * The picture of a map (OpenSpec change export-image): what the options are and their defaults, the request the command puts in the page's address,
 * the style properties the page writes on a copy of the chart, the footer, the scale that fits a canvas, and how the command reads what the
 * page printed. Pure: no files, no page. The page (viewer/views/export.js) and Node (validate, the image service) share it.
 *
 * Works in the browser (window.MapoImage) and in node (require).
 */
"use strict";

/** @typedef {{ format: "png" | "svg", scale: number, theme: "light" | "dark", transparent: boolean, footer: boolean, legend: boolean, select: string | null, flow: string | null, edges: string[] | null }} ImageOptions */

const FORMATS = ["png", "svg"];
const THEMES = ["light", "dark"];
const SCALES = [1, 2, 3];
/** What a picture is made with when nothing is said. The picture is light so that it prints. */
/** @type {ImageOptions} */
const DEFAULTS = { format: "png", scale: 2, theme: "light", transparent: false, footer: true, legend: true, select: null, flow: null, edges: null };

/** Where the project is: the last thing the footer says. */
const REPO_URL = "https://github.com/michal-patkaniowski/mapo";
const KNOWN = Object.keys(DEFAULTS);

/** The most a canvas is asked to hold: its longest side, and its area (below what Chrome allows, so the picture is also made in the browsers that allow less). */
const MAX_SIDE = 16384;
const MAX_AREA = 64_000_000;

/** The height the footer line takes under the chart, in the drawing's own units. */
const FOOTER_H = 30;

/**
 * Options from the command line or from `exports` in feature.json, checked; what is not understood is reported and left out, never guessed.
 * Values may be strings (a flag is one): "2", "true".
 * @param {Record<string, unknown>} raw
 * @param {string} where  the start of every message ("exports[0]", "--scale")
 * @returns {{ options: Partial<ImageOptions>, errors: string[], warnings: string[] }}
 */
function normalizeOptions(raw, where = "image") {
  /** @type {Partial<ImageOptions> & Record<string, unknown>} */
  const options = {};
  /** @type {string[]} */
  const errors = [];
  /** @type {string[]} */
  const warnings = [];
  const bool = (/** @type {unknown} */ v) => (v === true || v === "true" ? true : v === false || v === "false" ? false : null);
  for (const [k, v] of Object.entries(raw || {})) {
    if (v === undefined || v === null) continue;
    if (k === "format") {
      if (FORMATS.includes(/** @type {string} */ (v))) options.format = /** @type {"png" | "svg"} */ (v); else errors.push(`${where}: format must be one of ${FORMATS.join(", ")}`);
    } else if (k === "scale") {
      const n = Number(v);
      if (SCALES.includes(n)) options.scale = n; else errors.push(`${where}: scale must be one of ${SCALES.join(", ")}`);
    } else if (k === "theme") {
      if (THEMES.includes(/** @type {string} */ (v))) options.theme = /** @type {"light" | "dark"} */ (v); else errors.push(`${where}: theme must be one of ${THEMES.join(", ")}`);
    } else if (k === "edges") {
      const list = (Array.isArray(v) ? v : String(v).split(",")).map((x) => String(x).trim()).filter(Boolean);
      if (list.length) options.edges = list; else errors.push(`${where}: edges must name at least one kind of edge`);
    } else if (k === "transparent" || k === "footer" || k === "legend") {
      const b = bool(v);
      if (b === null) errors.push(`${where}: ${k} must be true or false`); else options[k] = b;
    } else if (k === "select" || k === "flow") {
      if (typeof v === "string" && v) options[k] = v; else errors.push(`${where}: ${k} must be the id of ${k === "flow" ? "a flow" : "a component"}`);
    } else if (!["file"].includes(k)) warnings.push(`${where}: unknown option "${k}"`);
  }
  return { options, errors, warnings };
}

/**
 * The options with the defaults under them, and the format from the file's extension when none was said.
 * @param {Partial<ImageOptions>} options
 * @param {string} [file]
 * @returns {ImageOptions}
 */
function withDefaults(options, file) {
  const fromFile = file && /\.(png|svg)$/i.test(file) ? /** @type {"png" | "svg"} */ (file.slice(-3).toLowerCase()) : null;
  return { ...DEFAULTS, ...(fromFile ? { format: fromFile } : {}), ...options };
}

const HASH_KEY = "mapo-export=";

/**
 * What goes after the # of the page's address to ask the page for a picture.
 * @param {Partial<ImageOptions>} options
 * @returns {string}
 */
function encodeRequest(options) {
  return HASH_KEY + encodeURIComponent(JSON.stringify(withDefaults(options)));
}

/**
 * The options in an address' hash, or null when the page was opened to be read. A damaged request is an error the page reports, not a plain page.
 * @param {string} hash  location.hash, with or without the #
 * @returns {ImageOptions | null | { error: string }}
 */
function parseRequest(hash) {
  const h = String(hash || "").replace(/^#/, "");
  if (!h.startsWith(HASH_KEY)) return null;
  try {
    const { options, errors } = normalizeOptions(JSON.parse(decodeURIComponent(h.slice(HASH_KEY.length))), "request");
    return errors.length ? { error: errors.join("; ") } : withDefaults(options);
  } catch (e) {
    return { error: `the export request cannot be read: ${/** @type {Error} */ (e).message}` };
  }
}

/**
 * The scale a picture is made at: the one asked for, or the largest that fits a canvas.
 * @param {number} width  the drawing's width, footer not included
 * @param {number} height  the drawing's height with the footer
 * @param {number} scale
 * @returns {{ scale: number, lowered: boolean, message: string | null, tooBig: boolean }}
 */
function fitScale(width, height, scale) {
  let s = scale;
  while (s > 1 && (width * s > MAX_SIDE || height * s > MAX_SIDE || width * s * height * s > MAX_AREA)) s -= 1;
  const tooBig = width > MAX_SIDE || height > MAX_SIDE || width * height > MAX_AREA;
  const lowered = s < scale;
  return {
    scale: s, lowered, tooBig,
    message: tooBig ? `the map is ${Math.round(width)} by ${Math.round(height)}, more than a canvas holds: make an SVG instead` : lowered ? `scale ${scale} lowered to ${s}: the map is ${Math.round(width)} wide` : null,
  };
}

/**
 * The line under the chart: what the picture is of, the commit the code was read at, and where Mapo is.
 * @param {{ title?: string, head?: string | null }} what
 * @returns {string}
 */
function footerText({ title, head }) {
  return [title || "map", head ? `code @ ${String(head).slice(0, 8)}` : null, "Mapo", REPO_URL].filter(Boolean).join(" · ");
}

/**
 * Where the pieces of the legend go: sections (a title and items of known widths) one under another, the items of a section left to right and
 * wrapped under each other at the right edge. Pure: the page measures the text and draws.
 * @param {{ title: string, items: { w: number }[] }[]} sections
 * @param {{ width: number, pad?: number, titleW?: number, gap?: number, rowH?: number, top?: number }} box
 * @returns {{ titles: { section: number, x: number, y: number }[], items: { section: number, item: number, x: number, y: number }[], height: number }}
 */
function layoutLegend(sections, { width, pad = 16, titleW = 64, gap = 20, rowH = 22, top = 14 }) {
  /** @type {{ section: number, x: number, y: number }[]} */
  const titles = [];
  /** @type {{ section: number, item: number, x: number, y: number }[]} */
  const items = [];
  let row = 0;
  sections.forEach((sec, si) => {
    if (!sec.items.length) return;
    titles.push({ section: si, x: pad, y: top + row * rowH });
    let x = pad + titleW;
    sec.items.forEach((it, ii) => {
      if (x > pad + titleW && x + it.w > width - pad) { row += 1; x = pad + titleW; }
      items.push({ section: si, item: ii, x, y: top + row * rowH });
      x += it.w + gap;
    });
    row += 1;
  });
  return { titles, items, height: items.length ? top + row * rowH + 4 : 0 };
}

/** The name of the file the page offers, from the map's id. @param {string} id @param {string} format */
function fileName(id, format) {
  const base = String(id || "map").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "") || "map";
  return `${base}.${format === "svg" ? "svg" : "png"}`;
}

/**
 * The properties of a drawn element the page writes on its copy, so that the copy needs no stylesheet. `all` is for every element,
 * `text` is added for the text elements only.
 */
const STYLE_PROPS = {
  all: ["fill", "fill-opacity", "stroke", "stroke-width", "stroke-opacity", "stroke-dasharray", "stroke-linecap", "stroke-linejoin", "opacity", "visibility", "display", "filter"],
  text: ["text-transform", "font-family", "font-size", "font-weight", "font-style", "letter-spacing", "text-anchor", "dominant-baseline", "text-decoration"],
  /** The measures of a `rect` that a graph look sets in CSS (a card's radius, the status stripe's place and size). They are written back as attributes, which every SVG reader understands. */
  geometry: ["x", "y", "width", "height", "rx", "ry"],
};
/** Attributes that make the copy depend on the page or run code: left out of it. */
const DROP_ATTRIBUTES = ["class", "tabindex", "role", "focusable", "aria-live"];

/** The result a page writes for the command to read, and how to find it again in what the browser printed. */
const ANSWER_ID = "mapo-export";

/**
 * What the browser printed (the page's HTML after it ran), read for the answer the page wrote.
 * @param {string} html
 * @returns {{ state: "done" | "error" | "wait", body: string, note: string } | null}  null when there is no answer element at all; `note` is what the page said about how it made the picture (a lowered scale)
 */
function readAnswer(html) {
  const m = new RegExp(`<pre id="${ANSWER_ID}"([^>]*)>([\\s\\S]*?)</pre>`).exec(String(html));
  if (!m) return null;
  const state = /data-state="(done|error|wait)"/.exec(m[1]);
  const note = /data-note="([^"]*)"/.exec(m[1]);
  return { state: /** @type {"done" | "error" | "wait"} */ (state ? state[1] : "wait"), body: unescapeHtml(m[2]), note: note ? unescapeHtml(note[1]) : "" };
}

/** @param {string} s */
function unescapeHtml(s) {
  return s.replace(/&(lt|gt|quot|#39|amp);/g, (_, e) => ({ lt: "<", gt: ">", quot: '"', "#39": "'", amp: "&" })[/** @type {"lt"} */ (e)]);
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * An answer's body turned into the file's bytes, or the reason it is not one: a PNG as a data URL, an SVG as its text.
 * @param {string} body
 * @param {"png" | "svg"} format
 * @returns {{ bytes: Uint8Array } | { error: string }}
 */
function decodeAnswer(body, format) {
  if (format === "svg") {
    const text = String(body).trim();
    if (!/^<svg[\s>]/.test(text) || !/<\/svg>\s*$/.test(text)) return { error: "the page's answer is not an SVG" };
    return { bytes: new TextEncoder().encode(text + "\n") };
  }
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=\s]+)$/.exec(String(body).trim());
  if (!m) return { error: "the page's answer is not a PNG" };
  const raw = Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0));
  if (raw.length < 33 || !PNG_SIGNATURE.every((b, i) => raw[i] === b)) return { error: "the page's answer is not a PNG (the signature is wrong)" };
  return { bytes: raw };
}

/**
 * The size a PNG says it has (its first chunk), for a check without a decoder.
 * @param {Uint8Array} bytes
 * @returns {{ width: number, height: number } | null}
 */
function pngSize(bytes) {
  if (bytes.length < 24 || !PNG_SIGNATURE.every((b, i) => bytes[i] === b)) return null;
  const at = (/** @type {number} */ i) => ((bytes[i] << 24) | (bytes[i + 1] << 16) | (bytes[i + 2] << 8) | bytes[i + 3]) >>> 0;
  return { width: at(16), height: at(20) };
}

module.exports = {
  REPO_URL, layoutLegend, FORMATS, THEMES, SCALES, DEFAULTS, KNOWN, MAX_SIDE, MAX_AREA, FOOTER_H, STYLE_PROPS, DROP_ATTRIBUTES, ANSWER_ID, HASH_KEY,
  normalizeOptions, withDefaults, encodeRequest, parseRequest, fitScale, footerText, fileName, readAnswer, decodeAnswer, pngSize,
};
