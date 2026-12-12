/**
 * What `mapo init` writes into the `ignore` list, found from the files git tracks: a list of rules, each a few patterns and a reason,
 * and a pattern is kept only when it matches something. Pure: a list of paths in, patterns with reasons and counts out.
 */
const { globToRegex } = require("./glob.cjs");

/** Tracked files matching these are, in most repositories, not the code of a feature. Each rule only fires if it matches something. */
const IGNORE_RULES = [
  {
    reason: "spec and design documents: a map cites them, they are not the feature's code",
    patterns: ["openspec/**", ".specify/**", ".kiro/**", "docs/adr/**", "doc/adr/**", "adr/**", "docs/rfcs/**", "rfcs/**"],
  },
  {
    reason: "Spec Kit feature folders",
    patterns: ["specs/**"],
    /** @param {string[]} files */
    only: (files) => files.some((f) => /^specs\/[^/]+\/(spec|plan|tasks)\.md$/.test(f)), // "specs/" alone could be anything
  },
  {
    reason: "lockfile: changes with every dependency update, says nothing about a feature",
    patterns: ["package-lock.json", "npm-shrinkwrap.json", "yarn.lock", "pnpm-lock.yaml", "bun.lockb", "composer.lock", "Gemfile.lock", "poetry.lock", "Pipfile.lock", "Cargo.lock", "go.sum", "packages.lock.json"].map((n) => `**/${n}`),
  },
  {
    reason: "generated or vendored, committed anyway",
    patterns: ["dist/**", "build/**", "out/**", "coverage/**", "vendor/**", "**/*.min.js", "**/*.min.css", "**/*.map", "**/__snapshots__/**", "**/*.snap"],
  },
  {
    reason: "may hold secrets: diffs of ignored files are never embedded in the page",
    patterns: ["**/.env", "**/.env.*", "**/*.pem", "**/*.key", "**/*.p12", "**/*.pfx", "**/id_rsa*", "**/id_ed25519*"],
    except: /\.(example|sample|template|dist)$/,
  },
];

/**
 * The ignore list for a repository: the data folder itself (when it lies inside the repository), then every rule whose pattern
 * matches at least one tracked file. [{ pattern, reason, count }]
 * @param {string[]} files
 * @param {{ dataDir?: string | null }} [options]
 * @returns {{ pattern: string, reason: string, count: number }[]}
 */
function detectIgnore(files, { dataDir } = {}) {
  const out = [];
  if (dataDir) out.push({ pattern: `${dataDir}/**`, reason: "the map's own files: not part of what a map describes", count: files.filter((f) => f.startsWith(dataDir + "/")).length });
  for (const rule of IGNORE_RULES) {
    if (rule.only && !rule.only(files)) continue;
    for (const pattern of rule.patterns) {
      const re = globToRegex(pattern);
      const count = files.filter((f) => re.test(f) && !(rule.except && rule.except.test(f))).length;
      if (count) out.push({ pattern, reason: rule.reason, count });
    }
  }
  return out;
}

module.exports = { IGNORE_RULES, detectIgnore };
