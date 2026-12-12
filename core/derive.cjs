/**
 * The rules of the derived layer that need no git and no files: what refresh embeds and what it leaves out, which changed files
 * no component claims, and how a component's status follows from what git said. The refresh service asks git; these decide.
 */
const { globToRegex } = require("./glob.cjs");
const { capLines } = require("./diff.cjs");

const HISTORY_LIMIT_DEFAULT = 12;

/**
 * What the config says about caps, history and ignore, with the defaults: { historyLimit, ignore: [RegExp], caps }.
 * @param {import("../types/index.js").Config} [config]
 * @returns {{ historyLimit: number, ignore: RegExp[], caps: { fileDiff: number, commitDiff: number, historyDiff: number, source: number } }}
 */
function settingsOf(config = {}) {
  return {
    historyLimit: config.historyLimit ?? HISTORY_LIMIT_DEFAULT,
    ignore: (config.ignore ?? []).map(globToRegex),
    // caps on what gets embedded in derived.json (and therefore in the built HTML)
    caps: {
      fileDiff: config.maxDiffLinesPerFile ?? 400,
      commitDiff: config.maxCommitDiffLines ?? 1500,
      historyDiff: config.maxHistoryDiffLines ?? 160,
      source: config.maxSourceLines ?? 400,
    },
  };
}

/**
 * https://github.com/owner/repo URL templates from an origin remote (ssh or https), or null.
 * @param {string | null | undefined} remote
 * @param {import("../types/index.js").LinkTemplates | undefined} [links]
 * @returns {import("../types/index.js").LinkTemplates}
 */
function linkTemplates(remote, links) {
  if (links?.blob || links?.commit) return { blob: links.blob ?? null, commit: links.commit ?? null };
  const m = remote?.match(/github\.com[:/]([^/]+)\/(.+?)(?:\.git)?$/);
  if (!m) return { blob: null, commit: null };
  const base = `https://github.com/${m[1]}/${m[2]}`;
  return { blob: `${base}/blob/{sha}/{path}#L{line}`, commit: `${base}/commit/{sha}` };
}

/**
 * Per-file diffs of a feature commit, capped; files matching `ignore` are listed without their diff.
 * @param {import("../types/index.js").CommitInfo} info
 * @param {import("../types/index.js").FilePatch[]} patch
 * @param {{ ignore: RegExp[], caps: { fileDiff: number, commitDiff: number } }} settings
 * @returns {import("../types/index.js").EmbeddedFile[]}
 */
function embedPatch(info, patch, { ignore, caps }) {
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

/**
 * Files the feature's commits changed that no component claims and `ignore` does not cover, with the commits, lines and first status.
 * @param {{ sha: string, files: import("../types/index.js").CommitFile[] }[]} commits
 * @param {Set<string>} claimedPaths
 * @param {RegExp[]} ignore
 * @returns {import("../types/index.js").UnmappedFile[]}
 */
function unmappedFiles(commits, claimedPaths, ignore) {
  const map = new Map();
  for (const k of commits) {
    for (const f of k.files) {
      if (claimedPaths.has(f.path)) continue;
      if (ignore.some((re) => re.test(f.path))) continue;
      const u = map.get(f.path) ?? { path: f.path, status: f.status, commits: [], add: 0, del: 0 };
      u.commits.push(k.sha);
      u.add += f.add; u.del += f.del;
      if (f.status === "A") u.status = "A";
      map.set(f.path, u);
    }
  }
  return [...map.values()].sort((a, b) => a.path.localeCompare(b.path));
}

/**
 * Statuses (A, M, D) the feature's commits gave a file, oldest first.
 * @param {{ files: import("../types/index.js").CommitFile[] }[]} commits
 * @param {string} path
 * @returns {string[]}
 */
function opsOn(commits, path) {
  return commits.flatMap((k) => k.files.filter((f) => f.path === path).map((f) => f.status));
}

/**
 * A path that is not at head: deleted by a feature commit, or a wrong path.
 * @param {string[]} ops
 * @returns {string}
 */
function actualWhenAbsent(ops) {
  return ops.includes("D") ? "deleted" : "missing";
}

/**
 * A file-level component: untouched, new (a feature commit added it) or modified.
 * @param {string[]} ops
 * @returns {string}
 */
function actualOfFile(ops) {
  return ops.length === 0 ? "untouched" : ops.includes("A") ? "new" : "modified";
}

/**
 * The lines a component shows: its region (or the whole file), cut to `cap` lines, a final newline not counted as a line.
 * @param {string} text
 * @param {import("../types/index.js").Region | null} region
 * @param {number} cap
 * @returns {{ all: string[], start: number, end: number, last: number }}
 */
function sourceWindow(text, region, cap) {
  const all = text.split(/\r?\n/);
  if (all.length > 1 && all[all.length - 1] === "") all.pop();
  const start = region ? region.start : 1;
  const end = region ? Math.min(region.end, all.length) : all.length;
  return { all, start, end, last: Math.min(end, start + cap - 1) };
}

/**
 * The blame of a window as indexes into a list of distinct commits: { shas, blame }. `describe(sha)` gives the commit's record.
 * The blame is empty when git returned a different number of lines than the window has.
 * @param {import("../types/index.js").BlameLine[]} blame
 * @param {{ start: number, last: number }} window
 * @param {(sha: string) => import("../types/index.js").ShaInfo} describe
 * @returns {{ shas: import("../types/index.js").ShaInfo[], blame: number[] }}
 */
function blameIndex(blame, window, describe) {
  /** @type {Map<string, number>} */
  const index = new Map();
  /** @type {import("../types/index.js").ShaInfo[]} */
  const shas = [];
  const perLine = blame.map((b) => {
    if (!index.has(b.sha)) { index.set(b.sha, shas.length); shas.push(describe(b.sha)); }
    return /** @type {number} */ (index.get(b.sha));
  });
  return { shas, blame: perLine.length === window.last - window.start + 1 ? perLine : [] };
}

module.exports = { HISTORY_LIMIT_DEFAULT, settingsOf, linkTemplates, embedPatch, unmappedFiles, opsOn, actualWhenAbsent, actualOfFile, sourceWindow, blameIndex };
