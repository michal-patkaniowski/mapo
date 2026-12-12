#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { resolveEnv, listFeatures, featurePaths } from "../lib/adapters/env.mjs";
import { readJson, writeJson } from "../lib/adapters/fs.mjs";
import { validateFeature } from "../core/validate.cjs";
import { refreshFeature, pinRefs } from "../lib/refresh.mjs";
import { resolveCommitRule } from "../lib/commits.mjs";
import { planInit, applyInit } from "../lib/init.mjs";
import { appendToArray } from "../core/jsonedit.cjs";
import { loadVocabulary, renderHtml, buildModel } from "../lib/build.mjs";
import { resolveTheme, checkGraphSize } from "../lib/theme.mjs";

const HELP = `mapo - interactive feature map for spec-driven development

Usage: mapo <command> [feature-id] [options]

Commands
  init [id]       set up the data folder (config.json with an ignore list found from the repository, .gitignore),
                  and with an id a starter feature.json
  validate [id]   check feature.json (structure, ids, edge endpoints, vocabulary)
  refresh  [id]   read git + spec files, write derived.json (commits, planned-vs-actual, resolved refs)
  pin      [id]   record the current hash of every spec reference (later edits show as "stale")
  build    [id]   write a self-contained HTML viewer  (default: <dir>/dist/<id>.html)
  all      [id]   validate + refresh + build
  list            list features in the data folder

Options
  --dir <path>    data folder (env MAPO_DIR, default .mapo)
  --repo <path>   git repository the feature describes (env MAPO_REPO)
  --out <file>    output file for build
  --strict        treat validation warnings as errors
  --private       init: keep the whole data folder out of git (.git/info/exclude) and touch no file of the repository
  --dry-run       init: say what would be done, write nothing
`;

function parseArgs(argv) {
  const flags = {};
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      if (key === "strict" || key === "help" || key === "private" || key === "dry-run") flags[key] = true;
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
  const vocabulary = loadVocabulary(env);
  const { errors, warnings } = validateFeature(feature, vocabulary, { strict });
  const theme = resolveTheme({ env, feature, featureDir: p.dir, vocabulary });
  checkGraphSize(theme.merged, (feature.components || []).length, theme.issues);
  for (const i of theme.issues) {
    const text = `theme: ${i.path ? `${i.path}: ` : ""}${i.message}`;
    if (i.level === "error") errors.push(text); else if (i.level === "warn") (strict ? errors : warnings).push(text); else console.log(`  note  ${text}`);
  }
  for (const w of warnings) console.warn(`  warn  ${w}`);
  for (const e of errors) console.error(`  ERROR ${e}`);
  for (const pr of theme.presets) console.log(`  theme preset ${pr}`);
  console.log(`${id}: ${errors.length} error(s), ${warnings.length} warning(s)`);
  return errors.length === 0;
}

/** The feature's commit rule: add the commits it finds to `commits.items` in feature.json (a targeted edit, so the file keeps its formatting) and to the feature in memory. */
function applyCommitRule(env, p, feature) {
  const found = resolveCommitRule({ feature, env });
  for (const w of found.warnings) console.warn(`  warn  ${w}`);
  if (!found.added.length) return;
  const text = fs.readFileSync(p.feature, "utf8");
  const edited = appendToArray(text, ["commits", "items"], found.added.map((c) => ({ sha: c.short })));
  let ok = false;
  try { const back = JSON.parse(edited ?? ""); ok = back.commits.items.length === (feature.commits.items?.length ?? 0) + found.added.length; } catch (_) { /* not valid: leave the file alone */ }
  if (!ok) { console.warn("  warn  commits.rule: found commits but could not add them to feature.json safely; add them by hand: " + found.added.map((c) => c.short).join(", ")); return; }
  fs.writeFileSync(p.feature, edited, "utf8");
  (feature.commits.items ||= []).push(...found.added.map((c) => ({ sha: c.short })));
  console.log(`  commit rule added ${found.added.length} commit(s) to feature.json:`);
  for (const c of found.added) console.log(`    ${c.short} ${c.subject}`);
}

function doInit(env, flags, featureId) {
  const plan = planInit({ env, featureId, mode: flags.private ? "private" : "shared" });
  const dry = !!flags["dry-run"];
  console.log(`mapo init: data folder ${path.relative(process.cwd(), env.dir) || "."}, repository ${plan.top}`);
  for (const line of applyInit(plan, { dryRun: dry })) console.log("  " + line);
  const cfgExists = plan.files[0].exists;
  console.log(`\nWhat the ignore list is for: files that match are not counted as part of a feature (they are left out of "unmapped files", their diffs are not embedded in the page, and a commit that touches only them is not picked up by a commit rule).`);
  const show = cfgExists ? plan.missing : plan.ignore;
  if (cfgExists && !show.length) console.log("config.json already covers everything init would suggest.");
  else if (show.length) {
    console.log(cfgExists ? "config.json exists and was left alone; init would also suggest:" : "Found in this repository:");
    for (const d of show) console.log(`  ${d.pattern.padEnd(28)} ${String(d.count).padStart(4)} file(s)  ${d.reason}`);
    console.log(cfgExists ? 'Add the ones you want to "ignore" in config.json.' : 'Edit "ignore" in config.json to taste.');
  }
  for (const n of plan.notes) console.log("note: " + n);
  if (plan.branch) console.log(plan.branch.base && plan.branch.current && plan.branch.current !== plan.branch.base
    ? `The feature's commits are found by a rule: ${plan.branch.base}..HEAD (you are on ${plan.branch.current}). Change "commits.rule" if the feature is not this branch.`
    : 'No commit rule was written (on the default branch, or none found). Add one to commits, e.g. { "rule": { "range": "main..HEAD" } }, or list commits by hand.');
  if (dry) return console.log("\n(dry run: nothing was written)");
  console.log(featureId
    ? `\nNext: write the map. Give an assistant skill/SKILL.md from the Mapo repository and the feature's spec, then: mapo all ${featureId}`
    : "\nNext: mapo init <feature-id> for a starter feature.json, or write one by hand (shape: schema/feature.schema.json).");
}

function doRefresh(env, id) {
  const p = featurePaths(env, id);
  const feature = readJson(p.feature);
  console.log(`${id}: refreshing from ${env.repo}`);
  applyCommitRule(env, p, feature);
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
  if (!derived) console.warn(`  note: no derived.json for ${id} - run "mapo refresh ${id}" for git data`);
  const vocabulary = loadVocabulary(env);
  const model = buildModel({ feature, vocabulary, derived });
  const theme = resolveTheme({ env, feature, featureDir: p.dir, vocabulary });
  checkGraphSize(theme.merged, (feature.components || []).length, theme.issues);
  for (const i of theme.issues) if (i.level !== "info") console.warn(`  warn  theme: ${i.path ? `${i.path}: ` : ""}${i.message}`);
  const file = out ? path.resolve(out) : path.join(env.dir, "dist", `${id}.html`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, renderHtml(model, { theme }), "utf8");
  console.log(`${id}: wrote ${file} (${(fs.statSync(file).size / 1024).toFixed(0)} KB)`);
}

function main() {
  const { flags, pos } = parseArgs(process.argv.slice(2));
  const [cmd, id] = pos;
  if (!cmd || flags.help || cmd === "help") return void console.log(HELP);
  const env = resolveEnv(flags);

  if (cmd === "init") return doInit(env, flags, id);
  if (cmd === "list") {
    const found = listFeatures(env);
    for (const f of found) console.log(f);
    if (!found.length) console.error(`No features in ${env.featuresDir} (run mapo from the folder that contains .mapo/, or pass --dir)`);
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
