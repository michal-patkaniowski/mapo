import path from "node:path";
import { detectIgnore } from "../../core/ignore.cjs";
import { toPosix } from "../../core/text.cjs";

/**
 * What `mapo init` knows about a repository, and what it writes. The ignore rules are pure and live in core/ignore.cjs (a list of
 * tracked files in, a list of patterns with reasons out); planInit reads the repository and decides; applyInit is the only part that writes.
 */

/**
 * @param {import("../../types/index.js").Ports} ports
 * @param {string} repo
 * @param {string[]} args
 * @returns {string | null}
 */
const gitOut = (ports, repo, args) => { const o = ports.git.git(repo, args, { allowFail: true }); return o === null ? null : o.trim(); };

/**
 * A path with symbolic links and Windows short names (RUNNER~1) resolved, for comparing two paths that may spell the same place
 * differently. The folder may not exist yet: the part that does is resolved and the rest kept as written.
 * @param {import("../../types/index.js").Ports} ports
 * @param {string} p
 * @returns {string}
 */
export function realish(ports, p) {
  let head = path.resolve(p), rest = "";
  while (!ports.fs.exists(head)) { const up = path.dirname(head); if (up === head) return path.resolve(p); rest = path.join(path.basename(head), rest); head = up; }
  return path.join(ports.fs.realPath(head), rest);
}

/**
 * The top of the git repository a folder is in (the folder may not exist yet: the nearest one that does is asked), or null.
 * @param {import("../../types/index.js").Ports} ports
 * @param {string} folder
 * @returns {string | null}
 */
function ownRepository(ports, folder) {
  let at = folder;
  while (!ports.fs.exists(at)) { const up = path.dirname(at); if (up === at) return null; at = up; }
  const top = gitOut(ports, at, ["rev-parse", "--show-toplevel"]);
  return top ? realish(ports, top) : null;
}

/**
 * The branch a feature branch is compared with: origin's default, else a local main or master; null when there is none.
 * @param {import("../../types/index.js").Ports} ports
 * @param {string} repo
 * @returns {string | null}
 */
export function defaultBranch(ports, repo) {
  const remote = gitOut(ports, repo, ["symbolic-ref", "--short", "refs/remotes/origin/HEAD"]);
  /** @param {string} b */
  const local = (b) => gitOut(ports, repo, ["rev-parse", "--verify", "--quiet", `refs/heads/${b}`]) !== null;
  if (remote) { const name = remote.replace(/^origin\//, ""); return local(name) ? name : remote; }
  for (const b of ["main", "master"]) if (local(b)) return b;
  return null;
}

/**
 * @param {string} id
 * @returns {string}
 */
const titleOf = (id) => id.replace(/[-_]+/g, " ").replace(/^./, (c) => c.toUpperCase());
export const FEATURE_ID = /^[a-z0-9][a-z0-9-_]*$/;

/**
 * Everything init will do, decided but not done: { top, config, files: [{ path, text, exists }], appendLines: [{ file, line, present }],
 * ignore: detected, missing: ignore patterns an existing config lacks, branch, notes }.
 * mode "shared" (default) keeps the data folder's results out of the repository's git status by ignoring dist/ in .gitignore;
 * mode "private" keeps the whole data folder out of git in .git/info/exclude and touches no file of the repository.
 * @param {import("../../types/index.js").Ports} ports
 * @param {{ featureId?: string, mode?: "shared" | "private" }} input
 * @returns {import("../../types/index.js").InitPlan}
 */
export function planInit(ports, { featureId, mode = "shared" }) {
  const env = ports.env;
  const top = gitOut(ports, env.repo, ["rev-parse", "--show-toplevel"]);
  if (!top) throw new Error(`${env.repo} is not inside a git repository (run mapo from the repository, or pass --repo)`);
  const topDir = realish(ports, top);
  const dataFolder = realish(ports, env.dir); // git and the operating system can spell the same folder differently
  const files = (gitOut(ports, topDir, ["ls-files"]) ?? "").split("\n").filter(Boolean);

  const rel = toPosix(path.relative(topDir, dataFolder));
  const inside = rel === "" ? false : !rel.startsWith("..") && !path.isAbsolute(rel);
  const dataDir = inside ? rel : null;
  const detected = detectIgnore(files, { dataDir });

  const configFile = path.join(env.dir, "config.json");
  const exists = ports.fs.exists(configFile);
  const repoRel = toPosix(path.relative(dataFolder, topDir)) || ".";
  const config = { repo: repoRel, ignore: detected.map((d) => d.pattern) };
  const haveIgnore = new Set(exists && Array.isArray(env.config.ignore) ? env.config.ignore : []);
  const missing = exists ? detected.filter((d) => !haveIgnore.has(d.pattern)) : [];

  /** @type {import("../../types/index.js").InitPlan} */
  const plan = { top: topDir, dataDir, config, ignore: detected, missing, files: [], appendLines: [], notes: [], branch: null };
  plan.files.push({ path: configFile, text: JSON.stringify(config, null, 2) + "\n", exists });

  if (featureId) {
    if (!FEATURE_ID.test(featureId)) throw new Error(`"${featureId}" is not a usable feature id (lower-case letters, digits, - and _, starting with a letter or digit)`);
    const base = defaultBranch(ports, topDir), current = gitOut(ports, topDir, ["branch", "--show-current"]);
    plan.branch = { base, current };
    /** @type {import("../../types/index.js").Feature} */
    const feature = { schemaVersion: "0.1", id: featureId, title: titleOf(featureId), summary: "", status: "design" };
    const specRoot = `openspec/changes/${featureId}`;
    if (ports.fs.exists(path.join(topDir, specRoot))) feature.spec = { tool: "openspec", root: specRoot };
    feature.commits = base && current && current !== base ? { rule: { range: `${base}..HEAD` }, items: [] } : { items: [] };
    feature.groups = []; feature.components = []; feature.edges = [];
    const file = path.join(env.dir, "features", featureId, "feature.json");
    plan.files.push({ path: file, text: JSON.stringify(feature, null, 2) + "\n", exists: ports.fs.exists(file) });
  }

  if (dataDir) {
    const target = mode === "private"
      ? { file: path.resolve(topDir, gitOut(ports, topDir, ["rev-parse", "--git-path", "info/exclude"]) ?? ".git/info/exclude"), line: `${dataDir}/` }
      : { file: path.join(topDir, ".gitignore"), line: `${dataDir}/dist/` };
    const text = ports.fs.exists(target.file) ? ports.fs.readText(target.file) : "";
    // the line itself, or any spelling of it or of something wider that already covers it (`.mapo/`, `**/.mapo/dist/`)
    const d = dataDir;
    const covers = new Set([...(mode === "private" ? [] : [`${d}/dist/`, `${d}/dist`]), `${d}/`, d].flatMap((x) => [x, "/" + x, "**/" + x]));
    plan.appendLines.push({ ...target, present: text.split(/\r?\n/).some((l) => covers.has(l.trim())) });
  } else {
    const mapsTop = mode === "shared" ? ownRepository(ports, dataFolder) : null;
    if (mapsTop && mapsTop !== topDir) {
      // a maps repository beside the code: the built page stays out of it, and config.repo says where the code is
      const file = path.join(env.dir, ".gitignore");
      const text = ports.fs.exists(file) ? ports.fs.readText(file) : "";
      plan.appendLines.push({ file, line: "dist/", present: text.split(/\r?\n/).some((l) => ["dist/", "dist", "/dist/", "/dist", "**/dist/"].includes(l.trim())) });
      plan.notes.push(`The data folder is in a repository of its own (${mapsTop}), apart from the code: dist/ is ignored there, and config.json says where the code is. Run \`mapo open\` to read a checkout, \`mapo sync\` to share your thread file.`);
    } else plan.notes.push("The data folder is outside the repository, so nothing needs to be ignored in git.");
  }
  return plan;
}

/**
 * Writes what planInit decided. Never overwrites a file that exists. Returns the lines to tell the user.
 * @param {import("../../types/index.js").Ports} ports
 * @param {import("../../types/index.js").InitPlan} plan
 * @param {{ dryRun?: boolean }} [options]
 * @returns {string[]}
 */
export function applyInit(ports, plan, { dryRun = false } = {}) {
  /** @type {string[]} */
  const said = [];
  const cwd = ports.env.cwd;
  for (const f of plan.files) {
    const shown = toPosix(path.relative(cwd, f.path)) || f.path;
    if (f.exists) { said.push(`kept     ${shown} (already there)`); continue; }
    if (!dryRun) ports.fs.writeText(f.path, f.text);
    said.push(`${dryRun ? "would write" : "wrote   "} ${shown}`);
  }
  if (!dryRun) ports.fs.mkdirp(path.join(path.dirname(plan.files[0].path), "features"));
  for (const a of plan.appendLines) {
    const shown = toPosix(path.relative(cwd, a.file)) || a.file;
    if (a.present) { said.push(`kept     ${shown} (already has ${a.line})`); continue; }
    if (!dryRun) {
      const old = ports.fs.exists(a.file) ? ports.fs.readText(a.file) : "";
      ports.fs.writeText(a.file, old + (old && !old.endsWith("\n") ? "\n" : "") + a.line + "\n");
    }
    said.push(`${dryRun ? "would add " : "added   "} ${a.line} to ${shown}`);
  }
  return said;
}
