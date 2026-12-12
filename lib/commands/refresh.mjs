import path from "node:path";
import { refresh } from "../services/refresh.mjs";

/**
 * mapo refresh [id]: read git and the spec files, write derived.json.
 * @param {import("../../types/index.js").FeatureContext} ctx
 */
function run({ ports, env, id }) {
  console.log(`${id}: refreshing from ${env.repo}`);
  const { derived, rule, paths } = refresh(ports, { id });
  for (const w of rule.warnings) console.warn(`  warn  ${w}`);
  if (rule.couldNotWrite) console.warn("  warn  commits.rule: found commits but could not add them to feature.json safely; add them by hand: " + (rule.pending || []).map((c) => c.short).join(", "));
  if (rule.added.length) {
    console.log(`  commit rule added ${rule.added.length} commit(s) to feature.json:`);
    for (const c of rule.added) console.log(`    ${c.short} ${c.subject}`);
  }
  console.log(`  ${derived.commits.length} feature commits`);
  for (const w of derived.warnings) console.warn(`  warn  ${w}`);
  console.log(`  wrote ${path.relative(process.cwd(), paths.derived)}`);
}

export default { perFeature: true, run };
