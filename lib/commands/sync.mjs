import { listFeatures } from "../adapters/env.mjs";
import { resolveAuthor } from "../adapters/author.mjs";
import { syncThreads } from "../services/sync.mjs";

/**
 * mapo sync [id] [--author name]: commit your own thread file and the map (feature.json, derived.json), pull what the others pushed, push. Refuses when anything else in the maps repository is changed.
 * @param {import("../../types/index.js").CommandContext} ctx
 */
function run({ env, ports, id, flags }) {
  const all = listFeatures(env);
  if (id && !all.includes(id)) throw new Error(`No feature "${id}" in ${env.featuresDir} (found: ${all.join(", ") || "none"})`);
  const author = typeof flags.author === "string" && flags.author.trim() ? flags.author.trim() : resolveAuthor(env);
  console.log(`mapo sync: ${id ?? "every feature"}, as ${author}`);
  for (const line of syncThreads(ports, { ids: id ? [id] : all, author })) console.log("  " + line);
}

export default { run };
