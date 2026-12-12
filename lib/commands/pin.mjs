import { pin } from "../services/pin.mjs";

/**
 * mapo pin [id]: record the current hash of every spec reference.
 * @param {import("../../types/index.js").FeatureContext} ctx
 */
function run({ ports, id }) {
  console.log(`${id}: pinned ${pin(ports, { id })} spec reference(s)`);
}

export default { perFeature: true, run };
