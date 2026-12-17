import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { applyInit as apply, defaultBranch as branch, planInit as plan, realish as real } from "../../lib/services/init.mjs";
import { detectIgnore } from "../../core/ignore.cjs";
import { createPorts } from "../../lib/adapters/ports.mjs";
// these tests run the service on real repositories and folders, through the real ports
const portsOf = (env) => createPorts({ env: { cwd: process.cwd(), ...env } });
const planInit = ({ env, ...input }) => plan(portsOf(env), input);
const applyInit = (p, opts) => apply(portsOf({}), p, opts);
const defaultBranch = (repo) => branch(portsOf({ repo }), repo);
const realish = (p) => real(portsOf({}), p);
import { resolveEnv } from "../../lib/adapters/env.mjs";
import { validateFeature } from "../../core/validate.cjs";
import { loadVocabulary } from "../../lib/render/build.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const bin = path.join(root, "bin", "mapo.mjs");
const vocab = loadVocabulary({ dir: path.join(root, "nonexistent") });

// ── what is found ─────────────────────────────────────────────────────
const patterns = (files, opts) => detectIgnore(files, opts).map((d) => d.pattern);

test("detectIgnore: only what is in the repository, with a count and a reason", () => {
  const files = ["src/a.js", "README.md", "package-lock.json", "web/yarn.lock", "openspec/changes/x/design.md", "dist/app.js", "public/app.min.js", ".env", "config/.env.production", ".env.example", "deploy/key.pem"];
  const found = detectIgnore(files, { dataDir: ".mapo" });
  assert.deepEqual(found.map((d) => d.pattern), [
    ".mapo/**", "openspec/**", "**/package-lock.json", "**/yarn.lock", "dist/**", "**/*.min.js", "**/.env", "**/.env.*", "**/*.pem",
  ]);
  const by = Object.fromEntries(found.map((d) => [d.pattern, d]));
  assert.equal(by["**/.env"].count, 1, "the root .env only");
  assert.equal(by["**/.env.*"].count, 1, ".env.production, but not .env.example");
  assert.equal(by["**/package-lock.json"].count, 1);
  assert.equal(by["openspec/**"].count, 1);
  for (const d of found) assert.ok(d.reason.length > 10, d.pattern);
});

test("detectIgnore: nothing special in the repository means only the data folder", () => {
  assert.deepEqual(patterns(["src/a.js", "README.md", "lib/b.js"], { dataDir: ".mapo" }), [".mapo/**"]);
  assert.deepEqual(patterns(["src/a.js"], {}), [], "a data folder outside the repository has nothing to ignore in it");
});

test("detectIgnore: a specs folder is a Spec Kit folder only if it looks like one; the example env files are not secrets", () => {
  assert.deepEqual(patterns(["specs/api.yaml", "src/a.js"], {}), []);
  assert.deepEqual(patterns(["specs/001-login/spec.md", "specs/001-login/plan.md"], {}), ["specs/**"]);
  assert.deepEqual(patterns([".env.example", ".env.sample", "a/.env.template"], {}), []);
});

test("detectIgnore: the patterns it writes really match the files they were found from", async () => {
  const { globToRegex } = await import("../../core/glob.cjs");
  const files = ["package-lock.json", "web/package-lock.json", "a/b/c.snap", "a/__snapshots__/x.txt", "build/out.js", "vendor/lib/x.php", "keys/id_rsa", "keys/id_rsa.pub"];
  for (const d of detectIgnore(files, {})) assert.ok(files.some((f) => globToRegex(d.pattern).test(f)), d.pattern);
  assert.ok(patterns(files, {}).includes("**/package-lock.json"));
  assert.equal(detectIgnore(files, {}).find((d) => d.pattern === "**/package-lock.json")?.count, 2, "root and nested");
});

// ── against real repositories ─────────────────────────────────────────
function git(cwd, ...args) {
  return execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], { cwd, encoding: "utf8" }).trim();
}
function repoWith(files, branch = "main") {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "mapo-init-"));
  git(repo, "init", "-q", "-b", "main");
  for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(repo, f)), { recursive: true }); fs.writeFileSync(path.join(repo, f), text); }
  git(repo, "add", "-A"); git(repo, "commit", "-q", "--allow-empty", "-m", "base");
  if (branch !== "main") git(repo, "checkout", "-q", "-b", branch);
  return repo;
}
const envFor = (repo, flags = {}) => resolveEnv(flags, repo);
const read = (p) => fs.readFileSync(p, "utf8");

test("init: writes the config with the repository's ignore list, the folders, and the .gitignore line, and says what it did", () => {
  const repo = repoWith({ "src/a.js": "1", "package-lock.json": "{}", "openspec/x.md": "d" });
  const plan = planInit({ env: envFor(repo) });
  const said = applyInit(plan);
  const cfg = JSON.parse(read(path.join(repo, ".mapo", "config.json")));
  assert.deepEqual(cfg, { repo: "..", ignore: [".mapo/**", "openspec/**", "**/package-lock.json"] });
  assert.ok(fs.statSync(path.join(repo, ".mapo", "features")).isDirectory());
  assert.equal(read(path.join(repo, ".gitignore")), ".mapo/dist/\n");
  assert.ok(said.some((l) => /wrote\s+.*config\.json/.test(l)) && said.some((l) => /added\s+\.mapo\/dist\/ to/.test(l)));
  assert.ok(resolveEnv({}, repo).repo === fs.realpathSync(repo) || path.resolve(resolveEnv({}, repo).repo) === path.resolve(repo), "the config it wrote leads back to the repository");
});

test("init: running again changes nothing; an existing config and an existing .gitignore are respected", () => {
  const repo = repoWith({ "src/a.js": "1", "yarn.lock": "x", ".gitignore": "node_modules/" });
  applyInit(planInit({ env: envFor(repo) }));
  assert.equal(read(path.join(repo, ".gitignore")), "node_modules/\n.mapo/dist/\n", "added after what was there, with a newline");
  const before = read(path.join(repo, ".mapo", "config.json"));
  fs.writeFileSync(path.join(repo, ".mapo", "config.json"), JSON.stringify({ repo: "..", ignore: ["only-mine/**"], theme: { mode: "dark" } }));
  const plan = planInit({ env: envFor(repo) });
  const said = applyInit(plan);
  assert.ok(said.every((l) => /^kept/.test(l)), said.join("\n"));
  assert.deepEqual(JSON.parse(read(path.join(repo, ".mapo", "config.json"))).ignore, ["only-mine/**"], "never overwritten");
  assert.deepEqual(plan.missing.map((d) => d.pattern), [".mapo/**", "**/yarn.lock"], "what it would suggest that the config lacks");
  assert.equal(read(path.join(repo, ".gitignore")), "node_modules/\n.mapo/dist/\n");
  assert.ok(before.includes("yarn.lock"));
});

test("init --private: the whole data folder goes in .git/info/exclude and no file of the repository is touched", () => {
  const repo = repoWith({ "src/a.js": "1" });
  applyInit(planInit({ env: envFor(repo), mode: "private" }));
  assert.ok(read(path.join(repo, ".git", "info", "exclude")).split("\n").includes(".mapo/"));
  assert.ok(!fs.existsSync(path.join(repo, ".gitignore")));
  assert.equal(git(repo, "status", "--porcelain"), "", "git sees nothing new");
  applyInit(planInit({ env: envFor(repo), mode: "private" }));
  assert.equal(read(path.join(repo, ".git", "info", "exclude")).split("\n").filter((l) => l === ".mapo/").length, 1, "once");
});

test("init --dry-run writes nothing", () => {
  const repo = repoWith({ "src/a.js": "1" });
  const said = applyInit(planInit({ env: envFor(repo), featureId: "foo" }), { dryRun: true });
  assert.ok(said.every((l) => /^would/.test(l)));
  assert.ok(!fs.existsSync(path.join(repo, ".mapo")));
  assert.ok(!fs.existsSync(path.join(repo, ".gitignore")));
});

test("init <id>: a starter feature that validates, with a commit rule when on a feature branch", () => {
  const repo = repoWith({ "src/a.js": "1", "openspec/changes/my-feature/design.md": "d" }, "feat/my-feature");
  const plan = planInit({ env: envFor(repo), featureId: "my-feature" });
  applyInit(plan);
  const f = JSON.parse(read(path.join(repo, ".mapo", "features", "my-feature", "feature.json")));
  assert.equal(f.id, "my-feature");
  assert.equal(f.title, "My feature");
  assert.deepEqual(f.commits, { rule: { range: "main..HEAD" }, items: [] });
  assert.deepEqual(f.spec, { tool: "openspec", root: "openspec/changes/my-feature" }, "the spec folder it found");
  assert.deepEqual(validateFeature(f, vocab), { errors: [], warnings: [] });
});

test("init <id>: no rule on the default branch, no spec when there is none, and a bad id is refused", () => {
  const repo = repoWith({ "src/a.js": "1" });
  applyInit(planInit({ env: envFor(repo), featureId: "foo" }));
  const f = JSON.parse(read(path.join(repo, ".mapo", "features", "foo", "feature.json")));
  assert.deepEqual(f.commits, { items: [] });
  assert.equal(f.spec, undefined);
  for (const bad of ["Foo", "a b", "../x", "-x", ""]) if (bad) assert.throws(() => planInit({ env: envFor(repo), featureId: bad }), /not a usable feature id/, bad);
});

test("init: an existing feature is never overwritten", () => {
  const repo = repoWith({ "src/a.js": "1" });
  const dir = path.join(repo, ".mapo", "features", "foo");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "feature.json"), '{"id":"foo","title":"mine"}');
  const said = applyInit(planInit({ env: envFor(repo), featureId: "foo" }));
  assert.ok(said.some((l) => /kept\s+.*feature\.json/.test(l)));
  assert.equal(JSON.parse(read(path.join(dir, "feature.json"))).title, "mine");
});

test("init: a data folder outside the repository has no .gitignore to edit, and a folder that is not a repository is an error", () => {
  const repo = repoWith({ "src/a.js": "1" });
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "mapo-data-"));
  const plan = planInit({ env: resolveEnv({ dir: path.join(out, "maps"), repo }, os.tmpdir()) });
  assert.deepEqual(plan.appendLines, []);
  assert.ok(plan.notes.some((n) => /outside the repository/.test(n)));
  assert.ok(!plan.config.ignore.some((p) => p.startsWith(".mapo")), "no data folder pattern");
  assert.match(plan.config.repo, /mapo-init-/, "config points at the repository");
  const bare = fs.mkdtempSync(path.join(os.tmpdir(), "mapo-bare-"));
  assert.throws(() => planInit({ env: envFor(bare) }), /not inside a git repository/);
});

test("defaultBranch: origin's default, else main or master, else nothing", () => {
  const repo = repoWith({ "a": "1" });
  assert.equal(defaultBranch(repo), "main");
  git(repo, "branch", "-m", "main", "trunk");
  assert.equal(defaultBranch(repo), null);
  git(repo, "branch", "master");
  assert.equal(defaultBranch(repo), "master");
});

test("mapo init, then validate, refresh and build, through the command", () => {
  const repo = repoWith({ "src/a.js": "1\n", "openspec/changes/f/design.md": "d" }, "feat/f");
  fs.writeFileSync(path.join(repo, "src", "b.js"), "2\n"); git(repo, "add", "-A"); git(repo, "commit", "-q", "-m", "feat: b");
  const run = (...a) => execFileSync("node", [bin, ...a], { cwd: repo, encoding: "utf8" });
  const out = run("init", "f");
  assert.match(out, /wrote\s+\.mapo\/config\.json/);
  assert.match(out, /openspec\/\*\*\s+1 file\(s\)/);
  assert.match(out, /main\.\.HEAD/);
  const all = run("all", "f");
  assert.match(all, /1 feature commits/, "the starter's commit rule found the branch's commit");
  assert.ok(fs.existsSync(path.join(repo, ".mapo", "dist", "f.html")));
  assert.deepEqual(JSON.parse(read(path.join(repo, ".mapo", "features", "f", "feature.json"))).commits.items.length, 1);
  assert.match(run("init", "--dry-run"), /dry run/);
});

test("init: a .gitignore that already covers the folder, in any usual spelling, is left alone", () => {
  for (const line of [".mapo/dist/", "/.mapo/dist/", "**/.mapo/dist/", ".mapo/dist", ".mapo/", ".mapo", "**/.mapo/"]) {
    const repo = repoWith({ "src/a.js": "1", ".gitignore": `node_modules/\n${line}\n` });
    const plan = planInit({ env: envFor(repo) });
    assert.equal(plan.appendLines[0].present, true, line);
    applyInit(plan);
    assert.equal(read(path.join(repo, ".gitignore")), `node_modules/\n${line}\n`, line);
  }
  const repo = repoWith({ ".gitignore": ".mapo/dist-old/\n" });
  assert.equal(planInit({ env: envFor(repo) }).appendLines[0].present, false, "a different folder is not a cover");
  const priv = repoWith({ ".gitignore": ".mapo/dist/\n" });
  assert.equal(planInit({ env: envFor(priv), mode: "private" }).appendLines[0].present, false, "dist/ does not cover the whole folder in private mode");
});

test("init: the same folder spelled two ways (a symlink or junction, a short Windows name) is still the repository's own", () => {
  const repo = repoWith({ "src/a.js": "1", "package-lock.json": "{}" });
  const alias = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "mapo-alias-")), "link");
  fs.symlinkSync(repo, alias, "junction");
  const plan = planInit({ env: resolveEnv({ dir: path.join(alias, ".mapo"), repo: alias }, os.tmpdir()) });
  assert.equal(plan.dataDir, ".mapo", "inside the repository, whatever the spelling");
  assert.deepEqual(plan.config.ignore, [".mapo/**", "**/package-lock.json"]);
  assert.equal(plan.config.repo, "..");
  assert.equal(plan.appendLines[0].line, ".mapo/dist/");
});

test("init: a data folder in a maps repository of its own gets dist/ ignored there, and config.repo leads to the code", () => {
  const code = repoWith({ "src/a.js": "1" });
  const maps = fs.mkdtempSync(path.join(os.tmpdir(), "mapo-maps-"));
  git(maps, "init", "-q", "-b", "main");
  const env = resolveEnv({ dir: maps, repo: code }, maps);
  const plan = planInit({ env });
  const said = applyInit(plan);
  assert.equal(read(path.join(maps, ".gitignore")), "dist/\n");
  assert.ok(said.some((l) => /added\s+dist\/ to/.test(l)), said.join("\n"));
  assert.ok(plan.notes.some((n) => /repository of its own/.test(n) && /mapo open/.test(n)));
  assert.equal(path.resolve(maps, JSON.parse(read(path.join(maps, "config.json"))).repo), fs.realpathSync(code), "config.repo points at the code");
  assert.ok(!fs.existsSync(path.join(code, ".gitignore")), "the code repository is not touched");
  assert.ok(applyInit(planInit({ env })).every((l) => /^kept/.test(l)), "again: nothing changes");
  assert.equal(git(maps, "status", "--porcelain", "--ignored").includes("dist"), false);
});

test("init: a data folder that is in no repository at all still needs nothing ignored", () => {
  const code = repoWith({ "src/a.js": "1" });
  const loose = fs.mkdtempSync(path.join(os.tmpdir(), "mapo-loose-"));
  const plan = planInit({ env: resolveEnv({ dir: loose, repo: code }, loose) });
  assert.deepEqual(plan.appendLines, []);
  assert.ok(plan.notes.some((n) => /outside the repository/.test(n)));
});
