/**
 * The order of the boxes inside a lane, and the `layout` setting that chooses it. Pure: no files, no page; Node (validate, build)
 * and the page share it.
 *
 * `orderByFlow` (default true): the components that use the most come first. An edge type that says who is above whom (its `orders` in the vocabulary: `down`
 * means "from" is above "to", as in calls, imports, inherits; `up` the opposite, as in returns_to) puts the caller above the callee.
 * A box's depth is the length of the longest chain of such edges above it (a cycle counts as one step); the shallowest come first, then
 * the ones with the most edges going out compared with coming in, then the order the map was written in. Components without any such
 * edge stay in the order they were written in, after the connected ones.
 * `orderByFlow: false`: the order of the components in feature.json, as it was before this setting existed.
 * `direction` (default "horizontal"): the lanes are columns, side by side; "vertical": the lanes are rows, one under the other. The order inside
 * a lane is the same (top to bottom in a column, left to right in a row).
 */
"use strict";

/** @type {import("../types/data.js").Layout} */
const DEFAULT_LAYOUT = { orderByFlow: true, direction: "horizontal" };
const KNOWN_KEYS = ["orderByFlow", "direction"];
/** The two directions of the chart: the lanes side by side (columns), or one under the other (rows). */
const DIRECTIONS = ["horizontal", "vertical"];

/**
 * One `layout` object (from config.json or feature.json) checked: what is not understood is reported and left out.
 * @param {unknown} raw
 * @param {string} where  "layout" or "feature layout", the start of every message
 * @param {import("../types/data.js").AddIssue} add
 * @returns {Partial<import("../types/data.js").Layout>}
 */
function normalizeLayout(raw, where, add) {
  if (raw === undefined) return {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) { add("warn", where, "must be an object, like { \"orderByFlow\": true }"); return {}; }
  const o = /** @type {Record<string, unknown>} */ (raw);
  /** @type {Partial<import("../types/data.js").Layout>} */
  const out = {};
  for (const k of Object.keys(o)) if (!KNOWN_KEYS.includes(k)) add("warn", `${where}.${k}`, `is not a layout setting (known: ${KNOWN_KEYS.join(", ")})`);
  if ("orderByFlow" in o) {
    if (typeof o.orderByFlow === "boolean") out.orderByFlow = o.orderByFlow;
    else add("warn", `${where}.orderByFlow`, `must be true or false, not ${JSON.stringify(o.orderByFlow)}`);
  }
  if ("direction" in o) {
    if (DIRECTIONS.includes(/** @type {string} */ (o.direction))) out.direction = /** @type {"horizontal" | "vertical"} */ (o.direction);
    else add("warn", `${where}.direction`, `must be "horizontal" or "vertical", not ${JSON.stringify(o.direction)}`);
  }
  return out;
}

/**
 * The layout of one map: the defaults, then the folder's `layout` (config.json), then the map's own (feature.json), key by key.
 * @param {unknown} folder
 * @param {unknown} feature
 * @param {import("../types/data.js").AddIssue} add
 * @returns {import("../types/data.js").Layout}
 */
function resolveLayout(folder, feature, add) {
  return { ...DEFAULT_LAYOUT, ...normalizeLayout(folder, "layout", add), ...normalizeLayout(feature, "feature layout", add) };
}

/**
 * Strongly connected groups of a directed graph (Tarjan), the groups with no edge to a later one coming last.
 * @param {string[]} ids
 * @param {Map<string, Set<string>>} next
 * @returns {string[][]}
 */
function cycles(ids, next) {
  /** @type {Map<string, number>} */ const index = new Map();
  /** @type {Map<string, number>} */ const low = new Map();
  /** @type {Set<string>} */ const open = new Set();
  /** @type {string[]} */ const stack = [];
  /** @type {string[][]} */ const groups = [];
  let n = 0;
  /** @param {string} v */
  const visit = (v) => {
    index.set(v, n); low.set(v, n); n++;
    stack.push(v); open.add(v);
    for (const w of next.get(v) ?? []) {
      if (!index.has(w)) { visit(w); low.set(v, Math.min(/** @type {number} */ (low.get(v)), /** @type {number} */ (low.get(w)))); }
      else if (open.has(w)) low.set(v, Math.min(/** @type {number} */ (low.get(v)), /** @type {number} */ (index.get(w))));
    }
    if (low.get(v) === index.get(v)) {
      /** @type {string[]} */ const group = [];
      let w;
      do { w = /** @type {string} */ (stack.pop()); open.delete(w); group.push(w); } while (w !== v);
      groups.push(group);
    }
  };
  for (const v of ids) if (!index.has(v)) visit(v);
  return groups;
}

/**
 * The components in the order their lanes should show them. A new array: the model's own order is left as it is.
 * @template {{ id: string }} C
 * @param {C[]} components
 * @param {{ from: string, to: string, type: string }[]} edges
 * @param {{ id: string, orders?: string }[]} edgeTypes
 * @param {boolean} [byFlow]  false keeps the authored order
 * @returns {C[]}
 */
function orderComponents(components, edges, edgeTypes, byFlow = DEFAULT_LAYOUT.orderByFlow) {
  if (!byFlow) return components.slice();
  const direction = new Map(edgeTypes.filter((t) => t.orders === "down" || t.orders === "up").map((t) => [t.id, t.orders]));
  const position = new Map(components.map((c, i) => [c.id, i]));
  /** @type {Map<string, Set<string>>} */ const below = new Map();   // above -> the ones it uses
  /** @type {Map<string, number>} */ const out = new Map();
  /** @type {Map<string, number>} */ const into = new Map();
  for (const e of edges) {
    const d = direction.get(e.type);
    if (!d) continue;
    const [above, under] = d === "down" ? [e.from, e.to] : [e.to, e.from];
    if (above === under || !position.has(above) || !position.has(under)) continue; // an edge to a requirement, a question..., or to itself
    const set = below.get(above) ?? below.set(above, new Set()).get(above);
    if (!set || set.has(under)) continue;                       // the same pair twice (a call and an import) counts once
    set.add(under);
    out.set(above, (out.get(above) ?? 0) + 1);
    into.set(under, (into.get(under) ?? 0) + 1);
  }

  // depth: the groups come from `cycles` sinks first, so walking them backwards visits every group after the ones above it
  const groups = cycles(components.map((c) => c.id), below);
  /** @type {Map<string, number>} */ const group = new Map();
  groups.forEach((g, i) => g.forEach((id) => group.set(id, i)));
  const depth = new Array(groups.length).fill(0);
  for (let i = groups.length - 1; i >= 0; i--) {
    for (const id of groups[i]) {
      for (const w of below.get(id) ?? []) {
        const j = /** @type {number} */ (group.get(w));
        if (j !== i) depth[j] = Math.max(depth[j], depth[i] + 1);
      }
    }
  }

  /** @param {string} id */
  const connected = (id) => (out.get(id) ?? 0) + (into.get(id) ?? 0) > 0;
  /** @param {string} id */
  const surplus = (id) => (out.get(id) ?? 0) - (into.get(id) ?? 0);
  return components.slice().sort((a, b) => {
    const ca = connected(a.id), cb = connected(b.id);
    if (ca !== cb) return ca ? -1 : 1;
    if (ca) {
      const d = depth[/** @type {number} */ (group.get(a.id))] - depth[/** @type {number} */ (group.get(b.id))];
      if (d) return d;
      const s = surplus(b.id) - surplus(a.id);
      if (s) return s;
    }
    return /** @type {number} */ (position.get(a.id)) - /** @type {number} */ (position.get(b.id));
  });
}

module.exports = { DEFAULT_LAYOUT, DIRECTIONS, normalizeLayout, resolveLayout, orderComponents };
