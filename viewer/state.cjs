/**
 * What the page knows and what it has been told to show, with no DOM: the model's indexes (a component by id, what kind of thing an id
 * is, the edges of one id, which questions and risks are open on a component, whether a requirement has a linked test), the selectors
 * built on them, and the one small store that holds the reader's choices (selection, open flow, tabs, filters, zoom) and tells whoever
 * subscribed when one changes. Pure, so it is unit tested; the views and the events (and the graph styles) only read from it and ask it to change.
 *
 * Works in the browser (window.MapoState) and in node (require).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MapoState = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /** What the reader has chosen, before anything is chosen. */
  const INITIAL = () => ({
    sel: null, flow: null, step: 0, dtab: "overview", mdSource: false, wrap: false, tab: "questions",
    dimsOff: new Set(), statusOff: new Set(), onlyOpen: false, q: "", zoom: 1, menu: false, settings: false,
  });

  /**
   * A store: `state` is the object to read (state.sel); `set({ sel: x })` changes it and tells the subscribers which keys changed, once, and
   * only when a value really changed (compared with ===, so a new object always counts); `subscribe(fn)` returns the way to stop.
   * A subscriber is called as fn(changedKeys, state).
   */
  function createStore(initial) {
    const state = initial;
    const listeners = new Set();
    return {
      state,
      get: (key) => state[key],
      set(patch) {
        const changed = [];
        for (const [k, v] of Object.entries(patch)) if (state[k] !== v) { state[k] = v; changed.push(k); }
        if (changed.length) for (const fn of [...listeners]) fn(changed, state);
        return changed;
      },
      subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    };
  }

  const UNBUILT = new Set(["unbuilt", "missing"]);

  /**
   * The indexes and selectors over a model M. deps.testMarks(requirements, isBuiltId) says which components have a linked test (badges.cjs).
   * Everything is derived from M once; nothing here changes it.
   */
  function create(M, deps = {}) {
    const comp = new Map(M.components.map((c) => [c.id, c]));
    const reqs = new Map(M.requirements.map((x) => [x.id, x]));
    const qs = new Map(M.questions.map((x) => [x.id, x]));
    const rks = new Map(M.risks.map((x) => [x.id, x]));
    const decs = new Map(M.decisions.map((x) => [x.id, x]));
    const flows = new Map(M.flows.map((x) => [x.id, x]));
    const commitsBySha = new Map((M.derived.commits || []).map((k) => [k.sha, k]));
    const stepComp = new Map();
    for (const f of M.flows) for (const st of f.steps || []) stepComp.set(`${f.id}.${st.id}`, st.component);

    /** What an id names: a component, commit, requirement, question, risk, decision, flow or flow step; null when none. */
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
    const compsOf = (id) => (comp.has(id) ? [id] : stepComp.has(id) ? [stepComp.get(id)] : []);

    const edgesOf = new Map();
    for (const e of M.edges) {
      for (const [k, id] of [["out", e.from], ["in", e.to]]) {
        if (!edgesOf.has(id)) edgesOf.set(id, { out: [], in: [] });
        edgesOf.get(id)[k].push(e);
      }
    }
    const edgesFor = (id) => edgesOf.get(id) || { out: [], in: [] };

    const isBuilt = (c) => !UNBUILT.has(c.derived.actual);
    const testState = deps.testMarks ? deps.testMarks(M.requirements, (id) => !!comp.get(id) && isBuilt(comp.get(id))) : new Map();
    const affecting = (list, compId) => list.filter((x) => (x.affects || []).some((t) => compsOf(t).includes(compId)));
    const openQ = (compId) => affecting(M.questions, compId).filter((q) => q.status !== "resolved");
    const openR = (compId) => affecting(M.risks, compId).filter((r) => r.status === "open");

    /** Whether a requirement is built and has a built test: { label, cls }. */
    function coverage(r) {
      const sat = (r.satisfiedBy || []).map((i) => comp.get(i)).filter(Boolean);
      const ver = (r.verifiedBy || []).map((i) => comp.get(i)).filter(Boolean);
      if (!sat.some(isBuilt)) return { label: "not built", cls: "bad" };
      if (!ver.some(isBuilt)) return { label: "no linked test", cls: "warn" };
      return { label: "has linked test", cls: "ok" };
    }

    const dimLabel = new Map(M.vocabulary.dimensions.map((d) => [d.id, d.label]));
    const kindGlyph = new Map(M.vocabulary.componentKinds.map((k) => [k.id, k.glyph]));
    const links = (M.derived.repo && M.derived.repo.links) || {};
    const headSha = M.derived.repo && M.derived.repo.head;

    return {
      store: createStore(INITIAL()),
      comp, reqs, qs, rks, decs, flows, commitsBySha, stepComp,
      kindOf, compsOf, edgesFor, UNBUILT, isBuilt, testState, affecting, openQ, openR, coverage, dimLabel, kindGlyph, links, headSha,
    };
  }

  return { create, createStore, INITIAL, UNBUILT };
});
