import { execFileSync } from "node:child_process";
import { parseBlame, parseLogPatches, splitPatchByFile } from "../../core/diff.cjs";

const SEP = "\x1f";
const FMT = ["%H", "%h", "%aI", "%an", "%s"].join(SEP);

/**
 * Runs git in a repository and returns what it printed. Fails with git's own message, unless allowFail: then null.
 * @overload
 * @param {string} repo
 * @param {string[]} args
 * @param {{ allowFail: true }} options
 * @returns {string | null}
 */
/**
 * @overload
 * @param {string} repo
 * @param {string[]} args
 * @param {{ allowFail?: false }} [options]
 * @returns {string}
 */
/**
 * @param {string} repo
 * @param {string[]} args
 * @param {{ allowFail?: boolean }} [options]
 * @returns {string | null}
 */
export function git(repo, args, { allowFail = false } = {}) {
  const tracing = !!process.env.MAPO_TRACE; // read at each call: --trace sets it after this file has loaded
  const started = tracing ? performance.now() : 0;
  /** @type {string | null} */
  let out = null;
  try {
    out = execFileSync("git", ["-C", repo, ...args], {
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
    });
    return out;
  } catch (e) {
    if (allowFail) return null;
    throw new Error(`git ${args.join(" ")} failed in ${repo}: ${String(/** @type {Error & { stderr?: Buffer | string }} */ (e).stderr || /** @type {Error} */ (e).message).trim()}`);
  } finally {
    if (tracing) record(args, performance.now() - started, out ? out.length : 0);
  }
}

// ── --trace (MAPO_TRACE=1): every git call with its time and the size of its answer, and at the end the slowest ones, to see where a slow run goes ──
/** @type {{ args: string, ms: number, bytes: number }[]} */
const calls = [];
/**
 * @param {string[]} args
 * @param {number} ms
 * @param {number} bytes
 */
function record(args, ms, bytes) {
  if (!calls.length) process.on("exit", summary);
  const text = args.join(" ").replace(/--format=S+/, "--format=…");
  calls.push({ args: text, ms, bytes });
  console.error(`  [git #${calls.length}] ${(ms / 1000).toFixed(2)}s ${(bytes / 1024).toFixed(0)} KB  ${text.length > 150 ? text.slice(0, 149) + "…" : text}`);
}
function summary() {
  const total = calls.reduce((n, c) => n + c.ms, 0);
  console.error(`  [trace] ${calls.length} git calls, ${(total / 1000).toFixed(1)}s in git; the slowest:`);
  for (const c of [...calls].sort((a, b) => b.ms - a.ms).slice(0, 8)) console.error(`    ${(c.ms / 1000).toFixed(2)}s ${(c.bytes / 1024).toFixed(0)} KB  ${c.args.slice(0, 140)}`);
}

/**
 * @param {string} repo
 * @param {string} ref
 * @returns {string | null}
 */
export function resolveSha(repo, ref) {
  const out = git(repo, ["rev-parse", "--verify", `${ref}^{commit}`], { allowFail: true });
  return out ? out.trim() : null;
}

/**
 * @param {string} line
 * @returns {import("../../types/index.js").CommitHeader}
 */
function parseHeader(line) {
  const [sha, short, date, author, ...rest] = line.split(SEP);
  return { sha, short, date, author, subject: rest.join(SEP) };
}

/**
 * One commit with its changed files: [{ status: A|M|D, path, add, del }]. Renames are reported as D + A.
 * @param {string} repo
 * @param {string} sha
 * @returns {import("../../types/index.js").CommitInfo}
 */
export function commitInfo(repo, sha) {
  const head = git(repo, ["show", "-s", `--format=${FMT}`, sha]).trim();
  const info = parseHeader(head);
  const files = new Map();
  const ns = git(repo, ["show", "--no-renames", "--format=", "--name-status", sha]);
  for (const l of ns.split("\n")) {
    const m = l.match(/^([AMDTU])\t(.+)$/);
    if (m) files.set(m[2], { status: m[1] === "T" ? "M" : m[1], path: m[2], add: 0, del: 0 });
  }
  const num = git(repo, ["show", "--no-renames", "--format=", "--numstat", sha]);
  for (const l of num.split("\n")) {
    const m = l.match(/^(\d+|-)\t(\d+|-)\t(.+)$/);
    if (m && files.has(m[3])) {
      files.get(m[3]).add = m[1] === "-" ? 0 : +m[1];
      files.get(m[3]).del = m[2] === "-" ? 0 : +m[2];
    }
  }
  return { ...info, files: [...files.values()] };
}

/**
 * Commits touching a file (newest first).
 * @param {string} repo
 * @param {string} rev
 * @param {string} path
 * @param {number} [limit]
 * @returns {import("../../types/index.js").HistoryEntry[]}
 */
export function fileHistory(repo, rev, path, limit) {
  const args = ["log", "--follow", `--format=${FMT}`, ...(limit ? ["-n", String(limit)] : []), rev, "--", path];
  const out = git(repo, args, { allowFail: true });
  return out ? out.split("\n").filter(Boolean).map(parseHeader) : [];
}

/**
 * Commits that changed lines start..end of a file as of `rev` (git log -L, newest first).
 * @param {string} repo
 * @param {string} rev
 * @param {string} path
 * @param {number} start
 * @param {number} end
 * @param {number} [limit]
 * @returns {import("../../types/index.js").HistoryEntry[]}
 */
export function regionHistory(repo, rev, path, start, end, limit) {
  const args = ["log", `-L${start},${end}:${path}`, "-s", `--format=${FMT}`, ...(limit ? ["-n", String(limit)] : []), rev];
  const out = git(repo, args, { allowFail: true });
  return out ? out.split("\n").filter((l) => l.includes(SEP)).map(parseHeader) : [];
}

/**
 * @param {string} repo
 * @param {string} rev
 * @param {string} path
 * @returns {string | null}
 */
export function showFile(repo, rev, path) {
  return git(repo, ["show", `${rev}:${path}`], { allowFail: true });
}

/**
 * @param {string} repo
 * @returns {string | null}
 */
export function remoteUrl(repo) {
  const out = git(repo, ["remote", "get-url", "origin"], { allowFail: true });
  return out ? out.trim() : null;
}

/**
 * Full commit message body (without the subject line).
 * @param {string} repo
 * @param {string} sha
 * @returns {string}
 */
export function commitBody(repo, sha) {
  const out = git(repo, ["show", "-s", "--format=%b", sha], { allowFail: true });
  return out ? out.trim() : "";
}

/**
 * Per-file diffs of one commit: [{ path, add, del, diff }].
 * @param {string} repo
 * @param {string} sha
 * @returns {import("../../types/index.js").FilePatch[]}
 */
export function commitPatch(repo, sha) {
  return splitPatchByFile(git(repo, ["show", "--no-renames", "--format=", "-U3", sha]));
}

/**
 * Newest-first history of a file or of a line range, each entry carrying the diff scoped to that
 * file/range (what happened to *this* thing, not the whole commit).
 * @param {string} repo
 * @param {string} rev
 * @param {string} path
 * @param {import("../../types/index.js").Region | null} region
 * @param {number} limit
 * @returns {import("../../types/index.js").HistoryEntry[]}
 */
export function historyWithDiff(repo, rev, path, region, limit) {
  const args = region
    ? ["log", `-L${region.start},${region.end}:${path}`, "-p", `--format=%x1e${FMT}`, "-n", String(limit), rev]
    : ["log", "--follow", "-p", "-U3", `--format=%x1e${FMT}`, "-n", String(limit), rev, "--", path];
  const out = git(repo, args, { allowFail: true });
  return out ? parseLogPatches(out).map((r) => ({ ...parseHeader(r.header), diff: r.diff })) : [];
}

/**
 * One sha per line of path[start..end] as of rev, in order.
 * @param {string} repo
 * @param {string} rev
 * @param {string} path
 * @param {number} start
 * @param {number} end
 * @returns {import("../../types/index.js").BlameLine[]}
 */
export function blameLines(repo, rev, path, start, end) {
  const out = git(repo, ["blame", "--porcelain", `-L${start},${end}`, rev, "--", path], { allowFail: true });
  return out ? parseBlame(out) : [];
}

/**
 * Header fields of a single commit (cheap, for blame attribution).
 * @param {string} repo
 * @param {string} sha
 * @returns {import("../../types/index.js").CommitHeader}
 */
export function commitHeader(repo, sha) {
  return parseHeader(git(repo, ["show", "-s", `--format=${FMT}`, sha]).trim());
}

/**
 * Set of commits reachable from any remote-tracking ref, or null when the repository has no
 * remote-tracking refs (pushed state unknown).
 * @param {string} repo
 * @returns {Set<string> | null}
 */
export function remoteShas(repo) {
  const refs = git(repo, ["for-each-ref", "--format=%(refname)", "refs/remotes"], { allowFail: true });
  if (!refs || !refs.trim()) return null;
  const out = git(repo, ["rev-list", "--remotes"], { allowFail: true });
  return new Set((out || "").split("\n").filter(Boolean));
}

/**
 * Commits in a revision range (or, with no range, reachable from `rev`), oldest first, merges left out: [{ sha, short, subject }].
 * `limit` keeps the newest N. Returns null when git cannot read the range (a branch that does not exist, say).
 * @param {string} repo
 * @param {{ range?: string, rev?: string, limit?: number }} [options]
 * @returns {{ sha: string, short: string, subject: string }[] | null}
 */
export function commitLog(repo, { range, rev = "HEAD", limit } = {}) {
  const args = ["log", "--reverse", "--no-merges", `--format=%H${SEP}%h${SEP}%s`];
  if (limit) args.push("-n", String(limit));
  args.push(range || rev, "--");
  const out = git(repo, args, { allowFail: true });
  if (out === null) return null;
  return out.split("\n").filter(Boolean).map((l) => { const [sha, short, ...s] = l.split(SEP); return { sha, short, subject: s.join(SEP) }; });
}
