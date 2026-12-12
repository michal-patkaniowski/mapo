/**
 * What the marks on a component mean, as pure rules (no DOM), so they can be unit tested. The viewer draws them; this file decides
 * which mark, what it says, and how big a change counts as small, medium or large.
 *
 *   shape of a mark          question = a speech bubble, risk = a warning triangle (so they differ without colour)
 *   drift mark               + not in the design, ≠ differs from the plan, ✕ path not found
 *   size                     three dots from the number of lines the feature wrote in the component
 *   status line              one sentence for "what git shows" and "what the design said" together
 *   test mark                ✓ a requirement it serves has a linked test, ○ one has not
 *
 * Works in the browser (window.MapoBadges) and in node (require).
 */
"use strict";

/** @typedef {{ d: string, glyph: string, gx: number, gy: number }} Shape */
/** @typedef {{ glyph: string, tone: string, label: string }} DriftMark */
/** @typedef {{ text: string, tone: string, detail: string }} StatusLine */
/** @typedef {{ state: "covered" | "uncovered", covered: string[], uncovered: string[] }} TestMark */

/**
 * Outlines on a 14 x 14 box; `gx`/`gy` is where the glyph inside is centred.
 * @type {Record<string, Shape>}
 */
const SHAPES = {
  question: { d: "M2 0.5h10a1.8 1.8 0 0 1 1.8 1.8v6.2a1.8 1.8 0 0 1-1.8 1.8H8l-3 3v-3H2A1.8 1.8 0 0 1 0.2 8.5V2.3A1.8 1.8 0 0 1 2 0.5z", glyph: "?", gx: 7, gy: 7.4 },
  risk: { d: "M7 0.8L13.6 12.6H0.4z", glyph: "!", gx: 7, gy: 11 },
};

/**
 * drift (see driftOf in core/model.cjs) -> the small symbol on the component, or null where the box and the text already say it.
 * @type {Record<string, DriftMark>}
 */
const DRIFT_MARKS = {
  unplanned: { glyph: "+", tone: "q", label: "Not in the design" },
  "unplanned-change": { glyph: "+", tone: "q", label: "Changed, though the design left it alone" },
  "status-mismatch": { glyph: "≠", tone: "warn", label: "Differs from the plan" },
  "not-changed": { glyph: "≠", tone: "warn", label: "Planned to change, but unchanged" },
  "path-missing": { glyph: "✕", tone: "risk", label: "Path not found" },
};
/**
 * @param {string} drift
 * @returns {DriftMark | null}
 */
const driftMark = (drift) => DRIFT_MARKS[drift] || null;

/**
 * Lines the feature wrote in a component (from the blame, else from the file's added lines): the measure of how big the change is.
 * @param {Partial<import("../types/data.js").DerivedComponent> | null | undefined} derived
 * @returns {number}
 */
function changeLines(derived) {
  const src = derived && derived.source;
  if (src && Array.isArray(src.blame) && src.blame.length && Array.isArray(src.shas)) {
    let n = 0;
    for (const i of src.blame) if (src.shas[i] && src.shas[i].inFeature) n++;
    return n;
  }
  const add = (derived && derived.add) || 0;
  return add > 0 ? add : 0;
}

/** @type {{ min: number, level: number, word: string }[]} */
const SIZES = [{ min: 100, level: 3, word: "large" }, { min: 20, level: 2, word: "medium" }, { min: 1, level: 1, word: "small" }];
/**
 * { level: 0..3, word, lines } for a number of lines; level 0 means none.
 * @param {number} lines
 * @returns {{ level: number, word: string, lines: number }}
 */
function sizeOf(lines) {
  const hit = SIZES.find((s) => lines >= s.min);
  return hit ? { level: hit.level, word: hit.word, lines } : { level: 0, word: "none", lines: 0 };
}

/** @type {Record<string, string>} */
const ACTUAL = { new: "New", modified: "Modified", deleted: "Deleted", untouched: "Unchanged", unbuilt: "Not built", missing: "Path not found" };
/**
 * One sentence that says what git shows and, when it matters, what the design said: { text, tone, detail }.
 * tone is "plan" (as planned, drawn in the status colour), "warn", "q", "risk" or "muted".
 * @param {{ planned?: string, actual?: string, drift?: string, deferred?: boolean }} what
 * @returns {StatusLine}
 */
function statusLine({ planned, actual, drift, deferred }) {
  const a = (actual && ACTUAL[actual]) || actual || "Unknown";
  const detail = `The design said: ${planned || "untouched"}. Git shows: ${((actual && ACTUAL[actual]) || actual || "unknown").toLowerCase()}.`;
  switch (drift) {
    case "as-planned": return { text: actual === "unbuilt" ? "No code · as planned" : `${a} · as planned`, tone: "plan", detail };
    case "not-built": return { text: `Not built yet · design says ${planned}`, tone: "risk", detail };
    case "deferred": return { text: "Not built · postponed on purpose", tone: "muted", detail };
    case "unplanned": return { text: `${a} · not in the design`, tone: "q", detail };
    case "unplanned-change": return { text: `${a} · the design left it alone`, tone: "q", detail };
    case "status-mismatch": return { text: `${a} · design said ${planned}`, tone: "warn", detail };
    case "not-changed": return { text: `Unchanged · design said ${planned}`, tone: "warn", detail };
    case "path-missing": return { text: "Path not found", tone: "risk", detail };
    default: return { text: a, tone: "muted", detail: deferred ? "Postponed on purpose." : detail };
  }
}

/**
 * For each built component that a requirement names in `satisfiedBy`: "covered" when every such requirement has a built
 * component in `verifiedBy`, "uncovered" when one has none. A Map of id -> { state, covered: [ids], uncovered: [ids] }.
 * @param {import("../types/data.js").Requirement[] | undefined} requirements
 * @param {(id: string) => boolean} isBuilt
 * @returns {Map<string, TestMark>}
 */
function testMarks(requirements, isBuilt) {
  /** @type {Map<string, TestMark>} */
  const out = new Map();
  for (const r of requirements || []) {
    const tested = (r.verifiedBy || []).some(isBuilt);
    for (const id of r.satisfiedBy || []) {
      if (!isBuilt(id)) continue;
      /** @type {TestMark} */
      const m = out.get(id) || { state: "covered", covered: [], uncovered: [] };
      (tested ? m.covered : m.uncovered).push(r.id);
      if (!tested) m.state = "uncovered";
      out.set(id, m);
    }
  }
  return out;
}

module.exports = { SHAPES, DRIFT_MARKS, driftMark, changeLines, sizeOf, statusLine, testMarks };
