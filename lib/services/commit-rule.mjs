import { globToRegex } from "../../core/glob.cjs";
import { appendToArray } from "../../core/jsonedit.cjs";

export const RULE_LIMIT_DEFAULT = 200;   // most commits one run may add; more means the rule is probably too wide
const SEARCH_DEPTH = 1000;               // with only `match`, how far back from head the messages are searched

/**
 * The commit rule of a feature (`commits.rule`): which commits belong to it, found from git instead of listed by hand.
 *   range:   a git revision range, e.g. "main..HEAD"
 *   match:   a regular expression tested against each commit's subject
 *   exclude: commits (SHAs or prefixes) the rule must never add
 *   limit:   the most commits one run may add (default 200)
 * With both range and match, the commits in the range whose subject matches. With only match, the newest 1000 commits
 * reachable from the head. Merge commits are never added, nor are commits that touch only files the data folder ignores (the
 * map's own commits, the design documents). Commits already in `commits.items` are left alone.
 *
 * Returns the commits to add, oldest first: { added: [{ sha, short, subject }], warnings: [] }. It reads git and changes nothing.
 * @param {import("../../types/index.js").Ports} ports
 * @param {{ feature: import("../../types/index.js").Feature }} input
 * @returns {import("../../types/index.js").RuleResult}
 */
export function resolveCommitRule(ports, { feature }) {
  const { git, env } = ports;
  const rule = feature.commits?.rule;
  /** @type {import("../../types/index.js").RuleResult} */
  const out = { added: [], warnings: [] };
  if (!rule) return out;
  const repo = env.repo;
  /** @param {string} m */
  const warn = (m) => out.warnings.push(`commits.rule: ${m}`);

  let re = null;
  if (rule.match !== undefined) {
    try { re = new RegExp(rule.match); } catch (e) { warn(`match is not a valid regular expression (${/** @type {Error} */ (e).message})`); return out; }
  }
  if (!rule.range && re === null) { warn('needs a "range" or a "match"'); return out; }

  const head = git.resolveSha(repo, feature.commits?.head ?? "HEAD");
  if (!head) { warn("cannot resolve the head commit"); return out; }
  const log = git.commitLog(repo, rule.range ? { range: rule.range } : { rev: head, limit: SEARCH_DEPTH });
  if (log === null) { warn(`git cannot read the range "${rule.range}"`); return out; }

  /** @type {Set<string>} */
  const have = new Set();
  for (const item of feature.commits?.items ?? []) { const s = git.resolveSha(repo, item.sha); if (s) have.add(s); }
  const excluded = (rule.exclude ?? []).map((x) => git.resolveSha(repo, x) ?? String(x));
  const ignore = (env.config.ignore ?? []).map(globToRegex);

  const picked = [];
  for (const c of log) {
    if (have.has(c.sha) || excluded.some((x) => c.sha.startsWith(x))) continue;
    if (re && !re.test(c.subject)) continue;
    const files = git.commitInfo(repo, c.sha).files;
    if (!files.length || files.every((f) => ignore.some((g) => g.test(f.path)))) continue; // nothing of the feature's code in it
    picked.push({ sha: c.sha, short: c.short, subject: c.subject });
  }

  const limit = rule.limit ?? RULE_LIMIT_DEFAULT;
  if (picked.length > limit) {
    warn(`matched ${picked.length} new commits, more than the limit of ${limit}; nothing was added. Narrow the rule, or raise "limit" if that is right`);
    return out;
  }
  out.added = picked;
  return out;
}

/**
 * Run the feature's commit rule and write what it found into `commits.items` of feature.json (a targeted text edit, so the file keeps
 * its formatting) and into `feature` in memory. Returns { added, warnings, couldNotWrite }: the commits added ([] when none or when the
 * edit could not be made safely, then `couldNotWrite` is true), and the rule's warnings.
 * @param {import("../../types/index.js").Ports} ports
 * @param {{ feature: import("../../types/index.js").Feature, file: string }} input
 * @returns {import("../../types/index.js").ApplyRuleResult}
 */
export function applyCommitRule(ports, { feature, file }) {
  const found = resolveCommitRule(ports, { feature });
  /** @type {import("../../types/index.js").ApplyRuleResult} */
  const out = { added: [], warnings: found.warnings, couldNotWrite: false };
  if (!found.added.length) return out;
  const text = ports.fs.readText(file);
  const edited = appendToArray(text, ["commits", "items"], found.added.map((c) => ({ sha: c.short })));
  let ok = false;
  try { const back = JSON.parse(edited ?? ""); ok = back.commits.items.length === (feature.commits?.items?.length ?? 0) + found.added.length; } catch (_) { /* not valid: leave the file alone */ }
  if (!ok || edited === null) { out.couldNotWrite = true; out.pending = found.added; return out; }
  ports.fs.writeText(file, edited);
  ((/** @type {import("../../types/index.js").CommitsSpec} */ (feature.commits)).items ||= []).push(...found.added.map((c) => ({ sha: c.short })));
  out.added = found.added;
  return out;
}
