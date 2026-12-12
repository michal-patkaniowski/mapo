import { pinRefs } from "./refs.mjs";

/**
 * `mapo pin`: record the current hash of every spec reference of a feature in its feature.json. Returns how many were pinned.
 * @param {import("../../types/index.js").Ports} ports
 * @param {{ id: string }} input
 * @returns {number}
 */
export function pin(ports, { id }) {
  const p = ports.featurePaths(id);
  const feature = ports.fs.readJson(p.feature);
  const n = pinRefs(ports, { feature, featureDir: p.dir });
  ports.fs.writeJson(p.feature, feature);
  return n;
}
