/**
 * A small, dependency-free syntax highlighter for the viewer. It is approximate on purpose (no regex
 * literals, heredocs or nested template expressions): its failure mode is a wrong colour, never wrong
 * text. Every function returns tokens whose texts concatenate back to the exact input line.
 *
 * Token types: k keyword, s string, c comment, n number, f function/method name, t type/constant,
 * v variable, a attribute/key, "" plain.
 *
 * Works in the browser (window.MapoHighlight) and in node (require), so it can be unit tested.
 */
"use strict";

/** @typedef {[string, string]} Token [type, text]: the type is k, s, c, n, f, t, v, a or "" */
/** @typedef {{ block: boolean, multi: string | null, tag: boolean, comment: boolean }} LineState what a line leaves open for the next: a comment, a string, a tag */
/** @typedef {{ markup: true }} MarkupSpec */
/** @typedef {{ markup?: undefined, kw: Set<string>, line: string[], block: string[] | null, quotes: string[], multi: string[], dollar?: boolean, phpTags?: boolean, keyColon?: boolean, css?: boolean }} CodeSpec */

/** @param {string} s @returns {Set<string>} */
const words = (s) => new Set(s.split(/\s+/).filter(Boolean));
const MAX_LINE = 2000; // longer lines (minified code) are left plain

const JS_KW = words(`break case catch class const continue debugger default delete do else enum export extends finally for from
  function if implements import in instanceof interface let new of return static super switch this throw try typeof var void while
  with yield async await type namespace readonly private public protected abstract as null undefined true false declare get set
  keyof infer is satisfies override module require`);
const PHP_KW = words(`abstract and array as break callable case catch class clone const continue declare default do echo else
  elseif empty enddeclare endfor endforeach endif endswitch endwhile enum extends final finally fn for foreach function global if
  implements include include_once instanceof insteadof interface isset list match namespace new null or print private protected
  public readonly require require_once return static switch throw trait try unset use var while xor yield true false self parent
  int string bool float mixed void iterable object never`);
const PY_KW = words(`False None True and as assert async await break class continue def del elif else except finally for from
  global if import in is lambda nonlocal not or pass raise return try while with yield self cls match case`);
const CLIKE_KW = words(`abstract as async await base bool break byte case catch char class const continue decimal default defer
  delegate do double else enum event explicit extends extern false final finally fixed float fn for foreach func go goto if impl
  implements import in instanceof int interface internal is let lock long loop match mod mut namespace new null object operator
  out override package private protected pub public readonly ref return sealed select short signed sizeof static string struct
  super switch synchronized this throw throws trait true try type typeof uint unsafe unsigned use using val var virtual void
  volatile when where while yield`);
const DATA_KW = words("true false null yes no on off True False None");

/** @type {Record<string, MarkupSpec | CodeSpec>} */
const LANGS = {
  js: { kw: JS_KW, line: ["//"], block: ["/*", "*/"], quotes: ["'", '"', "`"], multi: ["`"] },
  php: { kw: PHP_KW, line: ["//", "#"], block: ["/*", "*/"], quotes: ["'", '"', "`"], multi: [], dollar: true, phpTags: true },
  py: { kw: PY_KW, line: ["#"], block: null, quotes: ["'", '"'], multi: ['"""', "'''"] },
  clike: { kw: CLIKE_KW, line: ["//"], block: ["/*", "*/"], quotes: ["'", '"', "`"], multi: [] },
  json: { kw: DATA_KW, line: [], block: null, quotes: ['"'], multi: [], keyColon: true },
  hash: { kw: DATA_KW, line: ["#"], block: null, quotes: ["'", '"'], multi: [], keyColon: true },
  css: { kw: new Set(), line: [], block: ["/*", "*/"], quotes: ["'", '"'], multi: [], css: true },
  markup: { markup: true },
};

/** @type {Record<string, string>} */
const EXT = {
  ts: "js", tsx: "js", js: "js", jsx: "js", mjs: "js", cjs: "js",
  php: "php", phtml: "php",
  py: "py",
  java: "clike", kt: "clike", kts: "clike", cs: "clike", go: "clike", rs: "clike", c: "clike", h: "clike", cpp: "clike", hpp: "clike", swift: "clike", scala: "clike", dart: "clike",
  json: "json", jsonc: "json",
  css: "css", scss: "css", less: "css",
  html: "markup", htm: "markup", xml: "markup", twig: "markup", vue: "markup", svg: "markup", xhtml: "markup",
  yml: "hash", yaml: "hash", sh: "hash", bash: "hash", ini: "hash", toml: "hash", env: "hash", conf: "hash",
};

/**
 * @param {string | null | undefined} path
 * @returns {string | null}
 */
function langOf(path) {
  const m = /\.([A-Za-z0-9]+)$/.exec(path || "");
  return m && EXT[m[1].toLowerCase()] ? EXT[m[1].toLowerCase()] : null;
}

/** @returns {LineState} */
const createState = () => ({ block: false, multi: null, tag: false, comment: false });
/**
 * @param {LineState} st
 * @returns {LineState}
 */
const cloneState = (st) => ({ ...st });

const ID_START = /[A-Za-z_$¡-￿]/;
const ID = /[A-Za-z_$¡-￿][\w$¡-￿]*/y;
const NUM = /(?:0[xX][\da-fA-F_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)[A-Za-z%]*/y;
const HEX_COLOR = /#[\da-fA-F]{3,8}\b/y;

/** @param {Token[]} out */
function make(out) {
  let plain = "";
  return {
    /** @param {string} t */
    plain(t) { plain += t; },
    /** @param {string} type @param {string} t */
    push(type, t) {
      if (!t) return;
      if (plain) { out.push(["", plain]); plain = ""; }
      const last = out[out.length - 1];
      if (last && last[0] === type) last[1] += t; else out.push([type, t]);
    },
    end() { if (plain) { out.push(["", plain]); plain = ""; } },
  };
}

/**
 * Index just after the closing delimiter `d` (honouring backslash escapes) searching from `i`, or -1.
 * @param {string} line
 * @param {number} i
 * @param {string} d
 * @returns {number}
 */
function findClose(line, i, d) {
  for (let j = i; j < line.length; j++) {
    if (line[j] === "\\") { j++; continue; }
    if (line.startsWith(d, j)) return j + d.length;
  }
  return -1;
}

/**
 * @param {string} line
 * @param {number} i
 * @returns {string | undefined}
 */
function nextNonSpace(line, i) {
  while (i < line.length && (line[i] === " " || line[i] === "\t")) i++;
  return line[i];
}

/**
 * @param {string} line
 * @param {LineState} st
 * @param {Token[]} out
 * @returns {void}
 */
function tokenizeMarkup(line, st, out) {
  const o = make(out);
  let i = 0;
  while (i < line.length) {
    if (st.comment) {
      const e = line.indexOf("-->", i);
      if (e < 0) { o.push("c", line.slice(i)); i = line.length; } else { o.push("c", line.slice(i, e + 3)); i = e + 3; st.comment = false; }
      continue;
    }
    if (!st.tag) {
      if (line.startsWith("<" + "!--", i)) {
        const e = line.indexOf("-->", i + 4);
        if (e >= 0) { o.push("c", line.slice(i, e + 3)); i = e + 3; }
        else { o.push("c", line.slice(i)); i = line.length; st.comment = true; }
        continue;
      }
      const m = /^<\/?[A-Za-z][\w:.-]*/.exec(line.slice(i));
      if (m) { o.push("k", m[0]); i += m[0].length; st.tag = true; continue; }
      const mu = /^(\{\{[^}]*\}\}|\{%[^%]*%\}|\{#[^#]*#\})/.exec(line.slice(i));
      if (mu) { o.push("v", mu[0]); i += mu[0].length; continue; }
      o.plain(line[i]); i++;
      continue;
    }
    const ch = line[i];
    if (ch === ">" || (ch === "/" && line[i + 1] === ">")) { o.plain(ch === ">" ? ">" : "/>"); i += ch === ">" ? 1 : 2; st.tag = false; continue; }
    if (ch === '"' || ch === "'") {
      const e = line.indexOf(ch, i + 1);
      const end = e < 0 ? line.length : e + 1;
      o.push("s", line.slice(i, end)); i = end; continue;
    }
    const a = /^[^\s=>/"']+/.exec(line.slice(i));
    if (a) { o.push("a", a[0]); i += a[0].length; continue; }
    o.plain(ch); i++;
  }
  o.end();
}

/**
 * Tokenise one line with the spec for `lang`, updating `st` (multi-line comment/string state).
 * @param {string} line
 * @param {string | null} lang
 * @param {LineState} st
 * @returns {Token[]}
 */
function tokenizeLine(line, lang, st) {
  /** @type {Token[]} */
  const out = [];
  const spec = lang ? LANGS[lang] : undefined;
  if (!spec || line.length > MAX_LINE) { if (line) out.push(["", line]); return out; }
  if (spec.markup) { tokenizeMarkup(line, st, out); return out; }

  const o = make(out);
  let i = 0;
  const L = line.length;
  while (i < L) {
    // continuation of a multi-line comment or string
    if (st.block && spec.block) {
      const e = line.indexOf(spec.block[1], i);
      if (e < 0) { o.push("c", line.slice(i)); i = L; } else { o.push("c", line.slice(i, e + spec.block[1].length)); i = e + spec.block[1].length; st.block = false; }
      continue;
    }
    if (st.multi) {
      const e = findClose(line, i, st.multi);
      if (e < 0) { o.push("s", line.slice(i)); i = L; } else { o.push("s", line.slice(i, e)); i = e; st.multi = null; }
      continue;
    }

    if (spec.block && line.startsWith(spec.block[0], i)) {
      const e = line.indexOf(spec.block[1], i + spec.block[0].length);
      if (e < 0) { o.push("c", line.slice(i)); i = L; st.block = true; } else { o.push("c", line.slice(i, e + spec.block[1].length)); i = e + spec.block[1].length; }
      continue;
    }
    const lc = spec.line.find((p) => line.startsWith(p, i) && !(p === "#" && spec.phpTags && line[i + 1] === "[") && !(p === "#" && spec.css));
    if (lc) { o.push("c", line.slice(i)); i = L; continue; }

    if (spec.phpTags && (line.startsWith("<?php", i) || line.startsWith("<?=", i) || line.startsWith("?>", i))) {
      const t = line.startsWith("<?php", i) ? "<?php" : line.startsWith("<?=", i) ? "<?=" : "?>";
      o.push("k", t); i += t.length; continue;
    }

    const ch = line[i];
    const multi = spec.multi.find((d) => line.startsWith(d, i));
    if (multi) {
      const e = findClose(line, i + multi.length, multi);
      if (e < 0) { o.push("s", line.slice(i)); i = L; st.multi = multi; } else { o.push("s", line.slice(i, e)); i = e; }
      continue;
    }
    if (spec.quotes.includes(ch)) {
      const e = findClose(line, i + 1, ch);
      if (e < 0) { o.push("s", line.slice(i)); i = L; if (spec.multi.includes(ch)) st.multi = ch; continue; }
      const key = spec.keyColon && nextNonSpace(line, e) === ":";
      o.push(key ? "a" : "s", line.slice(i, e)); i = e;
      continue;
    }

    if (spec.css && ch === "#") { HEX_COLOR.lastIndex = i; const m = HEX_COLOR.exec(line); if (m) { o.push("n", m[0]); i += m[0].length; continue; } }
    if (spec.css && ch === "@") { ID.lastIndex = i + 1; const m = ID.exec(line); if (m) { o.push("k", "@" + m[0]); i += 1 + m[0].length; continue; } }
    if (spec.css && ch === "-" && line[i + 1] === "-") { const m = /^--[\w-]+/.exec(line.slice(i)); if (m) { o.push("v", m[0]); i += m[0].length; continue; } }

    if (/\d/.test(ch)) { NUM.lastIndex = i; const m = NUM.exec(line); if (m) { o.push("n", m[0]); i += m[0].length; continue; } }

    if (spec.dollar && ch === "$" && ID_START.test(line[i + 1] || "")) {
      ID.lastIndex = i + 1; const m = ID.exec(line);
      if (m) { o.push("v", "$" + m[0]); i += 1 + m[0].length; continue; }
    }
    if (ID_START.test(ch)) {
      ID.lastIndex = i; const m = /** @type {RegExpExecArray} */ (ID.exec(line)); // ID_START matched here, so ID does
      const w = m[0];
      const after = nextNonSpace(line, i + w.length);
      let type = "";
      if (spec.css) type = after === ":" && !line.slice(i + w.length).startsWith("::") ? "a" : /^[A-Z]/.test(w) ? "t" : "";
      else if (spec.kw.has(w)) type = "k";
      else if (spec.keyColon && after === ":") type = "a";
      else if (after === "(") type = "f";
      else if (/^[A-Z][A-Za-z0-9_]*$/.test(w) && w.length > 1) type = "t";
      if (type) o.push(type, w); else o.plain(w);
      i += w.length;
      continue;
    }
    o.plain(ch);
    i++;
  }
  o.end();
  return out;
}

/**
 * Tokenise many lines (state carried across them). Returns one token array per line.
 * @param {string[]} lines
 * @param {string | null} lang
 * @returns {Token[][]}
 */
function highlight(lines, lang) {
  const st = createState();
  return lines.map((l) => tokenizeLine(l, lang, st));
}

module.exports = { langOf, createState, cloneState, tokenizeLine, highlight, LANGS: Object.keys(LANGS) };
