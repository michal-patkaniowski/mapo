// `mapo sync`: shares the reader's own work through git: their thread file and the map itself, and nothing else. In the data folder's repository (the
// maps repository) it commits `threads/<author>.json` of each feature, and the feature's own `feature.json` and `derived.json` (a map the reader or their
// Claude changed, or a refresh), each kind in a commit of its own; pulls what others pushed (rebase: a thread file has one author, so there is nothing to
// merge); and pushes. It refuses when any other file is changed, so what is not the map is never swept into a sync.
import path from "node:path";
import { slug } from "../../core/annotations.cjs";
import { toPosix } from "../../core/text.cjs";
import { realish } from "./init.mjs";

/**
 * The files `git status` says are changed, relative to the repository's top (porcelain paths are).
 * @param {string} out  `git status --porcelain -z --untracked-files=all`
 * @returns {string[]}
 */
export function changedFiles(out) {
  const parts = out.split("\0").filter(Boolean);
  /** @type {string[]} */
  const files = [];
  for (let i = 0; i < parts.length; i++) {
    files.push(parts[i].slice(3));
    if (parts[i][0] === "R" || parts[i][0] === "C") i++; // a rename lists the old name after the new one
  }
  return files;
}

/** What git is told to ignore for the reader's private thread files: in this clone only (.git/info/exclude), so no tracked file changes and nothing is there for a sync to refuse. */
const PRIVATE_LINE = "**/threads/*.private.json";

/**
 * Makes git ignore `threads/*.private.json` in the repository the data folder is in, once. A private file is the reader's own and never leaves the machine.
 * @param {import("../../types/index.js").Ports} ports
 * @returns {boolean} whether the data folder is in a git repository (and so the line is there)
 */
export function ensurePrivateIgnored(ports) {
  const dir = ports.env.dir;
  const out = ports.git.git(dir, ["rev-parse", "--git-path", "info/exclude"], { allowFail: true })?.trim();
  if (!out) return false;
  const file = path.resolve(dir, out);
  const text = ports.fs.exists(file) ? ports.fs.readText(file) : "";
  if (text.split(/\r?\n/).includes(PRIVATE_LINE)) return true;
  ports.fs.mkdirp(path.dirname(file));
  ports.fs.writeText(file, `${text}${text && !text.endsWith("\n") ? "\n" : ""}# Mapo: a reader's private conversations, never shared\n${PRIVATE_LINE}\n`);
  return true;
}

/** The files that are a map itself, for one feature: what the reader's Claude edits and what `mapo refresh` writes. @param {import("../../types/index.js").Ports} ports @param {string} id @returns {string[]} */
const mapFilesOf = (ports, id) => { const p = ports.featurePaths(id); return [p.feature, p.derived]; };

/**
 * Whether the page can offer Sync, and whether the reader has something to share: their thread file or the map is changed or new, or a commit is not pushed.
 * @param {import("../../types/index.js").Ports} ports
 * @param {{ id: string, author: string }} input
 * @returns {{ available: boolean, pending: boolean }}
 */
export function syncState(ports, { id, author }) {
  const dir = ports.env.dir;
  if (!ports.git.git(dir, ["rev-parse", "--show-toplevel"], { allowFail: true })?.trim()) return { available: false, pending: false };
  const file = path.join(ports.featurePaths(id).threads, `${slug(author)}.json`);
  const dirty = !!(ports.git.git(dir, ["status", "--porcelain", "--untracked-files=all", "--", file, ...mapFilesOf(ports, id)], { allowFail: true }) ?? "").trim();
  const ahead = Number((ports.git.git(dir, ["rev-list", "--count", "@{u}..HEAD"], { allowFail: true }) ?? "0").trim()) || 0;
  return { available: true, pending: dirty || ahead > 0 };
}

/**
 * @param {import("../../types/index.js").Ports} ports
 * @param {{ ids: string[], author: string }} input  the features, and the name the reader writes under (the file is `threads/<slug of the name>.json`)
 * @returns {string[]}  what was done, a line each
 */
export function syncThreads(ports, { ids, author }) {
  const dir = ports.env.dir;
  const gitTop = ports.git.git(dir, ["rev-parse", "--show-toplevel"], { allowFail: true })?.trim();
  if (!gitTop) throw new Error(`${dir} is not inside a git repository: sync shares the thread files through git, so the data folder has to be in one`);
  const top = realish(ports, gitTop);
  ensurePrivateIgnored(ports);
  /** @param {string[]} args @param {{ allowFail?: false }} [o] @returns {string} */
  const g = (args, o) => ports.git.git(top, args, o);
  /** @param {string[]} args @returns {string | null} */
  const gTry = (args) => ports.git.git(top, args, { allowFail: true });
  /** @param {string} p */
  const rel = (p) => toPosix(path.relative(top, realish(ports, p)));

  const mine = ids.map((id) => rel(path.join(ports.featurePaths(id).threads, `${slug(author)}.json`)));
  const maps = ids.flatMap((id) => mapFilesOf(ports, id).map(rel));
  const changed = changedFiles(g(["status", "--porcelain", "-z", "--untracked-files=all"]));
  const others = changed.filter((f) => !mine.includes(f) && !maps.includes(f) && !/(^|\/)threads\/[^/]+\.private\.json$/.test(f));   // a private file is never swept in, and never in the way
  if (others.length) {
    const shown = others.slice(0, 8).map((f) => `  ${f}`).join("\n") + (others.length > 8 ? `\n  … and ${others.length - 8} more` : "");
    const hint = others.some((f) => /(^|\/)dist\//.test(f)) ? "\nThe built page is not meant to be committed: run mapo init, which puts dist/ in the data folder's .gitignore." : "";
    throw new Error(`sync shares your own thread file (${mine.map((f) => path.posix.basename(f)).join(", ") || `${slug(author)}.json`}) and the map (feature.json, derived.json), and these are changed too:\n${shown}\nCommit or put them away first (a thread file of another name is somebody else's: --author "<their name>" syncs that one).${hint}`);
  }

  /** @type {string[]} */
  const said = [];
  const mapToCommit = maps.filter((f) => changed.includes(f));
  if (mapToCommit.length) {
    const named = ids.filter((id) => mapFilesOf(ports, id).map(rel).some((f) => mapToCommit.includes(f)));
    g(["add", "--", ...mapToCommit]);
    g(["commit", "-m", `map: ${named.join(", ")}`, "--", ...mapToCommit]);
    said.push(`committed the map: ${mapToCommit.join(", ")}`);
  }
  const toCommit = mine.filter((f) => changed.includes(f));
  if (toCommit.length) {
    g(["add", "--", ...toCommit]);
    g(["commit", "-m", `threads: ${author}`, "--", ...toCommit]);
    said.push(`committed ${toCommit.join(", ")}`);
  } else if (!mapToCommit.length) said.push(`nothing of yours to commit (${mine.join(", ") || "no feature"})`);

  const remotes = (g(["remote"]) ?? "").trim();
  if (!remotes) return [...said, "no remote in this repository: committed here only"];
  const upstream = gTry(["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"])?.trim();
  if (!upstream) {
    const branch = (gTry(["branch", "--show-current"]) ?? "").trim() || "HEAD";
    return [...said, `this branch has no upstream: nothing pulled or pushed (git push -u ${remotes.split("\n")[0]} ${branch}, once)`];
  }

  const before = gTry(["rev-parse", "@{u}"])?.trim();
  try {
    g(["pull", "--rebase"]);
  } catch (e) {
    gTry(["rebase", "--abort"]);
    throw new Error(`${/** @type {Error} */ (e).message}\nThe rebase was undone; your commit is still here, and nothing was pushed.`);
  }
  const after = gTry(["rev-parse", "@{u}"])?.trim();
  if (before && after && before !== after) {
    const files = (gTry(["diff", "--name-only", before, after]) ?? "").split("\n").filter((f) => /(^|\/)threads\/[^/]+\.json$/.test(f));
    said.push(`pulled ${(gTry(["rev-list", "--count", `${before}..${after}`]) ?? "").trim() || "some"} commit(s)${files.length ? `, thread files: ${files.join(", ")}` : ""}`);
  } else said.push("nothing new to pull");

  const ahead = Number((gTry(["rev-list", "--count", "@{u}..HEAD"]) ?? "0").trim());
  if (ahead > 0) { g(["push"]); said.push(`pushed ${ahead} commit(s) to ${upstream}`); } else said.push("nothing to push");
  return said;
}
