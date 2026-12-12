/**
 * Helpers for the text git produces: split a commit's patch per file, cap long text, parse blame
 * and `git log -p` output. Pure functions, no git calls (see git.mjs).
 */

/**
 * Keep at most `max` lines; report how many were left out.
 * @param {string} text
 * @param {number} max
 * @returns {{ text: string, omitted: number }}
 */
function capLines(text, max) {
  const lines = text.split("\n");
  if (lines.length <= max) return { text, omitted: 0 };
  return { text: lines.slice(0, max).join("\n"), omitted: lines.length - max };
}

/**
 * Drop the "diff --git / index / --- / +++" header, keep everything from the first hunk.
 * @param {string} block
 * @returns {string}
 */
function stripDiffHeader(block) {
  const i = block.search(/^@@/m);
  if (i >= 0) return block.slice(i).replace(/\s+$/, "");
  if (/^Binary files|^GIT binary patch/m.test(block)) return "(binary file)";
  return "";
}

/**
 * Split `git show` output into [{ path, add, del, diff }] (diff has no header).
 * @param {string} patch
 * @returns {{ path: string, add: number, del: number, diff: string }[]}
 */
function splitPatchByFile(patch) {
  const out = [];
  const parts = patch.split(/^diff --git /m).slice(1);
  for (const part of parts) {
    const head = part.split("\n", 1)[0]; // a/x b/x
    const plus = part.match(/^\+\+\+ b\/(.+)$/m);
    const minus = part.match(/^--- a\/(.+)$/m);
    const both = head.match(/^a\/(.+) b\/(.+)$/);
    const path = plus ? plus[1] : minus ? minus[1] : both ? both[2] : head;
    const diff = stripDiffHeader(part);
    let add = 0, del = 0;
    for (const l of diff.split("\n")) {
      if (l.startsWith("+")) add++;
      else if (l.startsWith("-")) del++;
    }
    out.push({ path: path.trim(), add, del, diff });
  }
  return out;
}

/**
 * Parse `git blame --porcelain` into one sha per line, in file order.
 * Each source line is preceded by a header "<sha> <orig> <final> [count]" and followed by "\t<text>".
 * @param {string} porcelain
 * @returns {{ sha: string, line: number }[]}
 */
function parseBlame(porcelain) {
  const out = [];
  let current = null;
  for (const line of porcelain.split("\n")) {
    const h = line.match(/^([0-9a-f]{40}) \d+ (\d+)/);
    if (h) { current = { sha: h[1], line: +h[2] }; continue; }
    if (line.startsWith("\t") && current) { out.push(current); current = null; }
  }
  return out;
}

/**
 * Parse `git log -p --format=%x1e<fields joined by %x1f>` output into
 * [{ header: "<fields line>", diff }], newest first. Diff headers are stripped.
 * @param {string} output
 * @param {string} [sep]
 * @returns {{ header: string, diff: string }[]}
 */
function parseLogPatches(output, sep = "\x1e") {
  const out = [];
  for (const rec of output.split(sep)) {
    if (!rec.trim()) continue;
    const nl = rec.indexOf("\n");
    const header = nl < 0 ? rec : rec.slice(0, nl);
    const body = nl < 0 ? "" : rec.slice(nl + 1);
    // a record can hold several files (a file-level log of a renamed path); keep hunks of all of them
    const files = splitPatchByFile(body.startsWith("diff --git") ? body : "diff --git " + body.split(/^diff --git /m).slice(1).join("diff --git "));
    out.push({ header, diff: files.map((f) => f.diff).filter(Boolean).join("\n") });
  }
  return out;
}

module.exports = { capLines, stripDiffHeader, splitPatchByFile, parseBlame, parseLogPatches };
