import { buildPage } from "../render/pipeline.mjs";

/**
 * mapo build [id] [--out file]: write the self-contained page.
 * @param {import("../../types/index.js").FeatureContext} ctx
 */
function run({ env, id, flags }) {
  const r = buildPage(env, id, { out: flags.out });
  // printed in the order the checks ran: the missing derived.json first, then the theme's warnings, then the result
  if (r.noDerived) console.warn(`  note: no derived.json for ${id} - run "mapo refresh ${id}" for git data`);
  for (const w of r.themeWarnings) console.warn(`  warn  ${w}`);
  console.log(`${id}: wrote ${r.file} (${(r.bytes / 1024).toFixed(0)} KB)`);
}

export default { perFeature: true, run };
