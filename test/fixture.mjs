// One small, fixed repository and a map of it, shared by the golden test and the browser tests: fixed names and dates, so its commit ids
// are the same on every machine. fixture() builds it in a temporary folder and returns the repository's path; the map is in
// <repo>/.mapo (config.json and features/fx/feature.json), the feature is FEATURE.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

let tick = 0;
/**
 * @param {string} cwd
 * @param {...string} args
 * @returns {string}
 */
function git(cwd, ...args) {
  const when = `2020-01-${String(10 + tick).padStart(2, "0")}T12:00:00Z`;
  return execFileSync("git", ["-c", "user.name=Golden", "-c", "user.email=golden@example.com", "-c", "commit.gpgsign=false", ...args], {
    cwd, encoding: "utf8", env: { ...process.env, GIT_AUTHOR_DATE: when, GIT_COMMITTER_DATE: when },
  }).trim();
}
/** @param {string} cwd @param {string} msg */
const commit = (cwd, msg) => { tick++; git(cwd, "add", "-A"); git(cwd, "commit", "-qm", msg); };
/** @param {string} repo @param {string} file @param {string} text */
const put = (repo, file, text) => { fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true }); fs.writeFileSync(path.join(repo, file), text); };

export const FEATURE = {
  schemaVersion: "0.1",
  id: "fx",
  title: "Fixture feature",
  summary: "A small feature used to freeze what the Node side produces.",
  status: "implemented",
  commits: { rule: { range: "main..HEAD" }, items: [] },
  groups: [{ id: "api", label: "Api" }, { id: "store", label: "Store" }],
  components: [
    { id: "alpha", name: "alpha", kind: "function", group: "api", path: "src/api.js", symbol: "alpha", planned: "modified", role: "Answers a request.", refs: [{ doc: "docs/spec.md", heading: "Why" }] },
    { id: "beta", name: "beta", kind: "function", group: "api", path: "src/api.js", symbol: "beta", planned: "new", role: "A second route." },
    { id: "gamma", name: "gamma", kind: "function", group: "api", path: "src/api.js", symbol: "gamma", planned: "untouched" },
    { id: "store", name: "store", kind: "module", group: "store", path: "src/store.js", planned: "new", role: "Keeps the data." },
    { id: "cache", name: "cache", kind: "module", group: "store", planned: "new", role: "Not built yet.", deferred: true },
    { id: "lost", name: "lost", kind: "module", group: "store", path: "src/lost.js", planned: "modified", role: "A path that does not exist." },
    { id: "t-api", name: "api tests", kind: "test", group: "api", path: "test/api.test.js", planned: "new" },
  ],
  edges: [
    { from: "alpha", to: "store", type: "calls" },
    { from: "beta", to: "store", type: "calls" },
    { from: "store", to: "cache", type: "reads" },
  ],
  requirements: [
    { id: "R1", text: "A request is answered from the store", refs: [{ doc: "docs/spec.md", heading: "Why" }], satisfiedBy: ["alpha", "store"], verifiedBy: ["t-api"] },
    { id: "R2", text: "Answers are cached", satisfiedBy: ["cache"] },
  ],
  questions: [{ id: "Q1", text: "Should the cache expire?", status: "open", affects: ["cache"] }, { id: "Q2", text: "Which store?", status: "resolved", resolvedBy: "D1", affects: ["store"] }],
  risks: [{ id: "K1", text: "The store may grow without limit", status: "open", severity: "medium", affects: ["store"] }],
  decisions: [{ id: "D1", title: "A plain object store", text: "Simple first.", rationale: "A plain object is enough until the size says otherwise.", affects: ["store"] }],
  flows: [{ id: "F1", title: "A request", steps: [{ id: "s1", component: "alpha", label: "arrives" }, { id: "s2", component: "store", label: "is answered" }] }],
};

/** @returns {string} the repository's path */
export function fixture() {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), "mapo-golden-"));
  const repo = path.join(parent, "fixture"); // the folder's name is part of derived.json, so it is fixed
  fs.mkdirSync(repo);
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "core.autocrlf", "false"); // the same bytes, so the same commit ids, on every system
  put(repo, "src/api.js", "export function alpha() {\n  return 1;\n}\n\nexport function gamma() {\n  return 3;\n}\n");
  put(repo, "docs/spec.md", "## Why\nBecause requests need answers.\n\n## How\nFrom a store.\n");
  put(repo, "docs/ignored/notes.md", "not the feature's\n");
  put(repo, "package-lock.json", "{}\n");
  commit(repo, "baseline");
  git(repo, "checkout", "-q", "-b", "work");
  // the added block starts and ends with lines that exist nowhere else, so every version of git shows the same diff for it
  put(repo, "src/api.js", "export function alpha() {\n  return 2;\n}\n\n// ---- beta\nexport function beta() {\n  return 4;\n}\n// ---- end of beta\nexport function gamma() {\n  return 3;\n}\n");
  put(repo, "src/store.js", "export const data = {};\nexport function put(k, v) {\n  data[k] = v;\n}\n");
  commit(repo, "feat: the api and a store");
  put(repo, "test/api.test.js", "import { alpha } from \"../src/api.js\";\nalpha();\n");
  put(repo, "src/stray.js", "export const stray = 1;\n");
  put(repo, "docs/ignored/notes.md", "still not the feature's\n");
  commit(repo, "test: the api, and a stray file");
  fs.mkdirSync(path.join(repo, ".mapo", "features", "fx"), { recursive: true });
  fs.writeFileSync(path.join(repo, ".mapo", "config.json"), JSON.stringify({ repo: "..", ignore: [".mapo/**", "docs/ignored/**", "**/package-lock.json"], theme: { preset: "spectacular" } }, null, 2) + "\n");
  fs.writeFileSync(path.join(repo, ".mapo", "features", "fx", "feature.json"), JSON.stringify(FEATURE, null, 2) + "\n");
  return repo;
}
