import fs from "node:fs";
import path from "node:path";
import { sha1, toPosix } from "./util.mjs";

const norm = (s) => s.replace(/\s+/g, " ").trim().toLowerCase();
const MAX_EXCERPT_LINES = 40;

/** Paths starting with ./ or ../ are relative to the feature folder; everything else is repo-relative. */
export function resolveDocPath(doc, { repo, featureDir }) {
  return doc.startsWith("./") || doc.startsWith("../") ? path.resolve(featureDir, doc) : path.resolve(repo, doc);
}

function headingBlock(lines, idx) {
  const level = lines[idx].match(/^(#{1,6})\s/)[1].length;
  let end = lines.length;
  for (let i = idx + 1; i < lines.length; i++) {
    const m = lines[i].match(/^(#{1,6})\s/);
    if (m && m[1].length <= level) { end = i; break; }
  }
  return [idx, end];
}

/** "A > B" finds heading A, then B somewhere below it. Exact (normalised) match first, then substring. */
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
 */
export function resolveRef(ref, ctx) {
  const file = resolveDocPath(ref.doc, ctx);
  const rel = toPosix(path.relative(ctx.repo, file));
  const external = rel.startsWith("..") || path.isAbsolute(rel); // outside the repo, e.g. spec files kept next to feature.json
  const base = {
    doc: ref.doc,
    external,
    file: external ? ref.doc : rel,
    label: ref.label || ref.heading || ref.quote || ref.doc,
  };
  if (!fs.existsSync(file)) return { ...base, status: "broken", reason: "file not found" };

  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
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
  const hash = sha1(norm(body.join("\n")));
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

const REF_COLLECTIONS = ["components", "requirements", "questions", "risks", "decisions"];

/** All spec references in a feature, as [key, ref, ownerId]. Key is `${ownerId}#${index}`. */
export function* walkRefs(feature) {
  for (const coll of REF_COLLECTIONS) {
    for (const item of feature[coll] ?? []) {
      for (let i = 0; i < (item.refs ?? []).length; i++) yield [`${item.id}#${i}`, item.refs[i], item.id];
    }
  }
  for (const fl of feature.flows ?? []) {
    for (const st of fl.steps ?? []) {
      for (let i = 0; i < (st.refs ?? []).length; i++) yield [`${fl.id}.${st.id}#${i}`, st.refs[i], `${fl.id}.${st.id}`];
    }
  }
}
