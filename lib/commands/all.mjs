import validate from "./validate.mjs";
import refresh from "./refresh.mjs";
import build from "./build.mjs";

/**
 * mapo all [id]: validate, then refresh, then build; stops for a feature whose validation fails.
 * @param {import("../../types/index.js").FeatureContext} ctx
 * @returns {boolean}
 */
function run(ctx) {
  if (!validate.run(ctx)) return false;
  refresh.run(ctx);
  build.run(ctx);
  return true;
}

export default { perFeature: true, run };
