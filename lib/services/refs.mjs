import path from "node:path";
import { toPosix } from "../../core/text.cjs";
import { walkRefs } from "../../core/refs.cjs";

/**
 * @param {string} s
 * @returns {string}
 */
const norm = (s) => s.replace(/\s+/g, " ").trim().toLowerCase();
const MAX_EXCERPT_LINES = 40;

/**
 * Paths starting with ./ or ../ are relative to the feature folder; everything else is repo-relative.
 * @param {string} doc
 * @param {{ repo: string, featureDir: string }} where
 * @returns {string}
 */
export function resolveDocPath(doc, { repo, featureDir }) {
  return doc.startsWith("./") || doc.startsWith("../") ? path.resolve(featureDir, doc) : path.resolve(repo, doc);
}

/**
 * @param {string[]} lines
 * @param {number} idx
 * @returns {[number, number]}
 */
function headingBlock(lines, idx) {
  const level = (lines[idx].match(/^(#{1,6})\s/) || ["", "#"])[1].length;
  let end = lines.length;
  for (let i = idx + 1; i < lines.length; i++) {
    const m = lines[i].match(/^(#{1,6})\s/);
    if (m && m[1].length <= level) { end = i; break; }
  }
  return [idx, end];
}

/**
 * "A > B" finds heading A, then B somewhere below it. Exact (normalised) match first, then substring.
 * @param {string[]} lines
 * @param {string} wanted
 * @returns {number}
 */
function findHeading(lines, wanted) {
  const parts = wanted.split(">").map((p) => norm(p.replace(/^#+\s*/, "")));
  let from = 0;
  let found = -1;
  for (const part of parts) {
    found = -1;
    for (const mode of ["eq", "includes"]) {
      for (let i = from; i < lines.length && found < 0; i++) {
        const m = lines[i].match(/^#{1,6}\s+(.*)$/);
        if (!m) continue;
        const t = norm(m[1]);
        if (mode === "eq" ? t === part : t.includes(part)) found = i;
      }
      if (found >= 0) break;
    }
    if (found < 0) return -1;
    from = found + 1;
  }
  return found;
}

/**
 * Resolve one locator { doc, heading?, quote?, lines?: [start,end], hash? } -> resolution record.
 * Order: heading -> quote -> lines (hint only). `how` says which one matched; status "fallback"
 * means the primary locator failed and a weaker one was used.
 * @param {import("../../types/index.js").Ports} ports
 * @param {import("../../types/index.js").Ref} ref
 * @param {{ repo: string, featureDir: string }} ctx
 * @returns {import("../../types/index.js").RefResolution}
 */
export function resolveRef(ports, ref, ctx) {
  const file = resolveDocPath(ref.doc, ctx);
  const rel = toPosix(path.relative(ctx.repo, file));
  const external = rel.startsWith("..") || path.isAbsolute(rel); // outside the repo, e.g. spec files kept next to feature.json
  const base = {
    doc: ref.doc,
    external,
    file: external ? ref.doc : rel,
    label: ref.label || ref.heading || ref.quote || ref.doc,
  };
  if (!ports.fs.exists(file)) return { ...base, status: "broken", reason: "file not found" };

  const lines = ports.fs.readText(file).split(/\r?\n/);
  let range = null;
  let how = null;

  if (ref.heading) {
    const i = findHeading(lines, ref.heading);
    if (i >= 0) { range = headingBlock(lines, i); how = "heading"; }
  }
  if (!range && ref.quote) {
    const q = norm(ref.quote);
    const i = lines.findIndex((l) => norm(l).includes(q));
    if (i >= 0) {
      let s = i; let e = i + 1;
      while (s > 0 && lines[s - 1].trim() !== "") s--;
      while (e < lines.length && lines[e].trim() !== "") e++;
      range = [s, Math.min(e, s + MAX_EXCERPT_LINES)]; how = "quote";
    }
  }
  if (!range && Array.isArray(ref.lines)) {
    const [s, e] = ref.lines;
    if (s >= 1 && s <= lines.length) { range = [s - 1, Math.min(e ?? s, lines.length)]; how = "lines"; }
  }
  if (!range) return { ...base, status: "broken", reason: "heading/quote/lines did not match" };

  const body = lines.slice(range[0], range[1]);
  const excerpt = body.slice(0, MAX_EXCERPT_LINES).join("\n").trimEnd();
  const hash = ports.hash(norm(body.join("\n")));
  const primary = ref.heading ? "heading" : ref.quote ? "quote" : "lines";
  return {
    ...base,
    status: how === primary ? "ok" : "fallback",
    how,
    line: range[0] + 1,
    endLine: range[1],
    excerpt,
    truncated: body.length > MAX_EXCERPT_LINES,
    hash,
    stale: ref.hash ? ref.hash !== hash : false,
  };
}

/**
 * Rewrite every ref in a feature with its current content hash ("I have read this span as it is now"). Returns how many were pinned.
 * @param {import("../../types/index.js").Ports} ports
 * @param {{ feature: import("../../types/index.js").Feature, featureDir: string }} input
 * @returns {number}
 */
export function pinRefs(ports, { feature, featureDir }) {
  const ctx = { repo: ports.env.repo, featureDir };
  let n = 0;
  for (const [, ref] of walkRefs(feature)) {
    const r = resolveRef(ports, ref, ctx);
    if (r.hash) { ref.hash = r.hash; n++; }
  }
  return n;
}
