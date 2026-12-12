import { embedPatch } from "../../core/derive.cjs";

/**
 * The commits listed in feature.json (and the ones the commit rule wrote there), read from git: info, message, whether pushed, and
 * the capped per-file diffs. Oldest first. A commit git cannot find is a warning, not a failure.
 * Returns { commits, warnings }.
 * @param {import("../../types/index.js").Ports} ports
 * @param {{ feature: import("../../types/index.js").Feature, settings: import("../../types/index.js").Settings, pushedOf: (sha: string) => boolean | null }} input
 * @returns {{ commits: import("../../types/index.js").FeatureCommit[], warnings: string[] }}
 */
export function readFeatureCommits(ports, { feature, settings, pushedOf }) {
  const { git, env } = ports;
  const repo = env.repo;
  /** @type {import("../../types/index.js").FeatureCommit[]} */
  const commits = [];
  /** @type {string[]} */
  const warnings = [];
  for (const item of feature.commits?.items ?? []) {
    const sha = git.resolveSha(repo, item.sha);
    if (!sha) { warnings.push(`commit ${item.sha} not found in ${repo}`); continue; }
    const info = git.commitInfo(repo, sha);
    commits.push({ ...info, note: item.note, body: git.commitBody(repo, sha), pushed: pushedOf(sha), patch: embedPatch(info, git.commitPatch(repo, sha), settings) });
  }
  commits.sort((a, b) => a.date.localeCompare(b.date));
  return { commits, warnings };
}
