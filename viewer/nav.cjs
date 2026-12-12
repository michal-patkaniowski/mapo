/**
 * The trail: what the reader had open, in order, so the page can go back and forward through it. Pure (no DOM, no
 * history API), so the rules can be unit tested; events.js mirrors every change into the browser's history and reads
 * it back through `popstate`.
 *
 * An entry is { type, id, dtab, comp, scroll }: the thing (type and id; type null is "nothing selected"), which tab of
 * its details was showing, the component a commit was opened from, and where the details panel was scrolled to.
 * Each stop in the trail has a `seq` number that never changes and is never reused, so an entry in the browser's
 * history (which stores the seq) still finds its stop after the oldest ones have been dropped.
 *
 * Works in the browser (window.MapoNav) and in node (require).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MapoNav = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const CAP = 100;
  const TABS = ["overview", "code", "history"];

  /** What makes two entries "the same thing": every step of one flow is that flow. */
  function keyOf(e) {
    if (!e || !e.type) return "none";
    if (e.type === "step") return "flow:" + String(e.id).split(".")[0];
    return e.type + ":" + e.id;
  }

  /** The address fragment for an entry; "" for nothing selected. Ids are encoded, so "&" in one is never a separator. */
  function toHash(e) {
    if (!e || !e.type) return "";
    let h = "#" + e.type + ":" + encodeURIComponent(e.id);
    if (e.dtab && e.dtab !== "overview" && TABS.includes(e.dtab)) h += "&tab=" + e.dtab;
    if (e.comp) h += "&comp=" + encodeURIComponent(e.comp);
    return h;
  }

  /** Reads a fragment, in the new form or the old one (#type:id). null when it is not one. The caller checks the ids exist. */
  function fromHash(hash) {
    const m = /^#(\w+):([^&]*)(?:&(.*))?$/.exec(hash || "");
    if (!m) return null;
    try {
      const out = { type: m[1], id: decodeURIComponent(m[2]) };
      if (!out.id) return null;
      for (const part of (m[3] || "").split("&")) {
        const eq = part.indexOf("=");
        if (eq < 0) continue;
        const k = part.slice(0, eq), v = decodeURIComponent(part.slice(eq + 1));
        if (k === "tab" && TABS.includes(v)) out.dtab = v;
        else if (k === "comp" && v) out.comp = v;
      }
      return out;
    } catch (_) { return null; } // a malformed %-escape
  }

  function create({ cap = CAP } = {}) {
    let list = [];   // [{ seq, entry }], oldest first
    let i = -1;      // index of the stop the reader is on
    let next = 1;

    const stop = () => (i >= 0 ? { seq: list[i].seq, entry: list[i].entry, index: i } : null);
    const trim = () => { while (list.length > cap) { list.shift(); i--; } };

    return {
      /** Starts a trail with one stop. */
      init(entry) { list = [{ seq: next++, entry: { ...entry } }]; i = 0; return stop(); },

      /**
       * The reader opened something. A different thing adds a stop (and drops whatever was ahead of it); the same
       * thing (or another step of the same flow, or another tab of it) updates the current stop. Returns "push" or "replace".
       */
      visit(entry) {
        if (i >= 0 && keyOf(entry) === keyOf(list[i].entry)) { list[i].entry = { ...entry }; return "replace"; }
        list.length = i + 1;
        list.push({ seq: next++, entry: { ...entry } });
        i = list.length - 1;
        trim();
        return "push";
      },

      /** Adds facts to the current stop without making a new one (the scroll position). */
      patch(fields) { if (i >= 0) Object.assign(list[i].entry, fields); },

      current: stop,
      get length() { return list.length; },
      canBack: () => i > 0,
      canForward: () => i >= 0 && i < list.length - 1,
      /** Whether moving by `delta` stops would land on a stop. */
      can: (delta) => i >= 0 && i + delta >= 0 && i + delta < list.length,

      /** Moves by `delta` stops; null (and no move) when that is outside the trail. */
      goBy(delta) { if (!(i >= 0 && i + delta >= 0 && i + delta < list.length)) return null; i += delta; return stop(); },
      /** Moves to the stop with this seq; null when it is gone (dropped as too old, or never in this trail). */
      goToSeq(seq) { const k = list.findIndex((s) => s.seq === seq); if (k < 0) return null; i = k; return stop(); },

      /** The stops to choose from: the current one and up to n - 1 before it, newest first. `delta` is how far back each is. */
      recent(n = 10) {
        const out = [];
        for (let k = i; k >= 0 && out.length < n; k--) out.push({ seq: list[k].seq, entry: list[k].entry, delta: k - i, current: k === i });
        return out;
      },

      snapshot() { return { v: 1, i, next, list: list.map((s) => ({ seq: s.seq, entry: { ...s.entry } })) }; },
      /** Takes a snapshot back. false (and an empty trail left alone) when it is not one. */
      restore(snap) {
        if (!snap || snap.v !== 1 || !Array.isArray(snap.list) || !snap.list.length) return false;
        const ok = snap.list.every((s) => s && Number.isInteger(s.seq) && s.entry && typeof s.entry === "object" && (s.entry.type === null || typeof s.entry.type === "string"));
        if (!ok || !Number.isInteger(snap.i) || snap.i < 0 || snap.i >= snap.list.length || !Number.isInteger(snap.next)) return false;
        list = snap.list.slice(-cap).map((s) => ({ seq: s.seq, entry: { ...s.entry } }));
        i = Math.max(0, snap.i - (snap.list.length - list.length)); // the oldest stops may have been cut off
        next = Math.max(snap.next, ...list.map((s) => s.seq + 1));
        return true;
      },
    };
  }

  return { CAP, TABS, keyOf, toHash, fromHash, create };
});
