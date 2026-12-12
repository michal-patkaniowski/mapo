// The golden test: what the Node side produces for one fixed repository must not change unless a change is meant.
// A fixture repository is built with fixed names and dates (so its commit ids are the same on every machine), the real command
// `mapo all` runs on it, and what comes out is compared with the files in test/golden/:
//   feature.json   the authored file after refresh (the commit rule writes the commits it found back into it)
//   derived.json   the facts read from git
//   model.json     the model the page embeds
//   shell.html     the page with the viewer's own files (css, scripts) and the model cut out, leaving what the Node side makes:
//                  the theme, the title, the brand, the template
// Changing a golden file is a decision: run `UPDATE_GOLDEN=1 npm test`, read the diff, and say in the pull request why it changed.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bin = path.join(root, "bin", "mapo.mjs");
const goldenDir = path.join(root, "test", "golden");
const update = !!process.env.UPDATE_GOLDEN;

let tick = 0;
function git(cwd, ...args) {
  const when = `2020-01-${String(10 + tick).padStart(2, "0")}T12:00:00Z`;
  return execFileSync("git", ["-c", "user.name=Golden", "-c", "user.email=golden@example.com", "-c", "commit.gpgsign=false", ...args], {
    cwd, encoding: "utf8", env: { ...process.env, GIT_AUTHOR_DATE: when, GIT_COMMITTER_DATE: when },
  }).trim();
}
const commit = (cwd, msg) => { tick++; git(cwd, "add", "-A"); git(cwd, "commit", "-qm", msg); };
const put = (repo, file, text) => { fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true }); fs.writeFileSync(path.join(repo, file), text); };

const FEATURE = {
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

function fixture() {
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

/** The embedded model, taken out of the page. */
function modelOf(html) {
  const m = html.match(/const MODEL = (.*);\r?\n/);
  assert.ok(m, "the page has no model");
  return JSON.parse(m[1]);
}

/** The page with every file of the viewer and the model replaced by a marker: what is left is what the Node side adds. */
function shellOf(html) {
  const dir = path.join(root, "viewer");
  const own = (d) => fs.readdirSync(path.join(root, d)).filter((f) => /\.(js|cjs|css)$/.test(f)).map((f) => [`${d}/${f}`, fs.readFileSync(path.join(root, d, f), "utf8")]);
  const parts = [...own("viewer"), ...own("core")];
  parts.push(["viewer/viewer.css+styles.css", [fs.readFileSync(path.join(dir, "viewer.css"), "utf8"), fs.readFileSync(path.join(dir, "styles.css"), "utf8")].join("\n")]);
  parts.sort((a, b) => b[1].length - a[1].length); // the longest first, so a file inside a joined one is not cut twice
  let out = html.replace(/const MODEL = .*;\r?\n/, "const MODEL = «model»;\n");
  for (const [name, text] of parts) if (text && out.includes(text)) out = out.split(text).join(`«${name}»`);
  return out.replace(/Mapo \d+\.\d+\.\d+[-\w.]*/g, "Mapo «version»");
}

// the time of the run is not compared, and a UTC date is written "Z" by some versions of git and "+00:00" by others
const normTime = (o) => JSON.parse(JSON.stringify(o, (k, v) => (k === "generatedAt" ? "«time»" : typeof v === "string" ? v.replace(/^(\d{4}-\d\d-\d\dT[\d:]+)\+00:00$/, "$1Z") : v)));
const pretty = (o) => JSON.stringify(o, null, 2) + "\n";

function check(name, actual) {
  const file = path.join(goldenDir, name);
  if (update) { fs.mkdirSync(goldenDir, { recursive: true }); fs.writeFileSync(file, actual); return; }
  assert.ok(fs.existsSync(file), `${name} is missing: run UPDATE_GOLDEN=1 npm test and read it`);
  // the line endings of a checkout are not part of what is compared
  assert.equal(actual.replace(/\r\n/g, "\n"), fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n"), `${name} changed: if that is meant, run UPDATE_GOLDEN=1 npm test, read the diff and say why in the pull request`);
}

test("golden: refresh and build on the fixture repository give the same files as before", () => {
  const repo = fixture();
  const run = (...a) => execFileSync("node", [bin, "--dir", path.join(repo, ".mapo"), "--repo", repo, ...a], { cwd: repo, encoding: "utf8" });
  const out = run("all", "fx");
  assert.match(out, /fx: wrote /);
  const dir = path.join(repo, ".mapo", "features", "fx");
  const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));

  const feature = read("feature.json");
  assert.equal(feature.commits.items.length, 2, "the commit rule found the feature's two commits");
  const derived = normTime(read("derived.json"));
  const html = fs.readFileSync(path.join(repo, ".mapo", "dist", "fx.html"), "utf8");

  check("feature.json", pretty(feature));
  check("derived.json", pretty(derived));
  check("model.json", pretty(normTime(modelOf(html))));
  check("shell.html", shellOf(html));

  // a second run changes nothing but the time
  run("all", "fx");
  assert.deepEqual(normTime(read("derived.json")), derived);
  assert.deepEqual(read("feature.json"), feature);
});
