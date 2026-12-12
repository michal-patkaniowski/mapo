/**
 * Locate a symbol's line range inside source text. Heuristic, good enough for brace languages
 * (TS/JS/PHP/Java/C#...) formatted with consistent indentation. A component can always pin
 * `region: [start, end]` when the heuristic guesses wrong.
 * @param {string} s
 * @returns {string}
 */
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * @param {string} text
 * @param {string} symbol
 * @returns {import("../types/index.js").Region | null}
 */
function findRegion(text, symbol) {
  const lines = text.split(/\r?\n/);
  const s = esc(symbol);
  const patterns = [
    // TS/JS declarations
    new RegExp(`^\\s*(export\\s+)?(default\\s+)?(declare\\s+)?(abstract\\s+)?(async\\s+)?(function\\*?|class|interface|type|enum|const|let|var|namespace)\\s+${s}\\b`),
    // PHP / Java / C# declarations and methods
    new RegExp(`^\\s*((public|protected|private|static|final|abstract|readonly)\\s+)*(class|interface|trait|enum|function)\\s+${s}\\b`),
    // class members:  name(...) {   |  async name(...) {
    new RegExp(`^\\s*((public|protected|private|static|async|readonly)\\s+)*${s}\\s*[(<]`),
  ];
  let start = -1;
  for (const re of patterns) {
    start = lines.findIndex((l) => re.test(l));
    if (start >= 0) break;
  }
  if (start < 0) return null;

  /** @param {string} l */
  const indent = (l) => (l.match(/^\s*/) || [""])[0].length;
  const base = indent(lines[start]);
  const startLine = lines[start];
  let end = start;
  if (/;\s*$/.test(startLine) && !/[{(\[]\s*$/.test(startLine)) {
    end = start; // one-liner
  } else {
    let found = -1;
    for (let i = start + 1; i < lines.length; i++) {
      if (lines[i].trim() === "") continue;
      // a closing line at the declaration's indent; `): Promise<X> {` closes a parameter list, not the body
      if (indent(lines[i]) === base && /^\s*[})\]]/.test(lines[i]) && !/\{\s*$/.test(lines[i])) { found = i; break; }
      if (indent(lines[i]) < base) break;
    }
    if (found >= 0) end = found;
    else {
      // no closing line at the same indent (e.g. multi-line union type): run to the next blank line
      let i = start + 1;
      while (i < lines.length && lines[i].trim() !== "") i++;
      end = i - 1;
    }
  }
  return { start: start + 1, end: end + 1 };
}

module.exports = { findRegion };
