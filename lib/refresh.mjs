import path from "node:path";
import { commitInfo, commitBody, commitPatch, commitHeader, fileHistory, regionHistory, historyWithDiff, blameLines, remoteShas, resolveSha, showFile, remoteUrl } from "./git.mjs";
import { capLines } from "./diff.mjs";
import { findRegion } from "./region.mjs";
import { resolveRef, walkRefs } from "./refs.mjs";

const HISTORY_LIMIT_DEFAULT = 12;

/** Minimal glob: "**" crosses folders, "*" stays inside one path segment. */
export function globToRegex(glob) {
  // Split on "**" first so the "*" it contains is never rewritten by the single-star rule.
  const part = (s) => s.replace(/[.+^${}()|[\]\\]/g, (m) => "\\" + m).replace(/\*/g, "[^/]*");
  const re = glob
    .split("**/")
    .map((chunk) => chunk.split("**").map(part).join(".*"))
    .join("(?:.*/)?");
  return new RegExp("^" + re + "$");
}

/** https://github.com/owner/repo URL templates from an origin remote (ssh or https), or null. */
function linkTemplates(remote, links) {
  if (links?.blob || links?.commit) return { blob: links.blob ?? null, commit: links.commit ?? null };
  const m = remote?.match(/github\.com[:/]([^/]+)\/(.+?)(?:\.git)?$/);
  if (!m) return { blob: null, commit: null };
  const base = `https://github.com/${m[1]}/${m[2]}`;
  return { blob: `${base}/blob/{sha}/{path}#L{line}`, commit: `${base}/commit/{sha}` };
}

/**
 * Compute the derived layer for one feature: commits, per-component actual status + history,
 * files changed by the feature's commits that no component claims, and resolved spec references.
 * Needs the git repository; the result (derived.json) is committed so the viewer can be built without it.
 */
export function refreshFeature({ feature, env, featureDir, log = () => {} }) {
  const repo = env.repo;
  const warnings = [];
  const historyLimit = env.config.historyLimit ?? HISTORY_LIMIT_DEFAULT;
  const ignore = (env.config.ignore ?? []).map(globToRegex);
  // caps on what gets embedded in derived.json (and therefore in the built HTML)
  const caps = {
    fileDiff: env.config.maxDiffLinesPerFile ?? 400,
    commitDiff: env.config.maxCommitDiffLines ?? 1500,
    historyDiff: env.config.maxHistoryDiffLines ?? 160,
    source: env.config.maxSourceLines ?? 400,
  };
  const remote = remoteShas(repo); // null = no remote-tracking refs, pushed state unknown
  const pushedOf = (sha) => (remote ? remote.has(sha) : null);
  const headerCache = new Map();

  const head = resolveSha(repo, feature.commits?.head ?? "HEAD");
  if (!head) throw new Error(`Cannot resolve head commit in ${repo}`);

  // ── feature commit set ────────────────────────────────────────────
  const commits = [];
  for (const item of feature.commits?.items ?? []) {
    const sha = resolveSha(repo, item.sha);
    if (!sha) { warnings.push(`commit ${item.sha} not found in ${repo}`); continue; }
    const info = commitInfo(repo, sha);
    commits.push({ ...info, note: item.note, body: commitBody(repo, sha), pushed: pushedOf(sha), patch: embedPatch(info, commitPatch(repo, sha)) });
  }
  commits.sort((a, b) => a.date.localeCompare(b.date));
  const featureShas = new Set(commits.map((c) => c.sha));
  log(`  ${commits.length} feature commits`);

  /** Per-file diffs of a feature commit, capped; files matching `ignore` are listed without their diff. */
  function embedPatch(info, patch) {
    let budget = caps.commitDiff;
    const status = new Map(info.files.map((f) => [f.path, f.status]));
    return patch.map(({ path: p, add, del, diff }) => {
      const base = { path: p, status: status.get(p) ?? "M", add, del };
      if (ignore.some((re) => re.test(p))) return { ...base, ignored: true };
      if (budget <= 0) return { ...base, omitted: diff.split("\n").length, diff: "" };
      const c = capLines(diff, Math.min(caps.fileDiff, budget));
      budget -= c.text.split("\n").length;
      return { ...base, diff: c.text, omitted: c.omitted };
    });
  }

  /** Header + feature/pushed flags for a commit seen through blame; cached across components. */
  function shaInfo(sha) {
    if (!headerCache.has(sha)) {
      const h = commitHeader(repo, sha);
      headerCache.set(sha, { sha, short: h.short, subject: h.subject, date: h.date, author: h.author, inFeature: featureShas.has(sha), pushed: pushedOf(sha) });
    }
    return headerCache.get(sha);
  }

  /** The component's code at `head` with the commit that last changed each line. */
  function sourceOf(c, text, region) {
    const all = text.split(/\r?\n/);
    if (all.length > 1 && all[all.length - 1] === "") all.pop(); // a final newline ends the last line, it does not start another
    const start = region ? region.start : 1;
    const end = region ? Math.min(region.end, all.length) : all.length;
    const last = Math.min(end, start + caps.source - 1);
    const blame = blameLines(repo, head, c.path, start, last);
    const index = new Map();
    const shas = [];
    const perLine = blame.map((b) => {
      if (!index.has(b.sha)) { index.set(b.sha, shas.length); shas.push(shaInfo(b.sha)); }
      return index.get(b.sha);
    });
    return {
      start, end, shown: last, total: end - start + 1, truncated: last < end,
      lines: all.slice(start - 1, last), blame: perLine.length === last - start + 1 ? perLine : [], shas,
    };
  }

  // ── components ────────────────────────────────────────────────────
  const components = {};
  const claimedPaths = new Set();
  for (const c of feature.components ?? []) {
    if (!c.path) {
      components[c.id] = { actual: "unbuilt", exists: false };
      continue;
    }
    claimedPaths.add(c.path);
    const text = showFile(repo, head, c.path);
    const d = { exists: text !== null, region: null, symbolFound: null };
    if (text === null) {
      // not at head: deleted by a feature commit, or a wrong path
      const touched = commits.flatMap((k) => k.files.filter((f) => f.path === c.path).map((f) => f.status));
      d.actual = touched.includes("D") ? "deleted" : "missing";
      if (d.actual === "missing") warnings.push(`${c.id}: path ${c.path} not found at ${head.slice(0, 8)}`);
      components[c.id] = d;
      continue;
    }
    d.lines = text.split(/\r?\n/).length;

    let region = null;
    if (Array.isArray(c.region)) region = { start: c.region[0], end: c.region[1] };
    else if (c.symbol) {
      region = findRegion(text, c.symbol);
      d.symbolFound = !!region;
      if (!region) warnings.push(`${c.id}: symbol "${c.symbol}" not found in ${c.path}; falling back to file-level history`);
    }
    d.region = region;

    // history: full (for status) then trimmed (for display)
    const full = region
      ? regionHistory(repo, head, c.path, region.start, region.end)
      : fileHistory(repo, head, c.path);
    const inFeature = full.filter((h) => featureShas.has(h.sha));
    const shown = historyWithDiff(repo, head, c.path, region, historyLimit);
    d.history = (shown.length ? shown : full.slice(0, historyLimit)).map((h) => {
      const cut = capLines(h.diff ?? "", caps.historyDiff);
      return { sha: h.sha, short: h.short, date: h.date, author: h.author, subject: h.subject, inFeature: featureShas.has(h.sha), pushed: pushedOf(h.sha), diff: cut.text, diffOmitted: cut.omitted };
    });
    d.source = sourceOf(c, text, region);
    d.historyTotal = full.length;
    d.featureCommits = inFeature.map((h) => h.sha);

    if (region) {
      // "new" = the anchor text did not exist in the file before the first feature commit that touched it.
      // (git log -L cannot tell: it attributes lines by diff alignment, so a new function can inherit old commits.)
      const anchor = c.anchor ?? c.symbol;
      if (inFeature.length === 0) d.actual = "untouched";
      else if (anchor) {
        const first = commits.find((k) => k.files.some((f) => f.path === c.path));
        const before = first ? showFile(repo, first.sha + "^", c.path) : null;
        d.actual = before === null || !before.includes(anchor) ? "new" : "modified";
      } else {
        const oldest = full[full.length - 1];
        d.actual = oldest && featureShas.has(oldest.sha) ? "new" : "modified";
        warnings.push(`${c.id}: region without symbol/anchor - new-vs-modified is a guess (set "anchor")`);
      }
    } else {
      const ops = commits.flatMap((k) => k.files.filter((f) => f.path === c.path).map((f) => f.status));
      d.actual = ops.length === 0 ? "untouched" : ops.includes("A") ? "new" : "modified";
      // line stats are per file, so they only mean something for file-level components
      d.add = 0; d.del = 0;
      for (const k of commits) for (const f of k.files) if (f.path === c.path) { d.add += f.add; d.del += f.del; }
    }
    components[c.id] = d;
  }

  // ── files changed by the feature but claimed by no component ─────
  const unmappedMap = new Map();
  for (const k of commits) {
    for (const f of k.files) {
      if (claimedPaths.has(f.path)) continue;
      if (ignore.some((re) => re.test(f.path))) continue;
      const u = unmappedMap.get(f.path) ?? { path: f.path, status: f.status, commits: [], add: 0, del: 0 };
      u.commits.push(k.sha);
      u.add += f.add; u.del += f.del;
      if (f.status === "A") u.status = "A";
      unmappedMap.set(f.path, u);
    }
  }

  // ── spec references ───────────────────────────────────────────────
  const refs = {};
  const ctx = { repo, featureDir };
  for (const [key, ref] of walkRefs(feature)) {
    refs[key] = resolveRef(ref, ctx);
    if (refs[key].status === "broken") warnings.push(`ref ${key} (${ref.doc}): ${refs[key].reason}`);
  }

  return {
    schemaVersion: "0.1",
    generatedAt: new Date().toISOString(),
    repo: { head, headShort: head.slice(0, 8), remote: remoteUrl(repo), hasRemoteRefs: remote !== null, name: path.basename(repo), links: linkTemplates(remoteUrl(repo), env.config.links) },
    commits,
    components,
    unmapped: [...unmappedMap.values()].sort((a, b) => a.path.localeCompare(b.path)),
    refs,
    warnings,
  };
}

/** Rewrite every ref in a feature with its current content hash ("I have read this span as it is now"). */
export function pinRefs(feature, env, featureDir) {
  const ctx = { repo: env.repo, featureDir };
  let n = 0;
  for (const [, ref] of walkRefs(feature)) {
    const r = resolveRef(ref, ctx);
    if (r.hash) { ref.hash = r.hash; n++; }
  }
  return n;
}
