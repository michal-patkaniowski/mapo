import fs from "node:fs";
import path from "node:path";
import { git } from "./adapters/git.mjs";
import { globToRegex } from "../core/glob.cjs";
import { toPosix } from "../core/text.cjs";

/**
 * What `mapo init` knows about a repository, and what it writes. detectIgnore is pure (a list of tracked files in, a list of
 * patterns with reasons out); planInit reads the repository and decides; applyInit is the only part that writes.
 */

/** Tracked files matching these are, in most repositories, not the code of a feature. Each rule only fires if it matches something. */
const IGNORE_RULES = [
  {
    reason: "spec and design documents: a map cites them, they are not the feature's code",
    patterns: ["openspec/**", ".specify/**", ".kiro/**", "docs/adr/**", "doc/adr/**", "adr/**", "docs/rfcs/**", "rfcs/**"],
  },
  {
    reason: "Spec Kit feature folders",
    patterns: ["specs/**"],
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
 */
export function detectIgnore(files, { dataDir } = {}) {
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

const gitOut = (repo, args) => { const o = git(repo, args, { allowFail: true }); return o === null ? null : o.trim(); };

/**
 * A path with symbolic links and Windows short names (RUNNER~1) resolved, for comparing two paths that may spell the same place
 * differently. The folder may not exist yet: the part that does is resolved and the rest kept as written.
 */
export function realish(p) {
  let head = path.resolve(p), rest = "";
  while (!fs.existsSync(head)) { const up = path.dirname(head); if (up === head) return path.resolve(p); rest = path.join(path.basename(head), rest); head = up; }
  return path.join(fs.realpathSync.native(head), rest);
}

/** The branch a feature branch is compared with: origin's default, else a local main or master; null when there is none. */
export function defaultBranch(repo) {
  const remote = gitOut(repo, ["symbolic-ref", "--short", "refs/remotes/origin/HEAD"]);
  const local = (b) => gitOut(repo, ["rev-parse", "--verify", "--quiet", `refs/heads/${b}`]) !== null;
  if (remote) { const name = remote.replace(/^origin\//, ""); return local(name) ? name : remote; }
  for (const b of ["main", "master"]) if (local(b)) return b;
  return null;
}

const titleOf = (id) => id.replace(/[-_]+/g, " ").replace(/^./, (c) => c.toUpperCase());
export const FEATURE_ID = /^[a-z0-9][a-z0-9-_]*$/;

/**
 * Everything init will do, decided but not done: { top, config, files: [{ path, text, exists }], appendLines: [{ file, line, present }],
 * ignore: detected, missing: ignore patterns an existing config lacks, branch, notes }.
 * mode "shared" (default) keeps the data folder's results out of the repository's git status by ignoring dist/ in .gitignore;
 * mode "private" keeps the whole data folder out of git in .git/info/exclude and touches no file of the repository.
 */
export function planInit({ env, featureId, mode = "shared" }) {
  const top = gitOut(env.repo, ["rev-parse", "--show-toplevel"]);
  if (!top) throw new Error(`${env.repo} is not inside a git repository (run mapo from the repository, or pass --repo)`);
  const topDir = realish(top);
  const dataFolder = realish(env.dir); // git and the operating system can spell the same folder differently
  const files = (gitOut(topDir, ["ls-files"]) ?? "").split("\n").filter(Boolean);

  const rel = toPosix(path.relative(topDir, dataFolder));
  const inside = rel === "" ? false : !rel.startsWith("..") && !path.isAbsolute(rel);
  const dataDir = inside ? rel : null;
  const detected = detectIgnore(files, { dataDir });

  const configFile = path.join(env.dir, "config.json");
  const exists = fs.existsSync(configFile);
  const repoRel = toPosix(path.relative(dataFolder, topDir)) || ".";
  const config = { repo: repoRel, ignore: detected.map((d) => d.pattern) };
  const haveIgnore = new Set(exists && Array.isArray(env.config.ignore) ? env.config.ignore : []);
  const missing = exists ? detected.filter((d) => !haveIgnore.has(d.pattern)) : [];

  const plan = { top: topDir, dataDir, config, ignore: detected, missing, files: [], appendLines: [], notes: [], branch: null };
  plan.files.push({ path: configFile, text: JSON.stringify(config, null, 2) + "\n", exists });

  if (featureId) {
    if (!FEATURE_ID.test(featureId)) throw new Error(`"${featureId}" is not a usable feature id (lower-case letters, digits, - and _, starting with a letter or digit)`);
    const base = defaultBranch(topDir), current = gitOut(topDir, ["branch", "--show-current"]);
    plan.branch = { base, current };
    const feature = { schemaVersion: "0.1", id: featureId, title: titleOf(featureId), summary: "", status: "design" };
    const specRoot = `openspec/changes/${featureId}`;
    if (fs.existsSync(path.join(topDir, specRoot))) feature.spec = { tool: "openspec", root: specRoot };
    feature.commits = base && current && current !== base ? { rule: { range: `${base}..HEAD` }, items: [] } : { items: [] };
    feature.groups = []; feature.components = []; feature.edges = [];
    const file = path.join(env.dir, "features", featureId, "feature.json");
    plan.files.push({ path: file, text: JSON.stringify(feature, null, 2) + "\n", exists: fs.existsSync(file) });
  }

  if (dataDir) {
    const target = mode === "private"
      ? { file: path.resolve(topDir, gitOut(topDir, ["rev-parse", "--git-path", "info/exclude"]) ?? ".git/info/exclude"), line: `${dataDir}/` }
      : { file: path.join(topDir, ".gitignore"), line: `${dataDir}/dist/` };
    const text = fs.existsSync(target.file) ? fs.readFileSync(target.file, "utf8") : "";
    // the line itself, or any spelling of it or of something wider that already covers it (`.mapo/`, `**/.mapo/dist/`)
    const d = dataDir;
    const covers = new Set([...(mode === "private" ? [] : [`${d}/dist/`, `${d}/dist`]), `${d}/`, d].flatMap((x) => [x, "/" + x, "**/" + x]));
    plan.appendLines.push({ ...target, present: text.split(/\r?\n/).some((l) => covers.has(l.trim())) });
  } else {
    plan.notes.push("The data folder is outside the repository, so nothing needs to be ignored in git.");
  }
  return plan;
}

/** Writes what planInit decided. Never overwrites a file that exists. Returns the lines to tell the user. */
export function applyInit(plan, { dryRun = false } = {}) {
  const said = [];
  for (const f of plan.files) {
    const shown = toPosix(path.relative(process.cwd(), f.path)) || f.path;
    if (f.exists) { said.push(`kept     ${shown} (already there)`); continue; }
    if (!dryRun) { fs.mkdirSync(path.dirname(f.path), { recursive: true }); fs.writeFileSync(f.path, f.text, "utf8"); }
    said.push(`${dryRun ? "would write" : "wrote   "} ${shown}`);
  }
  if (!dryRun) fs.mkdirSync(path.join(path.dirname(plan.files[0].path), "features"), { recursive: true });
  for (const a of plan.appendLines) {
    const shown = toPosix(path.relative(process.cwd(), a.file)) || a.file;
    if (a.present) { said.push(`kept     ${shown} (already has ${a.line})`); continue; }
    if (!dryRun) {
      fs.mkdirSync(path.dirname(a.file), { recursive: true });
      const old = fs.existsSync(a.file) ? fs.readFileSync(a.file, "utf8") : "";
      fs.writeFileSync(a.file, old + (old && !old.endsWith("\n") ? "\n" : "") + a.line + "\n", "utf8");
    }
    said.push(`${dryRun ? "would add " : "added   "} ${a.line} to ${shown}`);
  }
  return said;
}
