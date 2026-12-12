/**
 * Small, targeted edits of a JSON file's text, so that a tool can add to a hand-written file without re-serialising it (which
 * would reformat every line). It knows only what it needs: find the value at a path of object keys, and append to an array or
 * add a property in the style the file already uses.
 */

const WS = /\s/;

/**
 * @param {string} t
 * @param {number} i
 * @returns {number}
 */
function skipWs(t, i) { while (i < t.length && WS.test(t[i])) i++; return i; }

/**
 * @param {string} t
 * @param {number} i
 * @returns {number}
 */
function skipString(t, i) { // t[i] is the opening quote; returns the index after the closing one
  for (i++; i < t.length; i++) {
    if (t[i] === "\\") i++;
    else if (t[i] === '"') return i + 1;
  }
  throw new Error("unterminated string");
}

/**
 * The index just after the JSON value that starts at i.
 * @param {string} t
 * @param {number} i
 * @returns {number}
 */
function skipValue(t, i) {
  const c = t[i];
  if (c === '"') return skipString(t, i);
  if (c === "{" || c === "[") {
    let depth = 0;
    for (; i < t.length; i++) {
      if (t[i] === '"') { i = skipString(t, i) - 1; continue; }
      if (t[i] === "{" || t[i] === "[") depth++;
      else if (t[i] === "}" || t[i] === "]") { depth--; if (depth === 0) return i + 1; }
    }
    throw new Error("unbalanced brackets");
  }
  while (i < t.length && !/[,}\]\s]/.test(t[i])) i++;
  return i;
}

/**
 * The members of the object that starts at i: [{ key, keyStart, start, end }] (start and end span the value).
 * @param {string} t
 * @param {number} i
 * @returns {{ key: string, keyStart: number, start: number, end: number }[]}
 */
function members(t, i) {
  /** @type {{ key: string, keyStart: number, start: number, end: number }[]} */
  const out = [];
  i = skipWs(t, i + 1);
  while (t[i] !== "}") {
    const keyStart = i, keyEnd = skipString(t, i);
    const key = JSON.parse(t.slice(keyStart, keyEnd));
    i = skipWs(t, keyEnd);
    if (t[i] !== ":") throw new Error("expected ':'");
    i = skipWs(t, i + 1);
    const end = skipValue(t, i);
    out.push({ key, keyStart, start: i, end });
    i = skipWs(t, end);
    if (t[i] === ",") i = skipWs(t, i + 1);
    else if (t[i] !== "}") throw new Error("expected ',' or '}'");
  }
  return out;
}

/**
 * The elements of the array that starts at i: [{ start, end }].
 * @param {string} t
 * @param {number} i
 * @returns {{ start: number, end: number }[]}
 */
function elements(t, i) {
  /** @type {{ start: number, end: number }[]} */
  const out = [];
  i = skipWs(t, i + 1);
  while (t[i] !== "]") {
    const end = skipValue(t, i);
    out.push({ start: i, end });
    i = skipWs(t, end);
    if (t[i] === ",") i = skipWs(t, i + 1);
    else if (t[i] !== "]") throw new Error("expected ',' or ']'");
  }
  return out;
}

/**
 * Span of the value at a path of object keys, or null. The document must be an object.
 * @param {string} text
 * @param {string[]} keys
 * @returns {{ start: number, end: number } | null}
 */
function locate(text, keys) {
  let start = skipWs(text, 0), end = skipValue(text, start);
  if (text[start] !== "{") return null;
  for (const k of keys) {
    if (text[start] !== "{") return null;
    const m = members(text, start).find((x) => x.key === k);
    if (!m) return null;
    ({ start, end } = m);
  }
  return { start, end };
}

/**
 * @param {string} text
 * @param {number} i
 * @returns {string}
 */
const lineIndent = (text, i) => { const ls = text.lastIndexOf("\n", i - 1) + 1; return (/^[ \t]*/.exec(text.slice(ls, i)) || [""])[0]; };

/**
 * An object as one line in the file's own hand style: { "sha": "abc", "note": "x" }.
 * @param {Record<string, unknown>} o
 * @returns {string}
 */
const compact = (o) => "{ " + Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(", ") + " }";

/**
 * Appends objects to the array at `keys` (creating the array, as the last property of the object above it, when that object
 * exists but the array does not). The new elements copy the spacing and the line or compact style of the last element.
 * Returns the new text, or null when the path's parent object does not exist.
 * @param {string} text
 * @param {string[]} keys
 * @param {Record<string, unknown>[]} items
 * @returns {string | null}
 */
function appendToArray(text, keys, items) {
  if (!items.length) return text;
  const arr = locate(text, keys);
  if (arr && text[arr.start] === "[") {
    const els = elements(text, arr.start);
    if (!els.length) {
      const base = lineIndent(text, arr.start), inner = base + "  ";
      return text.slice(0, arr.start) + "[\n" + items.map((o) => inner + compact(o)).join(",\n") + "\n" + base + "]" + text.slice(arr.end);
    }
    const last = els[els.length - 1];
    // the whitespace in front of the last element: what to put in front of each new one
    const from = els.length > 1 ? text.indexOf(",", els[els.length - 2].end) + 1 : arr.start + 1;
    const gap = text.slice(from, last.start);
    const multi = text.slice(last.start, last.end).includes("\n");
    /** @param {Record<string, unknown>} o */
    const render = (o) => (multi ? JSON.stringify(o, null, 2).split("\n").join("\n" + ((/[ \t]*$/.exec(gap) || [""])[0])) : compact(o));
    return text.slice(0, last.end) + items.map((o) => "," + gap + render(o)).join("") + text.slice(last.end);
  }
  if (arr) return null; // something other than an array is there
  const parent = locate(text, keys.slice(0, -1));
  if (!parent || text[parent.start] !== "{") return null;
  const ms = members(text, parent.start);
  const key = JSON.stringify(keys[keys.length - 1]);
  if (!ms.length) {
    const base = lineIndent(text, parent.start), inner = base + "  ";
    return text.slice(0, parent.start) + "{\n" + inner + key + ": [\n" + items.map((o) => inner + "  " + compact(o)).join(",\n") + "\n" + inner + "]\n" + base + "}" + text.slice(parent.end);
  }
  const lastM = ms[ms.length - 1];
  const gap = text.slice(ms.length > 1 ? text.indexOf(",", ms[ms.length - 2].end) + 1 : parent.start + 1, lastM.keyStart);
  const indent = (/[ \t]*$/.exec(gap) || [""])[0];
  const list = "[\n" + items.map((o) => indent + "  " + compact(o)).join(",\n") + "\n" + indent + "]";
  return text.slice(0, lastM.end) + "," + gap + key + ": " + list + text.slice(lastM.end);
}

module.exports = { locate, appendToArray };
