const { expandEdges } = require("./model.cjs");
const { ACTIONS } = require("./structure.cjs");
const { normalizeOptions } = require("./image.cjs");

const PLANNED = ["new", "modified", "deleted", "untouched", "unplanned"];
const FEATURE_STATUS = ["design", "in-progress", "implemented", "abandoned"];
const Q_STATUS = ["open", "resolved", "deferred"];
const R_STATUS = ["open", "mitigated", "accepted"];
const SEVERITY = ["low", "medium", "high"];

/**
 * The advice on a component's shape: a known action, and the ids it names. (The component ids are checked once all of them are known, below.)
 * @param {import("../types/index.js").Component} c
 * @param {Set<string>} groupIds
 * @param {(m: string) => void} err
 * @param {(m: string) => void} warn
 */
function checkRestructure(c, groupIds, err, warn) {
  const r = c.restructure;
  if (!r || typeof r !== "object" || !ACTIONS.includes(r.action)) return err(`component ${c.id}: restructure.action must be one of ${ACTIONS.join(", ")}`);
  if (r.action === "merge" && !(Array.isArray(r.with) && r.with.length)) err(`component ${c.id}: restructure "merge" needs "with": the components it should be merged with`);
  if (r.action === "move" && !(r.to && groupIds.has(r.to))) err(`component ${c.id}: restructure "move" needs "to": the id of a lane (group)`);
  if (!r.why) warn(`component ${c.id}: restructure "${r.action}" has no "why"; advice without a reason cannot be weighed`);
}

/**
 * The pictures a map keeps (`exports`): a file for each, the options of the picture, and the component or flow it names.
 * @param {unknown} list
 * @param {Map<string, string>} ids  what each id of the map is (components, flows, ...)
 * @param {Set<string>} dimensions  the kinds of edge the vocabulary has
 * @param {(m: string) => void} err
 * @param {(m: string) => void} warn
 */
function checkExports(list, ids, dimensions, err, warn) {
  if (list === undefined) return;
  if (!Array.isArray(list)) return err("exports must be a list");
  list.forEach((x, i) => {
    const where = `exports[${i}]`;
    if (!x || typeof x !== "object" || Array.isArray(x)) return err(`${where} must be an object`);
    if (typeof x.file !== "string" || !x.file.trim()) err(`${where}: file is required (a path, relative to the feature's folder)`);
    else if (!x.format && !/.(png|svg)$/i.test(x.file)) err(`${where}: file ${x.file} is neither .png nor .svg, so say "format"`);
    const { errors, warnings } = normalizeOptions(x, where);
    errors.forEach(err);
    warnings.forEach(warn);
    if (typeof x.select === "string" && x.select && ids.get(x.select) !== "components") err(`${where}: select names "${x.select}", which is not a component`);
    for (const d of Array.isArray(x.edges) ? x.edges : []) if (!dimensions.has(d)) warn(`${where}: edges names "${d}", which is not a kind of edge in the vocabulary`);
    if (typeof x.flow === "string" && x.flow && ids.get(x.flow) !== "flows") err(`${where}: flow names "${x.flow}", which is not a flow`);
  });
}

/**
 * Structural + referential validation. Returns { errors: string[], warnings: string[] }.
 * (schema/feature.schema.json documents the same shape for editors and for Claude; this is the enforcer.)
 * @param {import("../types/index.js").Feature} feature
 * @param {import("../types/index.js").Vocabulary} vocabulary
 * @param {{ strict?: boolean }} [options]
 * @returns {{ errors: string[], warnings: string[] }}
 */
function validateFeature(feature, vocabulary, { strict = false } = {}) {
  /** @type {string[]} */
  const errors = [];
  /** @type {string[]} */
  const warnings = [];
  /** @param {string} m */
  const err = (m) => errors.push(m);
  /** @param {string} m */
  const warn = (m) => (strict ? errors : warnings).push(m);

  if (!feature || typeof feature !== "object") return { errors: ["feature.json is not an object"], warnings };
  if (!feature.id) err("missing id");
  if (!feature.title) err("missing title");
  if (feature.status && !FEATURE_STATUS.includes(feature.status)) err(`status must be one of ${FEATURE_STATUS.join(", ")}`);

  const ids = new Map(); // id -> collection
  /** @param {string | undefined} id @param {string} coll */
  const claim = (id, coll) => {
    if (!id) return err(`${coll}: entry without id`);
    if (ids.has(id)) err(`duplicate id "${id}" (in ${ids.get(id)} and ${coll})`);
    else ids.set(id, coll);
  };

  const groupIds = new Set((feature.groups ?? []).map((g) => g.id));
  const kinds = new Set((vocabulary.componentKinds ?? []).map((k) => k.id));

  for (const c of feature.components ?? []) {
    claim(c.id, "components");
    if (!c.name) err(`component ${c.id}: missing name`);
    if (c.kind && !kinds.has(c.kind)) warn(`component ${c.id}: unknown kind "${c.kind}"`);
    if (c.planned && !PLANNED.includes(c.planned)) err(`component ${c.id}: planned must be one of ${PLANNED.join(", ")}`);
    if (!c.planned) warn(`component ${c.id}: no "planned" status (treated as "untouched")`);
    if (c.group && groupIds.size && !groupIds.has(c.group)) err(`component ${c.id}: unknown group "${c.group}"`);
    if (c.path && c.kind === "concept") warn(`component ${c.id}: kind "concept" but has a path`);
    // a class or a function is something inside a file; a component that is a whole file is a "module" (or a test, a document, ...)
    if (c.path && (c.kind === "class" || c.kind === "function") && !c.symbol && !c.region && !c.anchor) warn(`component ${c.id}: kind "${c.kind}" names something inside a file, but no symbol or region is given; for a whole file use kind "module"`);
    if (!c.path && c.planned && c.planned !== "new" && c.planned !== "unplanned") warn(`component ${c.id}: no path, so it cannot be compared with git`);
    if (c.symbol && !c.path) err(`component ${c.id}: symbol needs a path`);
    if (c.region && (!Array.isArray(c.region) || c.region.length !== 2)) err(`component ${c.id}: region must be [start, end]`);
    if (c.restructure !== undefined) checkRestructure(c, groupIds, err, warn);
  }
  for (const c of feature.components ?? []) {
    for (const w of (c.restructure && Array.isArray(c.restructure.with)) ? c.restructure.with : []) {
      if (ids.get(w) !== "components") err(`component ${c.id}: restructure names unknown component "${w}"`);
      else if (w === c.id) err(`component ${c.id}: restructure.with names the component itself`);
    }
  }
  for (const r of feature.requirements ?? []) claim(r.id, "requirements");
  for (const q of feature.questions ?? []) {
    claim(q.id, "questions");
    if (!q.text) err(`question ${q.id}: missing text`);
    if (q.status && !Q_STATUS.includes(q.status)) err(`question ${q.id}: status must be one of ${Q_STATUS.join(", ")}`);
    if (q.status === "resolved" && !q.resolvedBy) warn(`question ${q.id}: resolved without a decision (resolvedBy)`);
  }
  for (const k of feature.risks ?? []) {
    claim(k.id, "risks");
    if (k.severity && !SEVERITY.includes(k.severity)) err(`risk ${k.id}: severity must be one of ${SEVERITY.join(", ")}`);
    if (k.status && !R_STATUS.includes(k.status)) err(`risk ${k.id}: status must be one of ${R_STATUS.join(", ")}`);
  }
  for (const d of feature.decisions ?? []) {
    claim(d.id, "decisions");
    if (!d.rationale) warn(`decision ${d.id}: no rationale`);
  }
  const stepIds = new Set();
  for (const f of feature.flows ?? []) {
    claim(f.id, "flows");
    for (const s of f.steps ?? []) {
      stepIds.add(`${f.id}.${s.id}`);
      if (!s.component) err(`flow ${f.id} step ${s.id}: missing component`);
      else if (ids.get(s.component) !== "components") err(`flow ${f.id} step ${s.id}: unknown component "${s.component}"`);
    }
  }

  checkExports(feature.exports, ids, new Set((vocabulary.dimensions ?? []).map((d) => d.id)), err, warn);

  /** @param {string} id */
  const known = (id) => ids.has(id) || stepIds.has(id);
  const types = new Set((vocabulary.edgeTypes ?? []).map((t) => t.id));
  for (const e of expandEdges(feature)) {
    if (!known(e.from)) err(`edge ${e.type}: unknown source "${e.from}"`);
    if (!known(e.to)) err(`edge ${e.type}: unknown target "${e.to}" (from ${e.from})`);
    if (!types.has(e.type)) warn(`edge type "${e.type}" is not in the vocabulary (shown as "Unclassified")`);
  }

  for (const c of feature.commits?.items ?? []) {
    if (!c.sha) err("commits.items: entry without sha");
  }
  const rule = feature.commits?.rule;
  if (rule !== undefined) {
    if (!rule || typeof rule !== "object" || Array.isArray(rule)) err("commits.rule must be an object");
    else {
      for (const k of Object.keys(rule)) if (!["range", "match", "exclude", "limit"].includes(k)) warn(`commits.rule: unknown key "${k}"`);
      if (rule.range === undefined && rule.match === undefined) err('commits.rule needs a "range" (a git revision range, e.g. "main..HEAD") or a "match" (a regular expression for the commit subject)');
      if (rule.range !== undefined && (typeof rule.range !== "string" || !rule.range.trim())) err("commits.rule.range must be a non-empty string");
      if (rule.match !== undefined) {
        if (typeof rule.match !== "string") err("commits.rule.match must be a string");
        else { try { new RegExp(rule.match); } catch (e) { err(`commits.rule.match is not a valid regular expression: ${/** @type {Error} */ (e).message}`); } }
      }
      if (rule.exclude !== undefined && !(Array.isArray(rule.exclude) && rule.exclude.every((x) => typeof x === "string" && x))) err("commits.rule.exclude must be a list of commit ids");
      if (rule.limit !== undefined && !(Number.isInteger(rule.limit) && rule.limit > 0)) err("commits.rule.limit must be a positive whole number");
    }
  }
  return { errors, warnings };
}

module.exports = { validateFeature };
