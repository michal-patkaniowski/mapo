import { listFeatures } from "../adapters/env.mjs";
import { buildPage } from "../render/pipeline.mjs";
import { openPage } from "../services/open.mjs";

/**
 * mapo open [id]: build the page and open it in the browser, so a fresh checkout is read with one command. The built page is not part of a
 * maps repository (dist/ is ignored), so this is how a reader gets it. --no-open builds and says where it is.
 * @param {import("../../types/index.js").CommandContext} ctx
 */
function run({ env, ports, id, flags }) {
  const all = listFeatures(env);
  if (!id && all.length > 1) throw new Error(`There is more than one feature (${all.join(", ")}): mapo open <id>`);
  const feature = id ?? all[0];
  if (!feature) throw new Error(`No features in ${env.featuresDir}`);
  if (!all.includes(feature)) throw new Error(`No feature "${feature}" in ${env.featuresDir} (found: ${all.join(", ") || "none"})`);
  const r = buildPage(env, feature, { out: flags.out });
  if (r.noDerived) console.warn(`  note: no derived.json for ${feature} - run "mapo refresh ${feature}" for git data`);
  console.log(`${feature}: wrote ${r.file} (${(r.bytes / 1024).toFixed(0)} KB)`);
  if (flags["no-open"]) return;
  const opened = openPage(ports, { file: r.file, browser: /** @type {string | undefined} */ (flags.browser), onError: (m) => { console.error(`  ${m}`); process.exitCode = 1; } });
  console.log(`  opened with ${opened.via}`);
}

export default { run };
