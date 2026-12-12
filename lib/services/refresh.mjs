import path from "node:path";
import { walkRefs } from "../../core/refs.cjs";
import { settingsOf, linkTemplates, unmappedFiles } from "../../core/derive.cjs";
import { readFeatureCommits } from "./commit-set.mjs";
import { deriveComponents } from "./components.mjs";
import { resolveRef } from "./refs.mjs";
import { applyCommitRule } from "./commit-rule.mjs";

/**
 * Compute the derived layer for one feature: commits, per-component actual status + history,
 * files changed by the feature's commits that no component claims, and resolved spec references.
 * Needs the git repository; the result (derived.json) is committed so the viewer can be built without it.
 * The steps are in commit-set.mjs (the commits), components.mjs (each component) and core/derive.cjs (the rules); this puts them together.
 * @param {import("../../types/index.js").Ports} ports
 * @param {{ feature: import("../../types/index.js").Feature, featureDir: string }} input
 * @returns {import("../../types/index.js").Derived}
 */
export function refreshFeature(ports, { feature, featureDir }) {
  const { git, env } = ports;
  const repo = env.repo;
  const settings = settingsOf(env.config);
  const remote = git.remoteShas(repo); // null = no remote-tracking refs, pushed state unknown
  /** @param {string} sha */
  const pushedOf = (sha) => (remote ? remote.has(sha) : null);

  const head = git.resolveSha(repo, feature.commits?.head ?? "HEAD");
  if (!head) throw new Error(`Cannot resolve head commit in ${repo}`);

  const { commits, warnings: commitWarnings } = readFeatureCommits(ports, { feature, settings, pushedOf });
  const featureShas = new Set(commits.map((c) => c.sha));
  const { components, claimedPaths, warnings: componentWarnings } = deriveComponents(ports, { feature, head, commits, featureShas, settings, pushedOf });

  const warnings = [...commitWarnings, ...componentWarnings];
  /** @type {Record<string, import("../../types/index.js").RefResolution>} */
  const refs = {};
  const ctx = { repo, featureDir };
  for (const [key, ref] of walkRefs(feature)) {
    refs[key] = resolveRef(ports, ref, ctx);
    if (refs[key].status === "broken") warnings.push(`ref ${key} (${ref.doc}): ${refs[key].reason}`);
  }

  const remoteUrl = git.remoteUrl(repo);
  return {
    schemaVersion: "0.1",
    generatedAt: new Date().toISOString(),
    repo: { head, headShort: head.slice(0, 8), remote: remoteUrl, hasRemoteRefs: remote !== null, name: path.basename(repo), links: linkTemplates(remoteUrl, env.config.links) },
    commits,
    components,
    unmapped: unmappedFiles(commits, claimedPaths, settings.ignore),
    refs,
    warnings,
  };
}

/**
 * The refresh use case for one feature, as the command runs it: read feature.json, let its commit rule add commits (written back into
 * feature.json), compute the derived layer, write derived.json. Returns what happened; printing is the command's business.
 * @param {import("../../types/index.js").Ports} ports
 * @param {{ id: string }} input
 * @returns {{ derived: import("../../types/index.js").Derived, rule: import("../../types/index.js").ApplyRuleResult, paths: import("../../types/index.js").FeaturePaths }}
 */
export function refresh(ports, { id }) {
  const p = ports.featurePaths(id);
  const feature = ports.fs.readJson(p.feature);
  const rule = applyCommitRule(ports, { feature, file: p.feature });
  const derived = refreshFeature(ports, { feature, featureDir: p.dir });
  ports.fs.writeJson(p.derived, derived);
  return { derived, rule, paths: p };
}
