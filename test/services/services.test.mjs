// The refresh service and its parts, run on fakes: no repository, no disk. The same code runs on real ones in core.test.mjs and commits.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { refresh, refreshFeature } from "../../lib/services/refresh.mjs";
import { readFeatureCommits } from "../../lib/services/commit-set.mjs";
import { deriveComponents } from "../../lib/services/components.mjs";
import { resolveCommitRule, applyCommitRule } from "../../lib/services/commit-rule.mjs";
import { resolveRef, pinRefs } from "../../lib/services/refs.mjs";
import { settingsOf } from "../../core/derive.cjs";
import { fakePorts, partial } from "../fakes.mjs";

const A = "a".repeat(40), B = "b".repeat(40), C = "c".repeat(40);
const info = (sha, date, files, subject = `commit ${sha[0]}`) => ({ sha, short: sha.slice(0, 7), date, author: "t", subject, files });
const file = (status, path, add = 1, del = 0) => ({ status, path, add, del });
const patch = (path, diff = "@@ -1 +1 @@\n-a\n+b") => ({ path, add: 1, del: 1, diff });

// a tiny repository, as git would answer
const GIT = {
  resolveSha: (repo, ref) => ({ HEAD: C, [A]: A, [B]: B, [C]: C, [A.slice(0, 7)]: A, [B.slice(0, 7)]: B }[ref] ?? null),
  commitInfo: (repo, sha) => ({ [A]: info(A, "2020-01-01T00:00:00Z", [file("A", "src/a.js", 3, 0)]), [B]: info(B, "2020-01-02T00:00:00Z", [file("M", "src/a.js", 1, 1), file("A", "src/stray.js"), file("A", "docs/n.md")]), [C]: info(C, "2020-01-03T00:00:00Z", [file("A", "src/b.js")]) }[sha]),
  commitBody: () => "body",
  commitPatch: (repo, sha) => [patch("src/a.js"), patch("docs/n.md")],
  remoteShas: () => new Set([A]),
  remoteUrl: () => "git@github.com:o/r.git",
};

test("readFeatureCommits: oldest first, pushed from the remote, ignored files listed without a diff, a missing commit is a warning", () => {
  const ports = fakePorts({ git: GIT, env: { repo: "/r", config: { ignore: ["docs/**"] } } });
  const settings = settingsOf(ports.env.config);
  const feature = { commits: { items: [{ sha: B }, { sha: "dead", note: "x" }, { sha: A, note: "first" }] } };
  const r = readFeatureCommits(ports, { feature: partial(feature), settings, pushedOf: (s) => s === A });
  assert.deepEqual(r.commits.map((c) => [c.sha[0], c.pushed, c.note]), [["a", true, "first"], ["b", false, undefined]]);
  assert.deepEqual(r.warnings, ["commit dead not found in /r"]);
  assert.deepEqual(r.commits[0].patch.map((p) => [p.path, p.ignored ?? false, p.status]), [["src/a.js", false, "A"], ["docs/n.md", true, "M"]]);
  assert.equal(r.commits[0].body, "body");
});

const history = (shas) => shas.map((s) => ({ sha: s, short: s.slice(0, 7), date: "2020-01-01T00:00:00Z", author: "t", subject: `s ${s[0]}`, diff: "@@\n+x" }));

test("deriveComponents: new, modified, untouched, unbuilt, missing and deleted, from what git answers", () => {
  const files = { "src/a.js": "export function one() {\n  return 1;\n}\n", "src/old.js": "x\n" };
  const git = {
    ...GIT,
    showFile: (repo, rev, path) => (rev.endsWith("^") ? (path === "src/a.js" ? "something else\n" : null) : files[path] ?? null),
    regionHistory: () => history([B]),
    fileHistory: () => history([B]),
    historyWithDiff: () => history([B]),
    blameLines: () => [{ sha: B, line: 1 }, { sha: B, line: 2 }, { sha: A, line: 3 }],
    commitHeader: (repo, sha) => ({ short: sha.slice(0, 7), subject: `s ${sha[0]}`, date: "2020-01-01T00:00:00Z", author: "t" }),
  };
  const ports = fakePorts({ git, env: { repo: "/r", config: {} } });
  const commits = [{ ...info(A, "2020-01-01T00:00:00Z", [file("A", "src/a.js")]) }, { ...info(B, "2020-01-02T00:00:00Z", [file("M", "src/a.js"), file("D", "src/gone.js")]) }];
  const feature = { components: [
    { id: "one", path: "src/a.js", symbol: "one" },        // the symbol was not in the file before the first feature commit
    { id: "file", path: "src/a.js" },                      // a feature commit added the file
    { id: "plan" },                                         // no path yet
    { id: "wrong", path: "src/nope.js" },
    { id: "gone", path: "src/gone.js" },
    { id: "same", path: "src/old.js" },
  ] };
  const r = deriveComponents(ports, { feature: partial(feature), head: C, commits: partial(commits), featureShas: new Set([A, B]), settings: settingsOf({}), pushedOf: () => null });
  const actual = Object.fromEntries(Object.entries(r.components).map(([k, v]) => [k, v.actual]));
  assert.deepEqual(actual, { one: "new", file: "new", plan: "unbuilt", wrong: "missing", gone: "deleted", same: "untouched" });
  assert.deepEqual(r.warnings, [`wrong: path src/nope.js not found at ${C.slice(0, 8)}`]);
  assert.deepEqual([...r.claimedPaths].sort(), ["src/a.js", "src/gone.js", "src/nope.js", "src/old.js"]);
  assert.equal(r.components.one.symbolFound, true);
  assert.deepEqual(r.components.one.source?.shas.map((s) => s.short), [B.slice(0, 7), A.slice(0, 7)]);
  assert.deepEqual(r.components.one.source?.blame, [0, 0, 1]);
  assert.equal(r.components.one.history?.[0].inFeature, true);
  assert.equal(r.components.file.add, 2, "one line added by each of the two feature commits");
});

test("deriveComponents: a symbol that is not in the file falls back to the file's history, with a warning", () => {
  const git = { ...GIT, showFile: () => "nothing here\n", fileHistory: () => history([B]), historyWithDiff: () => [], blameLines: () => [], commitHeader: () => ({}) };
  const ports = fakePorts({ git, env: { repo: "/r", config: {} } });
  const r = deriveComponents(ports, { feature: partial({ components: [{ id: "x", path: "p.js", symbol: "missingFn" }] }), head: C, commits: [], featureShas: new Set(), settings: settingsOf({}), pushedOf: () => null });
  assert.equal(r.components.x.symbolFound, false);
  assert.deepEqual(r.warnings, ['x: symbol "missingFn" not found in p.js; falling back to file-level history']);
  assert.equal(r.components.x.actual, "untouched");
});

test("refreshFeature: the whole derived layer from fakes - head, remote links, unmapped files, refs, warnings", () => {
  const git = {
    ...GIT,
    showFile: (repo, rev, path) => ({ "src/a.js": "export function one() {}\n" }[path] ?? null),
    fileHistory: () => history([B]), regionHistory: () => history([B]), historyWithDiff: () => history([B]),
    blameLines: () => [{ sha: B, line: 1 }], commitHeader: (repo, sha) => ({ short: sha.slice(0, 7), subject: "s", date: "d", author: "t" }),
  };
  const files = { "/r/docs/spec.md": "## Why\nbecause\n" };
  const ports = fakePorts({ git, files, env: { repo: "/r", config: { ignore: ["docs/**"] } } });
  const feature = { id: "f", commits: { items: [{ sha: A }, { sha: B }] }, components: [{ id: "one", path: "src/a.js", symbol: "one" }], requirements: [{ id: "R", refs: [{ doc: "docs/spec.md", heading: "Why" }, { doc: "docs/none.md", heading: "x" }] }] };
  const d = refreshFeature(ports, { feature: partial(feature), featureDir: "/r/.mapo/features/f" });
  assert.equal(d.repo.head, C);
  assert.equal(d.repo.name, "r");
  assert.deepEqual(d.repo.links, { blob: "https://github.com/o/r/blob/{sha}/{path}#L{line}", commit: "https://github.com/o/r/commit/{sha}" });
  assert.equal(d.repo.hasRemoteRefs, true);
  assert.deepEqual(d.unmapped.map((u) => u.path), ["src/stray.js"], "docs/n.md is ignored, src/a.js is claimed");
  assert.equal(d.refs["R#0"].status, "ok");
  assert.equal(d.refs["R#1"].status, "broken");
  assert.deepEqual(d.warnings, ["ref R#1 (docs/none.md): file not found"]);
  assert.ok(d.generatedAt);
});

test("refreshFeature: a head git cannot resolve is an error that names the repository", () => {
  const ports = fakePorts({ git: { ...GIT, resolveSha: () => null }, env: { repo: "/r", config: {} } });
  assert.throws(() => refreshFeature(ports, { feature: partial({}), featureDir: "/f" }), /Cannot resolve head commit in \/r/);
});

// ── the commit rule ──────────────────────────────────────────────────
const LOG = [
  { sha: A, short: A.slice(0, 7), subject: "feat(ws): one" },
  { sha: B, short: B.slice(0, 7), subject: "docs: notes" },
  { sha: C, short: C.slice(0, 7), subject: "feat(ws): two" },
];
const RULE_GIT = {
  resolveSha: (repo, ref) => ({ HEAD: C, [A]: A, [B]: B, [C]: C, [A.slice(0, 7)]: A, [B.slice(0, 7)]: B, [C.slice(0, 7)]: C }[ref] ?? null),
  commitLog: () => LOG,
  commitInfo: (repo, sha) => ({ files: sha === B ? [file("M", "docs/n.md")] : [file("M", "src/x.js")] }),
};

test("commit rule: by match, a commit that touches only ignored files is skipped, commits already listed are not added again", () => {
  const ports = fakePorts({ git: RULE_GIT, env: { repo: "/r", config: { ignore: ["docs/**"] } } });
  const feature = { commits: { rule: { range: "main..HEAD" }, items: [{ sha: A }] } };
  const r = resolveCommitRule(ports, { feature: partial(feature) });
  assert.deepEqual(r.added.map((c) => c.sha), [C]);
  const m = resolveCommitRule(ports, { feature: partial({ commits: { rule: { range: "x..y", match: "^feat" }, items: [] } }) });
  assert.deepEqual(m.added.map((c) => c.sha), [A, C]);
});

test("commit rule: exclude, limit, and bad rules are warnings, never a crash", () => {
  const ports = fakePorts({ git: RULE_GIT, env: { repo: "/r", config: {} } });
  const rule = (r) => resolveCommitRule(ports, { feature: partial({ commits: { rule: r, items: [] } }) });
  assert.deepEqual(rule({ range: "x..y", exclude: [A.slice(0, 7)] }).added.map((c) => c.sha), [B, C]);
  assert.match(rule({ range: "x..y", limit: 2 }).warnings[0], /matched 3 new commits, more than the limit of 2/);
  assert.match(rule({ match: "(" }).warnings[0], /not a valid regular expression/);
  assert.match(rule({}).warnings[0], /needs a "range" or a "match"/);
  const noLog = fakePorts({ git: { ...RULE_GIT, commitLog: () => null }, env: { repo: "/r", config: {} } });
  assert.match(resolveCommitRule(noLog, { feature: partial({ commits: { rule: { range: "nope..HEAD" }, items: [] } }) }).warnings[0], /git cannot read the range "nope..HEAD"/);
});

const FEATURE_TEXT = `{\n  "id": "f",\n  "commits": {\n    "rule": { "range": "main..HEAD" },\n    "items": [\n      { "sha": "aaaaaaa" }\n    ]\n  }\n}\n`;

test("applyCommitRule: writes the commits it found into feature.json as a targeted edit and into the feature in memory", () => {
  const ports = fakePorts({ git: RULE_GIT, files: { "/f/feature.json": FEATURE_TEXT }, env: { repo: "/r", config: { ignore: ["docs/**"] } } });
  const feature = JSON.parse(FEATURE_TEXT);
  const r = applyCommitRule(ports, { feature: partial(feature), file: "/f/feature.json" });
  assert.deepEqual(r.added.map((c) => c.short), [C.slice(0, 7)]);
  assert.equal(ports.fs.readText("/f/feature.json"), FEATURE_TEXT.replace(`{ "sha": "aaaaaaa" }\n`, `{ "sha": "aaaaaaa" },\n      { "sha": "${C.slice(0, 7)}" }\n`));
  assert.deepEqual(feature.commits.items.map((i) => i.sha), ["aaaaaaa", C.slice(0, 7)]);
  // a second run finds nothing new
  assert.deepEqual(applyCommitRule(ports, { feature: partial(feature), file: "/f/feature.json" }).added, []);
});

test("applyCommitRule: if the edit cannot be made safely the file is left alone and the commits are handed back", () => {
  const odd = `{\n  "commits": { "rule": { "range": "x..y" }, "items": "not an array" }\n}\n`;
  const ports = fakePorts({ git: RULE_GIT, files: { "/f/feature.json": odd }, env: { repo: "/r", config: {} } });
  const feature = { commits: { rule: { range: "x..y" }, items: [] } };
  const r = applyCommitRule(ports, { feature: partial(feature), file: "/f/feature.json" });
  assert.equal(r.couldNotWrite, true);
  assert.deepEqual(r.added, []);
  assert.equal(r.pending?.length, 3);
  assert.equal(ports.fs.readText("/f/feature.json"), odd);
});

test("refresh: reads feature.json, applies the rule, writes derived.json - on a fake disk", () => {
  const git = { ...RULE_GIT, ...GIT, commitLog: () => LOG, resolveSha: (repo, ref) => ({ HEAD: C, [A]: A, [B]: B, [C]: C, [A.slice(0, 7)]: A, [B.slice(0, 7)]: B, [C.slice(0, 7)]: C }[ref] ?? null), commitInfo: GIT.commitInfo, showFile: () => null, remoteShas: () => null, remoteUrl: () => null };
  const ports = fakePorts({ git, files: { "/r/.mapo/features/f/feature.json": FEATURE_TEXT }, env: { repo: "/r", config: { ignore: ["docs/**"] }, featuresDir: "/r/.mapo/features" } });
  const r = refresh(ports, { id: "f" });
  assert.deepEqual(r.rule.added.map((c) => c.short), [B.slice(0, 7), C.slice(0, 7)], "the rule found two commits after the listed one");
  assert.equal(r.derived.commits.length, 3);
  assert.deepEqual(ports.fs.readJson("/r/.mapo/features/f/derived.json").commits.map((c) => c.sha), [A, B, C]);
  assert.match(ports.fs.readText("/r/.mapo/features/f/feature.json"), /"sha": "bbbbbbb"/);
  assert.equal(r.derived.repo.hasRemoteRefs, false);
  assert.equal(r.derived.commits[0].pushed, null, "pushed is unknown without remote-tracking refs");
});

// ── spec references ──────────────────────────────────────────────────
test("resolveRef on a fake disk: heading, broken, stale after the text changes, a folder outside the repository is external", () => {
  const ports = fakePorts({ files: { "/r/d.md": "# A\nalpha\n\n# B\nbeta\n", "/f/s.md": "# H\nx\n" }, env: { repo: "/r" } });
  const ctx = { repo: "/r", featureDir: "/f" };
  const a = resolveRef(ports, { doc: "d.md", heading: "A" }, ctx);
  assert.deepEqual([a.status, a.how, a.line, a.excerpt], ["ok", "heading", 1, "# A\nalpha"]);
  assert.equal(resolveRef(ports, { doc: "d.md", heading: "Nope" }, ctx).status, "broken");
  assert.equal(resolveRef(ports, { doc: "gone.md", heading: "A" }, ctx).reason, "file not found");
  assert.equal(resolveRef(ports, { doc: "d.md", heading: "A", hash: a.hash }, ctx).stale, false);
  ports.fs.writeText("/r/d.md", "# A\nalpha changed\n\n# B\nbeta\n");
  assert.equal(resolveRef(ports, { doc: "d.md", heading: "A", hash: a.hash }, ctx).stale, true);
  assert.equal(resolveRef(ports, { doc: "./s.md", heading: "H" }, ctx).external, true);
});

test("pinRefs: every reference gets the hash of what it points at now, and the count comes back", () => {
  const ports = fakePorts({ files: { "/r/d.md": "# A\nalpha\n" }, env: { repo: "/r" } });
  const feature = { components: [{ id: "c", refs: [{ doc: "d.md", heading: "A" }, { doc: "d.md", heading: "Nope" }] }], requirements: [{ id: "R", refs: [{ doc: "d.md", heading: "A" }] }] };
  assert.equal(pinRefs(ports, { feature: partial(feature), featureDir: "/f" }), 2);
  assert.ok(feature.components[0].refs[0].hash && feature.requirements[0].refs[0].hash);
  assert.equal(feature.components[0].refs[1].hash, undefined);
});

// ── init and pin ─────────────────────────────────────────────────────
import path from "node:path";
import { planInit, applyInit } from "../../lib/services/init.mjs";
import { pin } from "../../lib/services/pin.mjs";

const R = path.resolve("/r");
/** A repository as git would describe it: where its top is, the files it tracks, its branches. */
const initGit = ({ files = [], branch = "feat", locals = ["main"], gitPath = ".git/info/exclude" } = {}) => ({
  git: (repo, args) => {
    const a = args.join(" ");
    if (a === "rev-parse --show-toplevel") return `${R}\n`;
    if (a === "ls-files") return files.join("\n") + "\n";
    if (a.startsWith("symbolic-ref")) return null;
    if (a.startsWith("rev-parse --verify --quiet refs/heads/")) return locals.includes(a.split("/").pop()) ? "sha\n" : null;
    if (a === "branch --show-current") return `${branch}\n`;
    if (a === "rev-parse --git-path info/exclude") return `${gitPath}\n`;
    throw new Error(`not faked: git ${a}`);
  },
});
const initPorts = (opts = {}, files = { [path.join(R, "README.md")]: "x" }) =>
  fakePorts({ git: initGit(opts), files, env: { cwd: R, repo: R, dir: path.join(R, ".mapo"), config: {}, featuresDir: path.join(R, ".mapo", "features") } });

test("planInit on fakes: the ignore list comes from the tracked files, the starter feature carries the commit rule, .gitignore gets the dist line", () => {
  const ports = initPorts({ files: ["src/a.js", "package-lock.json", "openspec/changes/x/proposal.md", ".env", ".env.example"] });
  const plan = planInit(ports, { featureId: "my-feature" });
  assert.deepEqual(plan.ignore.map((d) => d.pattern), [".mapo/**", "openspec/**", "**/package-lock.json", "**/.env"]);
  assert.deepEqual(JSON.parse(plan.files[0].text), { repo: "..", ignore: plan.ignore.map((d) => d.pattern) });
  const feature = JSON.parse(plan.files[1].text);
  assert.deepEqual([feature.id, feature.title, feature.commits.rule], ["my-feature", "My feature", { range: "main..HEAD" }]);
  assert.deepEqual(plan.appendLines.map((l) => [path.basename(l.file), l.line, l.present]), [[".gitignore", ".mapo/dist/", false]]);
  assert.throws(() => planInit(ports, { featureId: "Bad Id" }), /not a usable feature id/);
});

test("planInit on fakes: private mode ignores the whole folder in the exclude file and names no file of the repository", () => {
  const plan = planInit(initPorts({ gitPath: ".git/info/exclude" }), { mode: "private" });
  assert.deepEqual(plan.appendLines.map((l) => [l.file.endsWith(path.join(".git", "info", "exclude")), l.line]), [[true, ".mapo/"]]);
});

test("applyInit on a fake disk: writes the config, the features folder and the ignore line; a second run keeps everything; a dry run writes nothing", () => {
  const ports = initPorts({ files: ["src/a.js"] });
  const before = ports.fs.files.size;
  const dry = applyInit(ports, planInit(ports, { featureId: "foo" }), { dryRun: true });
  assert.ok(dry.every((l) => /^would/.test(l)), dry.join("\n"));
  assert.equal(ports.fs.files.size, before, "a dry run writes nothing");

  const said = applyInit(ports, planInit(ports, { featureId: "foo" }));
  assert.ok(said.some((l) => /^wrote\s+.*config\.json/.test(l)) && said.some((l) => /^wrote\s+.*feature\.json/.test(l)) && said.some((l) => /added\s+\.mapo\/dist\/ to/.test(l)), said.join("\n"));
  assert.ok(ports.fs.exists(path.join(R, ".mapo", "features")));
  assert.equal(ports.fs.readText(path.join(R, ".gitignore")), ".mapo/dist/\n");

  const again = applyInit(ports, planInit(ports, { featureId: "foo" }));
  assert.ok(again.every((l) => /^kept/.test(l)), again.join("\n"));
  assert.equal(ports.fs.readText(path.join(R, ".gitignore")), ".mapo/dist/\n", "the line is not added twice");
});

test("applyInit on a fake disk: a line is added after the text that is already in the ignore file, on its own line", () => {
  const ports = initPorts({}, { [path.join(R, ".gitignore")]: "node_modules" });
  applyInit(ports, planInit(ports, {}));
  assert.equal(ports.fs.readText(path.join(R, ".gitignore")), "node_modules\n.mapo/dist/\n");
});

test("pin on a fake disk: every reference gets its hash, feature.json is written back, and the count comes back", () => {
  const features = path.join(R, ".mapo", "features");
  const feature = { id: "f", components: [{ id: "c", refs: [{ doc: "d.md", heading: "A" }] }] };
  const ports = fakePorts({ files: { [path.join(R, "d.md")]: "# A\nalpha\n", [path.join(features, "f", "feature.json")]: JSON.stringify(feature) }, env: { repo: R, featuresDir: features } });
  assert.equal(pin(ports, { id: "f" }), 1);
  const back = ports.fs.readJson(path.join(features, "f", "feature.json"));
  assert.ok(back.components[0].refs[0].hash);
});
