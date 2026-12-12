import path from "node:path";
import { planInit, applyInit } from "../services/init.mjs";

/**
 * mapo init [id] [--private] [--dry-run]
 * @param {import("../../types/index.js").CommandContext} ctx
 */
function run({ ports, env, flags, id: featureId }) {
  const plan = planInit(ports, { featureId, mode: flags.private ? "private" : "shared" });
  const dry = !!flags["dry-run"];
  console.log(`mapo init: data folder ${path.relative(process.cwd(), env.dir) || "."}, repository ${plan.top}`);
  for (const line of applyInit(ports, plan, { dryRun: dry })) console.log("  " + line);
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

export default { run };
