/**
 * What the marks on a component mean, as pure rules (no DOM), so they can be unit tested. The viewer draws them; this file decides
 * which mark, what it says, and how big a change counts as small, medium or large. It is the one place that names a mark: the chart,
 * the lists, the details and "How to read this" all draw a mark from here, so a mark looks the same wherever it is.
 *
 *   marks                    one outline icon each (ICONS) in one tone (MARKS): open question, open risk, resolved, linked test, no linked test,
 *                            and the advice on the shape of the map: merge (chevrons together), split (apart), move (an arrow)
 *   drift mark               + not in the design, ≠ differs from the plan, ✕ path not found, a pause for postponed on purpose
 *   size                     three dots from the number of lines the feature wrote in the component
 *   status line              one sentence for "what git shows" and "what the design said" together
 *
 * Works in the browser (window.MapoBadges) and in node (require).
 */
"use strict";

/** @typedef {{ outline: string, dashed?: boolean, paths: string[], dots: number[][] }} Icon a mark's drawing on a 16 x 16 box: the silhouette, strokes inside it, and dots (cx, cy) */
/** @typedef {{ icon: string, tone: string, label: string }} Mark */
/** @typedef {{ glyph: string, icon: string, tone: string, label: string }} DriftMark */
/** @typedef {{ text: string, tone: string, detail: string }} StatusLine */
/** @typedef {{ state: "covered" | "uncovered", covered: string[], uncovered: string[] }} TestMark */

const CIRCLE = "M8 1.8a6.2 6.2 0 1 0 0 12.4a6.2 6.2 0 1 0 0-12.4z";
const TRIANGLE = "M8 2.2L14.4 13.4H1.6z";
/**
 * The icons: thin outlines, drawn as paths (never as text, so no font can spoil them), the same size and weight.
 * A circle is a status of the thing, a triangle is a danger, so a question and a risk differ without colour.
 * @type {Record<string, Icon>}
 */
const ICONS = {
  question: { outline: CIRCLE, paths: ["M6.3 6.3a1.8 1.8 0 1 1 2.6 1.6c-.6.4-.9.8-.9 1.4"], dots: [[8, 11.3]] },
  risk: { outline: TRIANGLE, paths: ["M8 6.4v3.2"], dots: [[8, 11.7]] },
  plus: { outline: CIRCLE, paths: ["M8 5.2v5.6", "M5.2 8h5.6"], dots: [] },
  differs: { outline: CIRCLE, paths: ["M5.4 6.7h5.2", "M5.4 9.3h5.2", "M9.6 4.9L6.4 11.1"], dots: [] },
  missing: { outline: CIRCLE, paths: ["M5.9 5.9l4.2 4.2", "M10.1 5.9l-4.2 4.2"], dots: [] },
  deferred: { outline: CIRCLE, dashed: true, paths: ["M6.5 5.7v4.6", "M9.5 5.7v4.6"], dots: [] },
  check: { outline: CIRCLE, paths: ["M5.2 8.2l2 2 3.6-4"], dots: [] },
  hollow: { outline: CIRCLE, paths: [], dots: [] },
  // the shape advice: chevrons that come together (merge) or go apart (split), and an arrow (move to another lane)
  merge: { outline: CIRCLE, paths: ["M4.4 5.6l2.4 2.4l-2.4 2.4", "M11.6 5.6l-2.4 2.4l2.4 2.4"], dots: [] },
  split: { outline: CIRCLE, paths: ["M6.8 5.6L4.4 8l2.4 2.4", "M9.2 5.6L11.6 8l-2.4 2.4"], dots: [] },
  move: { outline: CIRCLE, paths: ["M4.6 8h6.2", "M8.8 5.8L11 8l-2.2 2.2"], dots: [] },
};

/**
 * The marks that are not a difference from the design: what they are called, which icon and which tone (q, risk, ok, warn or muted;
 * each is a colour of the theme).
 * @type {Record<string, Mark>}
 */
const MARKS = {
  question: { icon: "question", tone: "q", label: "Open question" },
  risk: { icon: "risk", tone: "risk", label: "Open risk" },
  resolved: { icon: "check", tone: "ok", label: "Resolved" },
  deferred: { icon: "deferred", tone: "muted", label: "Postponed on purpose" },
  tested: { icon: "check", tone: "ok", label: "Has a linked test" },
  untested: { icon: "hollow", tone: "warn", label: "No linked test" },
  merge: { icon: "merge", tone: "warn", label: "Should be one tile with others" },
  split: { icon: "split", tone: "warn", label: "Does too much: should be split" },
  move: { icon: "move", tone: "warn", label: "Belongs in another lane" },
};

/**
 * drift (see driftOf in core/model.cjs) -> the small symbol on the component, or null where the box and the text already say it.
 * @type {Record<string, DriftMark>}
 */
const DRIFT_MARKS = {
  unplanned: { glyph: "+", icon: "plus", tone: "q", label: "Not in the design" },
  "unplanned-change": { glyph: "+", icon: "plus", tone: "q", label: "Changed, though the design left it alone" },
  "status-mismatch": { glyph: "≠", icon: "differs", tone: "warn", label: "Differs from the plan" },
  "not-changed": { glyph: "≠", icon: "differs", tone: "warn", label: "Planned to change, but unchanged" },
  "path-missing": { glyph: "✕", icon: "missing", tone: "risk", label: "Path not found" },
  deferred: { glyph: "⏸", icon: "deferred", tone: "muted", label: "Postponed on purpose" },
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

/** The mark (icon, tone, label) of a name in MARKS or of a drift; null for a name nothing marks. @param {string} name @returns {Mark | null} */
function markOf(name) {
  if (MARKS[name]) return MARKS[name];
  const d = DRIFT_MARKS[name];
  return d ? { icon: d.icon, tone: d.tone, label: d.label } : null;
}

module.exports = { ICONS, MARKS, markOf, DRIFT_MARKS, driftMark, changeLines, sizeOf, statusLine, testMarks };
