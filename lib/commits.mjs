import { commitInfo, commitLog, resolveSha } from "./adapters/git.mjs";
import { globToRegex } from "../core/glob.cjs";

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
 */
export function resolveCommitRule({ feature, env }) {
  const rule = feature.commits?.rule;
  const out = { added: [], warnings: [] };
  if (!rule) return out;
  const repo = env.repo;
  const warn = (m) => out.warnings.push(`commits.rule: ${m}`);

  let re = null;
  if (rule.match !== undefined) {
    try { re = new RegExp(rule.match); } catch (e) { warn(`match is not a valid regular expression (${e.message})`); return out; }
  }
  if (!rule.range && re === null) { warn('needs a "range" or a "match"'); return out; }

  const head = resolveSha(repo, feature.commits.head ?? "HEAD");
  if (!head) { warn("cannot resolve the head commit"); return out; }
  const log = commitLog(repo, rule.range ? { range: rule.range } : { rev: head, limit: SEARCH_DEPTH });
  if (log === null) { warn(`git cannot read the range "${rule.range}"`); return out; }

  const have = new Set();
  for (const item of feature.commits.items ?? []) { const s = resolveSha(repo, item.sha); if (s) have.add(s); }
  const excluded = (rule.exclude ?? []).map((x) => resolveSha(repo, x) ?? String(x));
  const ignore = (env.config.ignore ?? []).map(globToRegex);

  const picked = [];
  for (const c of log) {
    if (have.has(c.sha) || excluded.some((x) => c.sha.startsWith(x))) continue;
    if (re && !re.test(c.subject)) continue;
    const files = commitInfo(repo, c.sha).files;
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
