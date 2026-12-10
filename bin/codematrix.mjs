#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { resolveEnv, listFeatures, featurePaths } from "../lib/env.mjs";
import { readJson, writeJson } from "../lib/util.mjs";
import { validateFeature } from "../lib/validate.mjs";
import { refreshFeature, pinRefs } from "../lib/refresh.mjs";
import { loadVocabulary, renderHtml, buildModel } from "../lib/build.mjs";

const HELP = `codematrix - interactive feature map for spec-driven development

Usage: codematrix <command> [feature-id] [options]

Commands
  validate [id]   check feature.json (structure, ids, edge endpoints, vocabulary)
  refresh  [id]   read git + spec files, write derived.json (commits, planned-vs-actual, resolved refs)
  pin      [id]   record the current hash of every spec reference (later edits show as "stale")
  build    [id]   write a self-contained HTML viewer  (default: <dir>/dist/<id>.html)
  all      [id]   validate + refresh + build
  list            list features in the data folder

Options
  --dir <path>    data folder (env CODEMATRIX_DIR, default .codematrix)
  --repo <path>   git repository the feature describes (env CODEMATRIX_REPO)
  --out <file>    output file for build
  --strict        treat validation warnings as errors
`;

function parseArgs(argv) {
  const flags = {};
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      if (key === "strict" || key === "help") flags[key] = true;
      else flags[key] = argv[++i];
    } else pos.push(a);
  }
  return { flags, pos };
}

function pickFeatures(env, id) {
  const all = listFeatures(env);
  if (id) {
    if (!all.includes(id)) throw new Error(`No feature "${id}" in ${env.featuresDir} (found: ${all.join(", ") || "none"})`);
    return [id];
  }
  if (!all.length) throw new Error(`No features in ${env.featuresDir}`);
  return all;
}

function doValidate(env, id, strict) {
  const p = featurePaths(env, id);
  const feature = readJson(p.feature);
  const { errors, warnings } = validateFeature(feature, loadVocabulary(env), { strict });
  for (const w of warnings) console.warn(`  warn  ${w}`);
  for (const e of errors) console.error(`  ERROR ${e}`);
  console.log(`${id}: ${errors.length} error(s), ${warnings.length} warning(s)`);
  return errors.length === 0;
}

function doRefresh(env, id) {
  const p = featurePaths(env, id);
  const feature = readJson(p.feature);
  console.log(`${id}: refreshing from ${env.repo}`);
  const derived = refreshFeature({ feature, env, featureDir: p.dir, log: console.log });
  writeJson(p.derived, derived);
  for (const w of derived.warnings) console.warn(`  warn  ${w}`);
  console.log(`  wrote ${path.relative(process.cwd(), p.derived)}`);
}

function doPin(env, id) {
  const p = featurePaths(env, id);
  const feature = readJson(p.feature);
  const n = pinRefs(feature, env, p.dir);
  writeJson(p.feature, feature);
  console.log(`${id}: pinned ${n} spec reference(s)`);
}

function doBuild(env, id, out) {
  const p = featurePaths(env, id);
  const feature = readJson(p.feature);
  const derived = fs.existsSync(p.derived) ? readJson(p.derived) : null;
  if (!derived) console.warn(`  note: no derived.json for ${id} - run "codematrix refresh ${id}" for git data`);
  const model = buildModel({ feature, vocabulary: loadVocabulary(env), derived });
  const file = out ? path.resolve(out) : path.join(env.dir, "dist", `${id}.html`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, renderHtml(model), "utf8");
  console.log(`${id}: wrote ${file} (${(fs.statSync(file).size / 1024).toFixed(0)} KB)`);
}

function main() {
  const { flags, pos } = parseArgs(process.argv.slice(2));
  const [cmd, id] = pos;
  if (!cmd || flags.help || cmd === "help") return void console.log(HELP);
  const env = resolveEnv(flags);

  if (cmd === "list") {
    const found = listFeatures(env);
    for (const f of found) console.log(f);
    if (!found.length) console.error(`No features in ${env.featuresDir} (run codematrix from the folder that contains .codematrix/, or pass --dir)`);
    return;
  }
  const ids = pickFeatures(env, id);
  let ok = true;
  for (const fid of ids) {
    if (cmd === "validate") ok = doValidate(env, fid, flags.strict) && ok;
    else if (cmd === "refresh") doRefresh(env, fid);
    else if (cmd === "pin") doPin(env, fid);
    else if (cmd === "build") doBuild(env, fid, flags.out);
    else if (cmd === "all") {
      if (!doValidate(env, fid, flags.strict)) { ok = false; continue; }
      doRefresh(env, fid);
      doBuild(env, fid, flags.out);
    } else throw new Error(`Unknown command "${cmd}"\n\n${HELP}`);
  }
  if (!ok) process.exitCode = 1;
}

try {
  main();
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
