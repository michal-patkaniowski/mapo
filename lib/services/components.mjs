import { capLines } from "../../core/diff.cjs";
import { findRegion } from "../../core/region.cjs";
import { opsOn, actualWhenAbsent, actualOfFile, sourceWindow, blameIndex } from "../../core/derive.cjs";

/**
 * What git says about each component of the feature at `head`: whether its file is there, its region, its history, its code with the
 * commit that last changed each line, and its actual status (new, modified, untouched, deleted, missing, unbuilt).
 * `featureShas` are the feature's commits; `pushedOf(sha)` is true, false, or null when pushed state is unknown.
 * Returns { components, claimedPaths, warnings }.
 * @param {import("../../types/index.js").Ports} ports
 * @param {{ feature: import("../../types/index.js").Feature, head: string, commits: import("../../types/index.js").FeatureCommit[], featureShas: Set<string>, settings: import("../../types/index.js").Settings, pushedOf: (sha: string) => boolean | null }} input
 * @returns {{ components: Record<string, import("../../types/index.js").DerivedComponent>, claimedPaths: Set<string>, warnings: string[] }}
 */
export function deriveComponents(ports, { feature, head, commits, featureShas, settings, pushedOf }) {
  const { git, env } = ports;
  const repo = env.repo;
  const { caps, historyLimit } = settings;
  /** @type {string[]} */
  const warnings = [];
  /** @type {Record<string, import("../../types/index.js").DerivedComponent>} */
  const components = {};
  /** @type {Set<string>} */
  const claimedPaths = new Set();
  /** @type {Map<string, import("../../types/index.js").ShaInfo>} */
  const headerCache = new Map();

  /** Header + feature/pushed flags for a commit seen through blame; cached across components. */
  /** @param {string} sha @returns {import("../../types/index.js").ShaInfo} */
  function shaInfo(sha) {
    if (!headerCache.has(sha)) {
      const h = git.commitHeader(repo, sha);
      headerCache.set(sha, { sha, short: h.short, subject: h.subject, date: h.date, author: h.author, inFeature: featureShas.has(sha), pushed: pushedOf(sha) });
    }
    return /** @type {import("../../types/index.js").ShaInfo} */ (headerCache.get(sha));
  }

  /** The component's code at `head` with the commit that last changed each line. */
  /** @param {import("../../types/index.js").Component} c @param {string} text @param {import("../../types/index.js").Region | null} region @returns {import("../../types/index.js").DerivedSource} */
  function sourceOf(c, text, region) {
    const w = sourceWindow(text, region, caps.source);
    const { shas, blame } = blameIndex(git.blameLines(repo, head, /** @type {string} */ (c.path), w.start, w.last), w, shaInfo);
    return { start: w.start, end: w.end, shown: w.last, total: w.end - w.start + 1, truncated: w.last < w.end, lines: w.all.slice(w.start - 1, w.last), blame, shas };
  }

  for (const c of feature.components ?? []) {
    if (!c.path) {
      components[c.id] = { actual: "unbuilt", exists: false };
      continue;
    }
    claimedPaths.add(c.path);
    const text = git.showFile(repo, head, c.path);
    // built up in the order derived.json writes it; `actual` is set on every path below before it is stored
    /** @type {Partial<import("../../types/index.js").DerivedComponent>} */
    const d = { exists: text !== null, region: null, symbolFound: null };
    if (text === null) {
      d.actual = actualWhenAbsent(opsOn(commits, c.path));
      if (d.actual === "missing") warnings.push(`${c.id}: path ${c.path} not found at ${head.slice(0, 8)}`);
      components[c.id] = /** @type {import("../../types/index.js").DerivedComponent} */ (d);
      continue;
    }
    d.lines = text.split(/\r?\n/).length;

    /** @type {import("../../types/index.js").Region | null} */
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
      ? git.regionHistory(repo, head, c.path, region.start, region.end)
      : git.fileHistory(repo, head, c.path);
    const inFeature = full.filter((h) => featureShas.has(h.sha));
    const shown = git.historyWithDiff(repo, head, c.path, region, historyLimit);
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
        const before = first ? git.showFile(repo, first.sha + "^", c.path) : null;
        d.actual = before === null || !before.includes(anchor) ? "new" : "modified";
      } else {
        const oldest = full[full.length - 1];
        d.actual = oldest && featureShas.has(oldest.sha) ? "new" : "modified";
        warnings.push(`${c.id}: region without symbol/anchor - new-vs-modified is a guess (set "anchor")`);
      }
    } else {
      const ops = opsOn(commits, c.path);
      d.actual = actualOfFile(ops);
      // line stats are per file, so they only mean something for file-level components
      d.add = 0; d.del = 0;
      for (const k of commits) for (const f of k.files) if (f.path === c.path) { d.add += f.add; d.del += f.del; }
    }
    components[c.id] = /** @type {import("../../types/index.js").DerivedComponent} */ (d);
  }
  return { components, claimedPaths, warnings };
}
