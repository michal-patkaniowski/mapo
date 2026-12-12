import { listFeatures } from "../adapters/env.mjs";

/**
 * mapo list: the features in the data folder.
 * @param {import("../../types/index.js").CommandContext} ctx
 */
function run({ env }) {
  const found = listFeatures(env);
  for (const f of found) console.log(f);
  if (!found.length) console.error(`No features in ${env.featuresDir} (run mapo from the folder that contains .mapo/, or pass --dir)`);
}

export default { run };
