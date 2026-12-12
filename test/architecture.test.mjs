// The architecture, enforced: every source file is in a layer, and a file depends only on the layers its layer may use.
// The layers and the rule are in test/architecture.json (the design is openspec/changes/architecture).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const config = JSON.parse(fs.readFileSync(path.join(root, "test", "architecture.json"), "utf8"));

// "**" crosses folders, "*" stays in one
const globRe = (g) => {
  const re = g
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*\//g, "\u0001") // "**/": any folders, or none
    .replace(/\*\*/g, "\u0002")   // "**" at the end: anything below
    .replace(/\*/g, "[^/]*")
    .replace(/\u0001/g, "(?:.*/)?")
    .replace(/\u0002/g, ".*");
  return new RegExp("^" + re + "$");
};

/** The relative paths a source text depends on: import ... from, import(), require(), createRequire(...)(). */
export function importsOf(text) {
  const out = new Set();
  const re = /(?:\bfrom\s+|\bimport\s*\(\s*|\brequire\s*\(\s*|\)\s*\(\s*)["']([^"']+)["']/g;
  for (const m of text.matchAll(re)) out.add(m[1]);
  return [...out];
}

const SOURCE = /\.(mjs|cjs|js)$/;

/**
 * files: { "lib/a.mjs": text }. Returns what breaks the rule:
 * unplaced (in no layer), overlap (in two), violations ([{ from, to, fromLayer, toLayer }]), impure ([{ file, why }]).
 */
export function check(files, cfg) {
  // a pattern that starts with "!" takes files out of the layer
  const layers = Object.entries(cfg.layers).map(([name, globs]) => [name, globs.filter((g) => !g.startsWith("!")).map(globRe), globs.filter((g) => g.startsWith("!")).map((g) => globRe(g.slice(1)))]);
  const layersOf = (f) => layers.filter(([, yes, no]) => yes.some((re) => re.test(f)) && !no.some((re) => re.test(f))).map(([n]) => n);
  const unplaced = [], overlap = [], violations = [], impure = [];
  for (const [file, text] of Object.entries(files)) {
    const own = layersOf(file);
    if (own.length === 0) { unplaced.push(file); continue; }
    if (own.length > 1) { overlap.push({ file, layers: own }); continue; }
    const layer = own[0];
    for (const spec of importsOf(text)) {
      if (!spec.startsWith(".")) {
        if (spec.startsWith("node:") && (cfg.pure?.layers ?? []).includes(layer)) impure.push({ file, why: `imports ${spec}` });
        continue;
      }
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), spec));
      const to = layersOf(target);
      if (to.length !== 1) continue; // a data file or a file outside the scanned folders; the placement check covers the scanned ones
      if (!(cfg.allowed[layer] ?? []).includes(to[0])) violations.push({ from: file, to: target, fromLayer: layer, toLayer: to[0] });
    }
    if ((cfg.pure?.layers ?? []).includes(layer) && /\b(?:process\.|document\.|child_process)/.test(text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ""))) impure.push({ file, why: "uses process, document or child_process" });
  }
  return { unplaced, overlap, violations, impure };
}

function walk(dir) {
  const abs = path.join(root, dir);
  if (!fs.existsSync(abs)) return [];
  return fs.readdirSync(abs, { withFileTypes: true }).flatMap((d) => {
    const rel = `${dir}/${d.name}`;
    return d.isDirectory() ? walk(rel) : SOURCE.test(d.name) ? [rel] : [];
  });
}

// ── the checker itself, on small made-up trees ──────────────────────
const toy = {
  layers: { core: ["core/**"], adapters: ["lib/git.mjs"], services: ["lib/svc.mjs"], tests: ["test/**"] },
  allowed: { core: ["core"], adapters: ["core", "adapters"], services: ["core", "services"], tests: ["core", "adapters", "services", "tests"] },
  pure: { layers: ["core"] },
};

test("architecture check: a lower layer importing a higher one is a violation, and it names both ends", () => {
  const r = check({ "core/a.cjs": `const g = require("../lib/git.mjs");`, "lib/git.mjs": "" }, toy);
  assert.deepEqual(r.violations, [{ from: "core/a.cjs", to: "lib/git.mjs", fromLayer: "core", toLayer: "adapters" }]);
});

test("architecture check: a service may not import an adapter (it receives it), but may import core", () => {
  const r = check({ "lib/svc.mjs": `import { git } from "./git.mjs";\nimport { a } from "../core/a.cjs";`, "lib/git.mjs": "", "core/a.cjs": "" }, toy);
  assert.deepEqual(r.violations.map((v) => v.to), ["lib/git.mjs"]);
});

test("architecture check: dynamic import and createRequire are seen too", () => {
  assert.deepEqual(importsOf(`const a = await import("./x.mjs");\nconst R = createRequire(import.meta.url)("../viewer/r.cjs");\nconst f = require('./y.cjs');`).sort(), ["../viewer/r.cjs", "./x.mjs", "./y.cjs"]);
});

test("architecture check: a file in no layer, and a file in two, are reported", () => {
  const r = check({ "lib/new.mjs": "", "core/a.cjs": "" }, { ...toy, layers: { ...toy.layers, adapters: ["lib/git.mjs", "core/a.cjs"] } });
  assert.deepEqual(r.unplaced, ["lib/new.mjs"]);
  assert.deepEqual(r.overlap, [{ file: "core/a.cjs", layers: ["core", "adapters"] }]);
});

test("architecture check: core that reaches the outside world is impure; a comment that mentions it is not", () => {
  const r = check({ "core/a.cjs": `const fs = require("node:fs");\nconst p = process.cwd();`, "core/b.cjs": `// uses process.env in the page? no\n/* document.body */\nmodule.exports = {};` }, toy);
  assert.deepEqual(r.impure.map((i) => i.file), ["core/a.cjs", "core/a.cjs"]);
});

// ── Mapo's own code ─────────────────────────────────────────────────
const key = (v) => `${v.from} -> ${v.to}`;

test("architecture: every source file is in exactly one layer", () => {
  const files = Object.fromEntries(config.scan.flatMap(walk).map((f) => [f, ""]));
  const r = check(files, config);
  assert.deepEqual(r.unplaced, [], "files in no layer: place them in test/architecture.json");
  assert.deepEqual(r.overlap, [], "files in two layers");
});

test("architecture: dependencies go down only, apart from the listed ones", () => {
  const files = Object.fromEntries(config.scan.flatMap(walk).map((f) => [f, fs.readFileSync(path.join(root, f), "utf8")]));
  const r = check(files, config);
  const known = new Map((config.known ?? []).map((k) => [key(k), k]));
  const found = new Set(r.violations.map(key));
  const fresh = r.violations.filter((v) => !known.has(key(v)));
  assert.deepEqual(fresh.map((v) => `${key(v)} (${v.fromLayer} may not use ${v.toLayer})`), [], "a new upward dependency");
  const gone = [...known.keys()].filter((k) => !found.has(k));
  assert.deepEqual(gone, [], "a listed violation no longer exists: remove it from 'known' in test/architecture.json");
  assert.deepEqual(r.impure, [], "core must stay pure");
});

test("architecture: every core file loads in a bare sandbox (no process, no files, no document)", async () => {
  const { createContext, runInContext } = await import("node:vm");
  const cache = new Map();
  const load = (file) => {
    if (cache.has(file)) return cache.get(file).exports;
    const module = { exports: {} };
    cache.set(file, module);
    const require = (spec) => {
      assert.ok(spec.startsWith("./") && spec.endsWith(".cjs"), `${file} may only require other core files, not "${spec}"`);
      return load(path.posix.join(path.posix.dirname(file), spec));
    };
    const sandbox = createContext({ module, exports: module.exports, require });
    runInContext(fs.readFileSync(path.join(root, file), "utf8"), sandbox, { filename: file });
    return module.exports;
  };
  const files = walk("core").filter((f) => f.endsWith(".cjs"));
  assert.ok(files.length >= 6);
  for (const f of files) assert.ok(Object.keys(load(f)).length > 0, `${f} exports something`);
});
