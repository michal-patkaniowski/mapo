import { checkFeature } from "../render/pipeline.mjs";

/**
 * mapo validate [id] [--strict]: prints the warnings and errors; false when there is an error.
 * @param {import("../../types/index.js").FeatureContext} ctx
 * @returns {boolean}
 */
function run({ env, id, flags }) {
  const { errors, warnings, notes, presets } = checkFeature(env, id, { strict: flags.strict });
  for (const n of notes) console.log(`  note  ${n}`);
  for (const w of warnings) console.warn(`  warn  ${w}`);
  for (const e of errors) console.error(`  ERROR ${e}`);
  for (const pr of presets) console.log(`  theme preset ${pr}`);
  console.log(`${id}: ${errors.length} error(s), ${warnings.length} warning(s)`);
  return errors.length === 0;
}

export default { perFeature: true, run };
