import validate from "./validate.mjs";
import refresh from "./refresh.mjs";
import build from "./build.mjs";
import image from "./image.mjs";
import { readJson } from "../adapters/fs.mjs";
import { NoBrowserError } from "../services/image.mjs";

/**
 * mapo all [id]: validate, then refresh, then build, then the pictures the map lists in `exports` (none listed: no browser is started; no browser found: a warning, the page is built all the same); stops for a feature whose validation fails.
 * @param {import("../../types/index.js").FeatureContext} ctx
 * @returns {boolean}
 */
function run(ctx) {
  if (!validate.run(ctx)) return false;
  refresh.run(ctx);
  build.run(ctx);
  const listed = readJson(ctx.ports.featurePaths(ctx.id).feature).exports;
  if (Array.isArray(listed) && listed.length) {
    try {
      image.run({ ...ctx, flags: { browser: ctx.flags.browser } });        // the flags of this command (--out is the page's) are not the pictures'
    } catch (e) {
      if (!(e instanceof NoBrowserError)) throw e;
      console.warn(`  warn  the pictures in "exports" were not made: ${e.message}`);
    }
  }
  return true;
}

export default { perFeature: true, run };
