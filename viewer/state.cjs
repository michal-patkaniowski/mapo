/**
 * What the page knows and what it has been told to show, with no DOM: the model's indexes (a component by id, what kind of thing an id
 * is, the edges of one id, which questions and risks are open on a component, whether a requirement has a linked test), the selectors
 * built on them, and the one small store that holds the reader's choices (selection, open flow, tabs, filters, zoom) and tells whoever
 * subscribed when one changes. Pure, so it is unit tested; the views and the events (and the graph styles) only read from it and ask it to change.
 *
 * Works in the browser (window.MapoState) and in node (require).
 */
"use strict";

/** @typedef {{ type: string, id: string, comp?: string }} Selection what is open: a thing and, for a commit, the component it was opened from */
/**
 * @typedef {{
 *   sel: Selection | null, flow: string | null, step: number, dtab: string, mdSource: boolean, wrap: boolean, tab: string, flyout: boolean,
 *   dimsOff: Set<string | undefined>, statusOff: Set<string>, onlyOpen: boolean, q: string, zoom: number, menu: boolean, settings: boolean,
 * }} PageState what the reader has chosen
 */

/**
 * What the reader has chosen, before anything is chosen.
 * @returns {PageState}
 */
const INITIAL = () => ({
  sel: null, flow: null, step: 0, dtab: "overview", mdSource: false, wrap: false, tab: "questions", flyout: false,
  dimsOff: new Set(), statusOff: new Set(), onlyOpen: false, q: "", zoom: 1, menu: false, settings: false,
});

/**
 * @template {Record<string, any>} T
 * A store: `state` is the object to read (state.sel); `set({ sel: x })` changes it and tells the subscribers which keys changed, once, and
 * only when a value really changed (compared with ===, so a new object always counts); `subscribe(fn)` returns the way to stop.
 * A subscriber is called as fn(changedKeys, state).
 * @param {T} initial
 */
function createStore(initial) {
  const state = initial;
  /** @type {Set<(changed: (keyof T)[], state: T) => void>} */
  const listeners = new Set();
  return {
    state,
    /** @param {keyof T} key */
    get: (key) => state[key],
    /** @param {Partial<T>} patch @returns {(keyof T)[]} the keys that changed */
    set(patch) {
      /** @type {(keyof T)[]} */
      const changed = [];
      for (const [k, v] of /** @type {[keyof T, T[keyof T]][]} */ (Object.entries(patch))) if (state[k] !== v) { state[k] = v; changed.push(k); }
      if (changed.length) for (const fn of [...listeners]) fn(changed, state);
      return changed;
    },
    /** @param {(changed: (keyof T)[], state: T) => void} fn */
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}

/** @type {Set<string>} */
const UNBUILT = new Set(["unbuilt", "missing"]);

/**
 * The indexes and selectors over a model M. deps.testMarks(requirements, isBuiltId) says which components have a linked test (badges.cjs).
 * Everything is derived from M once; nothing here changes it.
 * @param {import("../types/data.js").Model} M
 * @param {{ testMarks?: typeof import("./badges.cjs").testMarks }} [deps]
 */
function create(M, deps = {}) {
  const comp = new Map(M.components.map((c) => [c.id, c]));
  const reqs = new Map(M.requirements.map((x) => [x.id, x]));
  const qs = new Map(M.questions.map((x) => [x.id, x]));
  const rks = new Map(M.risks.map((x) => [x.id, x]));
  const decs = new Map(M.decisions.map((x) => [x.id, x]));
  const flows = new Map(M.flows.map((x) => [x.id, x]));
  const commitsBySha = new Map((M.derived.commits || []).map((k) => [k.sha, k]));
  /** @type {Map<string, string>} */
  const stepComp = new Map();
  for (const f of M.flows) for (const st of f.steps || []) stepComp.set(`${f.id}.${st.id}`, st.component);

  /** What an id names: a component, commit, requirement, question, risk, decision, flow or flow step; null when none. */
  /** @param {string} id @returns {string | null} */
  function kindOf(id) {
    if (comp.has(id)) return "component";
    if (commitsBySha.has(id)) return "commit";
    if (reqs.has(id)) return "requirement";
    if (qs.has(id)) return "question";
    if (rks.has(id)) return "risk";
    if (decs.has(id)) return "decision";
    if (flows.has(id)) return "flow";
    if (stepComp.has(id)) return "step";
    return null;
  }
  /** The components an id stands for: itself, or the component of a flow step. */
  /** @param {string} id @returns {string[]} */
  const compsOf = (id) => (comp.has(id) ? [id] : stepComp.has(id) ? [/** @type {string} */ (stepComp.get(id))] : []);

  /** @type {Map<string, { out: import("../types/data.js").ModelEdge[], in: import("../types/data.js").ModelEdge[] }>} */
  const edgesOf = new Map();
  for (const e of M.edges) {
    for (const [k, id] of /** @type {["out" | "in", string][]} */ ([["out", e.from], ["in", e.to]])) {
      let here = edgesOf.get(id);
      if (!here) edgesOf.set(id, (here = { out: [], in: [] }));
      here[k].push(e);
    }
  }
  /** @param {string} id */
  const edgesFor = (id) => edgesOf.get(id) || { out: [], in: [] };

  /** @param {import("../types/data.js").ModelComponent} c */
  const isBuilt = (c) => !UNBUILT.has(c.derived.actual);
  const testState = deps.testMarks ? deps.testMarks(M.requirements, (id) => { const c = comp.get(id); return !!c && isBuilt(c); }) : /** @type {Map<string, import("./badges.cjs").TestMark>} */ (new Map());
  /** @template {{ affects?: string[] }} X @param {X[]} list @param {string} compId @returns {X[]} */
  const affecting = (list, compId) => list.filter((x) => (x.affects || []).some((t) => compsOf(t).includes(compId)));
  /** @param {string} compId */
  const openQ = (compId) => affecting(M.questions, compId).filter((q) => q.status !== "resolved");
  /** @param {string} compId */
  const openR = (compId) => affecting(M.risks, compId).filter((r) => r.status === "open");

  /** Whether a requirement is built and has a built test: { label, cls }. */
  /** @param {import("../types/data.js").Requirement} r @returns {{ label: string, cls: string }} */
  function coverage(r) {
    const sat = /** @type {import("../types/data.js").ModelComponent[]} */ ((r.satisfiedBy || []).map((i) => comp.get(i)).filter(Boolean));
    const ver = /** @type {import("../types/data.js").ModelComponent[]} */ ((r.verifiedBy || []).map((i) => comp.get(i)).filter(Boolean));
    if (!sat.some(isBuilt)) return { label: "not built", cls: "bad" };
    if (!ver.some(isBuilt)) return { label: "no linked test", cls: "warn" };
    return { label: "has linked test", cls: "ok" };
  }

  // an edge has no dimension, and a component no kind, when the model does not say
  /** @type {Map<string | undefined, string | undefined>} */
  const dimLabel = new Map(M.vocabulary.dimensions.map((d) => [d.id, d.label]));
  /** @type {Map<string | undefined, string | undefined>} */
  const kindGlyph = new Map(M.vocabulary.componentKinds.map((k) => [k.id, k.glyph]));
  /** @type {import("../types/data.js").LinkTemplates} */
  const links = (M.derived.repo && M.derived.repo.links) || {};
  const headSha = M.derived.repo && M.derived.repo.head;

  return {
    store: createStore(INITIAL()),
    comp, reqs, qs, rks, decs, flows, commitsBySha, stepComp,
    kindOf, compsOf, edgesFor, UNBUILT, isBuilt, testState, affecting, openQ, openR, coverage, dimLabel, kindGlyph, links, headSha,
  };
}

module.exports = { create, createStore, INITIAL, UNBUILT };
