/**
 * A small markdown parser for the viewer: text in, a plain tree out. The viewer turns the tree into DOM
 * nodes with textContent only, so nothing found in a spec can inject markup or run. Raw HTML in the source
 * is kept as text, HTML comments are dropped, and links are checked with safeHref().
 *
 * Block nodes:  { t: "h", level, c } { t: "p", c } { t: "code", lang, text } { t: "hr" } { t: "quote", c: blocks }
 *               { t: "ul" | "ol", items: [{ checked: null|bool, c: blocks }] } { t: "table", head: [inline], rows: [[inline]] }
 * Inline nodes: { t: "text", v } { t: "code", v } { t: "b" | "i" | "del", c } { t: "a", href, c }
 *
 * Supported: ATX headings, paragraphs, bullet/ordered/nested lists, task items, block quotes, fenced code,
 * tables, rules, bold, italic, strike, inline code, links, autolinks. Not supported: setext headings, reference
 * links, images, footnotes, hard line breaks. Unsupported syntax simply shows as text.
 *
 * Works in the browser (window.MapoMarkdown) and in node (require), so it can be unit tested.
 */
"use strict";

/** @typedef {{ t: "text", v: string } | { t: "code", v: string } | { t: "a", href: string, c: Inline[] } | { t: "b" | "i" | "del", c: Inline[] }} Inline */
/** @typedef {{ checked: boolean | null, c: Block[] }} Item */
/** @typedef {{ t: "h", level: number, c: Inline[] } | { t: "p", c: Inline[] } | { t: "code", lang: string, text: string } | { t: "hr" } | { t: "quote", c: Block[] } | { t: "ul" | "ol", items: Item[] } | { t: "table", head: Inline[][], rows: Inline[][][] }} BlockNode */
/** @typedef {BlockNode & { line?: number, end?: number }} Block a block; with "top", the source lines it came from (zero-based, end exclusive) */

const LIST_RE = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const FENCE_RE = /^\s{0,3}(`{3,}|~{3,})\s*([\w+#.-]*)\s*$/;
const HEADING_RE = /^\s{0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/;
const HR_RE = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
const TABLE_SEP_RE = /^\s*\|?\s*:?-{1,}:?\s*(?:\|\s*:?-{1,}:?\s*)*\|?\s*$/;
/**
 * @param {string} l
 * @returns {number}
 */
const indentOf = (l) => (l.match(/^\s*/) || [""])[0].replace(/\t/g, "    ").length;
/**
 * @param {string} l
 * @returns {boolean}
 */
const isBlank = (l) => /^\s*$/.test(l);

/**
 * Only http(s) and mailto links are clickable; anything else (javascript:, data:, relative) is not.
 * @param {unknown} href
 * @returns {string | null}
 */
function safeHref(href) {
  return /^(https?:\/\/|mailto:)/i.test(String(href).trim()) ? String(href).trim() : null;
}

// ───────────────────────── inline ─────────────────────────
/**
 * @param {string} line
 * @returns {string[]}
 */
function splitRow(line) {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  /** @type {string[]} */
  const cells = [];
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\\" && s[i + 1] === "|") { cur += "|"; i++; }
    else if (s[i] === "|") { cells.push(cur.trim()); cur = ""; }
    else cur += s[i];
  }
  cells.push(cur.trim());
  return cells;
}

/**
 * @param {string} text
 * @returns {Inline[]}
 */
function inline(text) {
  /** @type {Inline[]} */
  const out = [];
  let buf = "";
  const flush = () => { if (buf) { out.push({ t: "text", v: buf }); buf = ""; } };
  let i = 0;
  while (i < text.length) {
    const rest = text.slice(i);
    const ch = text[i];
    let m;

    if (ch === "\\" && /[\\`*_{}[\]()#+\-.!|~<>]/.test(text[i + 1] || "")) { buf += text[i + 1]; i += 2; continue; }

    if (ch === "`") {
      const run = /** @type {RegExpExecArray} */ (/^`+/.exec(rest))[0]; // `rest` starts with a backtick
      const end = text.indexOf(run, i + run.length);
      if (end > 0) {
        flush();
        let v = text.slice(i + run.length, end);
        if (/^ .* $/.test(v) && v.trim()) v = v.slice(1, -1);
        out.push({ t: "code", v });
        i = end + run.length;
        continue;
      }
    }
    if (ch === "[" && (m = /^\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+"[^"]*")?\s*\)/.exec(rest))) {
      flush();
      out.push({ t: "a", href: m[2], c: inline(m[1]) });
      i += m[0].length;
      continue;
    }
    if (ch === "<" && (m = /^<((?:https?:\/\/|mailto:)[^\s>]+)>/i.exec(rest))) {
      flush();
      out.push({ t: "a", href: m[1], c: [{ t: "text", v: m[1] }] });
      i += m[0].length;
      continue;
    }
    if ((ch === "h" || ch === "H") && (m = /^https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"]/i.exec(rest)) && !/[\w/]$/.test(buf.slice(-1))) {
      flush();
      out.push({ t: "a", href: m[0], c: [{ t: "text", v: m[0] }] });
      i += m[0].length;
      continue;
    }
    if ((ch === "*" || ch === "_") && text[i + 1] === ch && (m = new RegExp("^(\\" + ch + "{2})(?=\\S)([\\s\\S]*?\\S)\\1").exec(rest))) {
      flush();
      out.push({ t: "b", c: inline(m[2]) });
      i += m[0].length;
      continue;
    }
    if ((ch === "*" || ch === "_") && (m = new RegExp("^(\\" + ch + ")(?=\\S)([\\s\\S]*?\\S)\\1").exec(rest))) {
      const before = text[i - 1] || " ", after = text[i + m[0].length] || " ";
      const wordy = ch === "_" && (/\w/.test(before) || /\w/.test(after)); // snake_case is not emphasis
      if (!wordy) {
        flush();
        out.push({ t: "i", c: inline(m[2]) });
        i += m[0].length;
        continue;
      }
    }
    if (ch === "~" && (m = /^~~(?=\S)([\s\S]*?\S)~~/.exec(rest))) {
      flush();
      out.push({ t: "del", c: inline(m[1]) });
      i += m[0].length;
      continue;
    }
    buf += ch;
    i++;
  }
  flush();
  return out;
}

// ───────────────────────── blocks ─────────────────────────
/**
 * @param {string} l
 * @returns {boolean}
 */
const startsBlock = (l) => FENCE_RE.test(l) || HEADING_RE.test(l) || HR_RE.test(l) || /^\s{0,3}>/.test(l) || LIST_RE.test(l) || /^\s*<\!--/.test(l);

/**
 * @param {string[]} lines
 * @param {number} start
 * @returns {{ node: Block, next: number }}
 */
function parseList(lines, start) {
  const first = /** @type {RegExpExecArray} */ (LIST_RE.exec(lines[start])); // the caller saw that it is a list line
  const base = indentOf(lines[start]);
  const ordered = /\d/.test(first[2]);
  /** @type {Item[]} */
  const items = [];
  let i = start;
  while (i < lines.length) {
    const m = LIST_RE.exec(lines[i]);
    if (!m || Math.abs(indentOf(lines[i]) - base) > 1 || /\d/.test(m[2]) !== ordered) break;
    const contentIndent = indentOf(lines[i]) + m[2].length + 1;
    const itemLines = [m[3]];
    let j = i + 1;
    while (j < lines.length) {
      const l = lines[j];
      if (isBlank(l)) {
        let k = j + 1;
        while (k < lines.length && isBlank(lines[k])) k++;
        if (k < lines.length && indentOf(lines[k]) > base + 1) { itemLines.push(""); j++; continue; }
        break;
      }
      const ind = indentOf(l);
      if (ind > base + 1) { itemLines.push(l.replace(new RegExp("^\\s{0," + contentIndent + "}"), "")); j++; continue; }
      if (LIST_RE.test(l) || startsBlock(l)) break;
      itemLines.push(l.trim()); // lazy continuation of the paragraph
      j++;
    }
    /** @type {boolean | null} */
    let checked = null;
    const t = /^\[([ xX])\]\s+/.exec(itemLines[0]);
    if (t) { checked = t[1] !== " "; itemLines[0] = itemLines[0].slice(t[0].length); }
    items.push({ checked, c: parseBlocks(itemLines) });
    i = j;
    while (i < lines.length && isBlank(lines[i]) && i + 1 < lines.length && LIST_RE.test(lines[i + 1]) && Math.abs(indentOf(lines[i + 1]) - base) <= 1) i++;
  }
  return { node: { t: ordered ? "ol" : "ul", items }, next: i };
}

/**
 * With `top`, each block also records the source lines it came from: `line` (zero-based) up to `end` (exclusive).
 * @param {string[]} lines
 * @param {boolean} [top]
 * @returns {Block[]}
 */
function parseBlocks(lines, top) {
  /** @type {Block[]} */
  const out = [];
  let i = 0, blockStart = 0, sealed = 0;
  /** @param {number} stop */
  const seal = (stop) => {
    if (top && out.length > sealed) {
      let e = Math.min(stop, lines.length);
      while (e > blockStart + 1 && isBlank(lines[e - 1])) e--;
      out[out.length - 1].line = blockStart;
      out[out.length - 1].end = e;
    }
    sealed = out.length;
  };
  while (seal(i), blockStart = i, i < lines.length) {
    const line = lines[i];
    if (isBlank(line)) { i++; continue; }

    if (/^\s*<\!--/.test(line)) { while (i < lines.length && !/-->/.test(lines[i])) i++; i++; continue; }

    let m = FENCE_RE.exec(line);
    if (m) {
      const fence = m[1];
      const body = [];
      i++;
      while (i < lines.length && !new RegExp("^\\s{0,3}" + fence[0] + "{" + fence.length + ",}\\s*$").test(lines[i])) body.push(lines[i++]);
      i++;
      out.push({ t: "code", lang: m[2] || "", text: body.join("\n") });
      continue;
    }
    if ((m = HEADING_RE.exec(line))) { out.push({ t: "h", level: m[1].length, c: inline(m[2]) }); i++; continue; }
    if (HR_RE.test(line)) { out.push({ t: "hr" }); i++; continue; }

    if (/^\s{0,3}>/.test(line)) {
      const q = [];
      while (i < lines.length && /^\s{0,3}>/.test(lines[i])) q.push(lines[i++].replace(/^\s{0,3}>\s?/, ""));
      out.push({ t: "quote", c: parseBlocks(q) });
      continue;
    }
    if (LIST_RE.test(line)) {
      const r = parseList(lines, i);
      out.push(r.node);
      i = r.next;
      continue;
    }
    if (line.includes("|") && i + 1 < lines.length && TABLE_SEP_RE.test(lines[i + 1]) && lines[i + 1].includes("-")) {
      const head = splitRow(line).map(inline);
      i += 2;
      const rows = [];
      while (i < lines.length && !isBlank(lines[i]) && lines[i].includes("|")) rows.push(splitRow(lines[i++]).map(inline));
      out.push({ t: "table", head, rows });
      continue;
    }

    const para = [line.trim()];
    i++;
    while (i < lines.length && !isBlank(lines[i]) && !startsBlock(lines[i])) para.push(lines[i++].trim());
    out.push({ t: "p", c: inline(para.join(" ")) });
  }
  return out;
}

/**
 * @param {unknown} src
 * @returns {Block[]}
 */
function parse(src) {
  return parseBlocks(String(src ?? "").replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n"), true);
}

module.exports = { parse, inline, safeHref };
