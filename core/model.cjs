/**
 * Turn authored feature.json + derived.json + vocabulary into the single model the viewer renders.
 * Convenience fields (affects, satisfiedBy, resolves, ...) are expanded into plain edges here, so the
 * viewer and the validator agree on one graph.
 */

/**
 * @param {import("../types/index.js").Vocabulary} base
 * @param {Partial<import("../types/index.js").Vocabulary> | null | undefined} extra
 * @returns {import("../types/index.js").Vocabulary}
 */
function mergeVocabulary(base, extra) {
  if (!extra) return base;
  /** @param {{ id: string }[] | undefined} a @param {{ id: string }[] | undefined} b */
  const byId = (a, b) => {
    const m = new Map((a ?? []).map((x) => [x.id, x]));
    for (const x of b ?? []) m.set(x.id, { ...(m.get(x.id) ?? {}), ...x });
    return [...m.values()];
  };
  return {
    ...base,
    dimensions: byId(base.dimensions, extra.dimensions),
    nodeTypes: byId(base.nodeTypes, extra.nodeTypes),
    componentKinds: byId(base.componentKinds, extra.componentKinds),
    edgeTypes: byId(base.edgeTypes, extra.edgeTypes),
  };
}

/**
 * Expand convenience fields into edges. Each edge: { from, to, type, source, note? }
 * @param {import("../types/index.js").Feature} feature
 * @returns {import("../types/index.js").Edge[]}
 */
function expandEdges(feature) {
  /** @type {import("../types/index.js").Edge[]} */
  const edges = [];
  /** @param {string} from @param {string} to @param {string} type @param {Partial<import("../types/index.js").Edge>} [extra] */
  const add = (from, to, type, extra = {}) => edges.push({ from, to, type, source: "authored", ...extra });
  for (const e of feature.edges ?? []) add(e.from, e.to, e.type, { note: e.note, source: e.source ?? "authored" });
  for (const r of feature.requirements ?? []) {
    for (const c of r.satisfiedBy ?? []) add(c, r.id, "satisfies");
    for (const c of r.verifiedBy ?? []) add(c, r.id, "verifies");
  }
  for (const q of feature.questions ?? []) {
    for (const t of q.affects ?? []) add(q.id, t, "affects");
    if (q.resolvedBy) add(q.id, q.resolvedBy, "resolved_by");
  }
  for (const k of feature.risks ?? []) {
    for (const t of k.affects ?? []) add(k.id, t, "affects");
    for (const t of k.mitigatedBy ?? []) add(k.id, t, "mitigated_by");
  }
  for (const d of feature.decisions ?? []) {
    for (const q of d.resolves ?? []) add(q, d.id, "resolved_by");
  }
  // de-duplicate (resolvedBy on the question and resolves on the decision describe the same edge)
  const seen = new Set();
  return edges.filter((e) => {
    const k = `${e.from}|${e.to}|${e.type}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const BUILT = new Set(["new", "modified", "deleted"]);

/**
 * planned (from the design) vs actual (from git) -> a drift label the viewer can filter on.
 * @param {string} planned
 * @param {string} actual
 * @param {boolean} [deferred]
 * @returns {string}
 */
function driftOf(planned, actual, deferred) {
  if (actual === "missing") return "path-missing";
  if (actual === "unbuilt") return deferred ? "deferred" : BUILT.has(planned) ? "not-built" : "as-planned";
  if (planned === "unplanned") return "unplanned";
  if (planned === "untouched") return actual === "untouched" ? "as-planned" : "unplanned-change";
  if (actual === "untouched") return "not-changed";
  return planned === actual ? "as-planned" : "status-mismatch";
}

const { DEFAULT_LAYOUT } = require("./lane-order.cjs");
const { adviceFor, summarize } = require("./structure.cjs");

/**
 * @param {{ feature: import("../types/index.js").Feature, vocabulary: import("../types/index.js").Vocabulary, derived?: Partial<import("../types/index.js").Derived> | null, layout?: import("../types/index.js").Layout }} input
 * @returns {import("../types/index.js").Model}
 */
function buildModel({ feature, vocabulary, derived: given, layout }) {
  /** @type {Partial<import("../types/index.js").Derived>} */
  const derived = given ?? { commits: [], components: {}, unmapped: [], refs: {}, warnings: [], repo: /** @type {import("../types/index.js").Derived["repo"]} */ ({}) }; // no git facts yet
  const dim = new Map(vocabulary.dimensions.map((d) => [d.id, d]));
  const etype = new Map(vocabulary.edgeTypes.map((t) => [t.id, t]));

  const edges = expandEdges(feature).map((e) => {
    const t = etype.get(e.type);
    const dimension = t ? t.dimension : "dynamic";
    const dm = (dimension !== undefined ? dim.get(dimension) : undefined) ?? dim.get("dynamic");
    return { ...e, dimension, color: dm && dm.color, known: !!t };
  });

  /** @type {Map<string, number>} */
  const lines = new Map();
  for (const c of feature.components ?? []) {
    const d = derived.components?.[c.id];
    const n = d && (d.region ? d.region.end - d.region.start + 1 : d.lines);
    if (n) lines.set(c.id, n);
  }
  const advice = adviceFor(feature.components ?? [], edges, lines);
  const components = (feature.components ?? []).map((c) => {
    const d = derived.components?.[c.id] ?? { actual: c.path ? "unknown" : "unbuilt" };
    const structure = advice.get(c.id);
    return { ...c, derived: d, drift: derivedDrift(c, d), ...(structure ? { structure } : {}) };
  });

  const counts = {
    components: components.length,
    byActual: tally(components.map((c) => c.derived.actual)),
    byDrift: tally(components.map((c) => c.drift)),
    questionsOpen: (feature.questions ?? []).filter((q) => q.status !== "resolved").length,
    questionsTotal: (feature.questions ?? []).length,
    risksOpen: (feature.risks ?? []).filter((r) => r.status === "open").length,
    risksTotal: (feature.risks ?? []).length,
    unmapped: derived.unmapped?.length ?? 0,
    commits: derived.commits?.length ?? 0,
  };

  return {
    feature: { ...feature, components: undefined, edges: undefined },
    vocabulary,
    components,
    edges,
    requirements: feature.requirements ?? [],
    questions: feature.questions ?? [],
    risks: feature.risks ?? [],
    decisions: feature.decisions ?? [],
    flows: feature.flows ?? [],
    groups: feature.groups ?? [],
    structure: summarize(feature.groups ?? [], feature.components ?? [], advice),
    layout: layout ?? DEFAULT_LAYOUT,
    derived: { commits: derived.commits, unmapped: derived.unmapped, refs: derived.refs, warnings: derived.warnings, repo: derived.repo, generatedAt: derived.generatedAt },
    counts,
  };
}

/**
 * @param {import("../types/index.js").Component} c
 * @param {import("../types/index.js").DerivedComponent} d
 * @returns {string}
 */
function derivedDrift(c, d) {
  return driftOf(c.planned ?? "untouched", d.actual, c.deferred);
}

/**
 * @param {string[]} list
 * @returns {Record<string, number>}
 */
function tally(list) {
  /** @type {Record<string, number>} */
  const o = {};
  for (const x of list) o[x] = (o[x] ?? 0) + 1;
  return o;
}

module.exports = { mergeVocabulary, expandEdges, driftOf, buildModel };
