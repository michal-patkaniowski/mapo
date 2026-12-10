import { execFileSync } from "node:child_process";

const SEP = "\x1f";
const FMT = ["%H", "%h", "%aI", "%an", "%s"].join(SEP);

export function git(repo, args, { allowFail = false } = {}) {
  try {
    return execFileSync("git", ["-C", repo, ...args], {
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (e) {
    if (allowFail) return null;
    throw new Error(`git ${args.join(" ")} failed in ${repo}: ${(e.stderr || e.message).toString().trim()}`);
  }
}

export function resolveSha(repo, ref) {
  const out = git(repo, ["rev-parse", "--verify", `${ref}^{commit}`], { allowFail: true });
  return out ? out.trim() : null;
}

function parseHeader(line) {
  const [sha, short, date, author, ...rest] = line.split(SEP);
  return { sha, short, date, author, subject: rest.join(SEP) };
}

/** One commit with its changed files: [{ status: A|M|D, path, add, del }]. Renames are reported as D + A. */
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

/** Commits touching a file (newest first). */
export function fileHistory(repo, rev, path, limit) {
  const args = ["log", "--follow", `--format=${FMT}`, ...(limit ? ["-n", String(limit)] : []), rev, "--", path];
  const out = git(repo, args, { allowFail: true });
  return out ? out.split("\n").filter(Boolean).map(parseHeader) : [];
}

/** Commits that changed lines start..end of a file as of `rev` (git log -L, newest first). */
export function regionHistory(repo, rev, path, start, end, limit) {
  const args = ["log", `-L${start},${end}:${path}`, "-s", `--format=${FMT}`, ...(limit ? ["-n", String(limit)] : []), rev];
  const out = git(repo, args, { allowFail: true });
  return out ? out.split("\n").filter((l) => l.includes(SEP)).map(parseHeader) : [];
}

export function showFile(repo, rev, path) {
  return git(repo, ["show", `${rev}:${path}`], { allowFail: true });
}

export function remoteUrl(repo) {
  const out = git(repo, ["remote", "get-url", "origin"], { allowFail: true });
  return out ? out.trim() : null;
}
