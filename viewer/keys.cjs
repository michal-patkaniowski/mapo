/**
 * Every key the page handles, as data. The `keydown` listener in events.js only calls resolve() and runs the action it
 * names; the key legend is drawn from the same TABLE, so the two cannot drift apart. Pure (no DOM), so it is unit tested.
 *
 * A row with an `action` is matched by resolve(). A row without one is listed in the legend only: the browser does it
 * (Alt+Left), or the element has it (Enter on a graph node, the arrows on a splitter).
 *
 * Works in the browser (window.MapoKeys) and in node (require).
 */
"use strict";

/** @typedef {{ action?: string, match?: { key: string, shift?: boolean | "any", alt?: boolean }, when?: { flow?: boolean, overlay?: boolean }, anyFocus?: boolean, native?: boolean, local?: boolean, keys: string[], label: string, where: string }} KeyRow */
/** @typedef {{ key: string, shiftKey?: boolean, altKey?: boolean, ctrlKey?: boolean, metaKey?: boolean, repeat?: boolean, defaultPrevented?: boolean }} KeyPress the part of a KeyboardEvent that is read */
/** @typedef {{ typing?: boolean, splitter?: boolean, flow?: boolean, overlay?: boolean }} KeyContext */

/**
 * match: { key, shift?, alt? }  shift and alt default to "must not be held"; shift: "any" ignores it.
 * when:  { flow?, overlay? }    a condition on the context; absent means "either".
 * anyFocus: the row also works while the focus is in a text box or a dialog (only Esc does).
 * keys / label / where: what the legend shows.
 * @type {KeyRow[]}
 */
const TABLE = [
  { action: "closeOverlay", match: { key: "Escape" }, when: { overlay: true }, anyFocus: true, keys: ["Esc"], label: "Close the open list or Settings", where: "when one is open" },
  { action: "deselect", match: { key: "Escape" }, when: { overlay: false }, keys: ["Esc"], label: "Clear the selection (Back brings it back)", where: "anywhere outside a text box" },
  { action: "stepPrev", match: { key: "ArrowLeft" }, when: { flow: true }, keys: ["←"], label: "Previous step of the flow", where: "while a flow is open" },
  { action: "stepNext", match: { key: "ArrowRight" }, when: { flow: true }, keys: ["→"], label: "Next step of the flow", where: "while a flow is open" },
  { action: "back", match: { key: "ArrowLeft" }, when: { flow: false }, keys: ["←"], label: "Back to the previous item", where: "when no flow is open" },
  { action: "forward", match: { key: "ArrowRight" }, when: { flow: false }, keys: ["→"], label: "Forward to the next item", where: "when no flow is open" },
  { action: "back", match: { key: "Backspace" }, keys: ["Backspace"], label: "Back to the previous item", where: "outside a text box" },
  { action: "forward", match: { key: "Backspace", shift: true }, keys: ["Shift", "Backspace"], label: "Forward to the next item", where: "outside a text box" },
  { native: true, keys: ["Alt", "←"], label: "Back (the browser's own key)", where: "everywhere" },
  { native: true, keys: ["Alt", "→"], label: "Forward (the browser's own key)", where: "everywhere" },
  { action: "wrap", match: { key: "w", shift: "any" }, keys: ["W"], label: "Wrap or unwrap long lines in code and diffs", where: "outside a text box" },
  { action: "search", match: { key: "/" }, keys: ["/"], label: "Go to the search box", where: "outside a text box" },
  { action: "help", match: { key: "?", shift: "any" }, keys: ["?"], label: "Open the key list (in Settings)", where: "outside a text box" },
  { local: true, keys: ["Tab"], label: "Move between graph nodes, panels and controls", where: "everywhere" },
  { local: true, keys: ["Enter", "Space"], label: "Open the focused component", where: "on a graph node" },
  { local: true, keys: ["← → ↑ ↓"], label: "Resize the panel; Shift for bigger steps, Home and End for the smallest and largest", where: "on a panel's edge" },
];

/** @type {string[]} */
const ACTIONS = /** @type {string[]} */ ([...new Set(TABLE.filter((r) => r.action).map((r) => r.action))]);

/**
 * @param {string} a
 * @param {unknown} b
 * @returns {boolean}
 */
const sameKey = (a, b) => (a.length === 1 ? a.toLowerCase() === String(b).toLowerCase() : a === b);

/**
 * @param {KeyRow} row
 * @param {KeyPress} ev
 * @param {KeyContext} ctx
 * @returns {boolean}
 */
function matches(row, ev, ctx) {
  const m = row.match;
  if (!m || !sameKey(m.key, ev.key)) return false;
  if (m.shift !== "any" && !!ev.shiftKey !== !!m.shift) return false;
  if (!!ev.altKey !== !!m.alt) return false;
  if (row.when) {
    if ("flow" in row.when && !!ctx.flow !== row.when.flow) return false;
    if ("overlay" in row.when && !!ctx.overlay !== row.when.overlay) return false;
  }
  return true;
}

/**
 * Which action a key press means, or null. ev: { key, shiftKey, altKey, ctrlKey, metaKey, repeat, defaultPrevented }.
 * ctx: { typing: the focus is in a text box, a select, a slider or a dialog; splitter: it is on a panel's edge;
 *        flow: a flow is open; overlay: the key legend or the recent list is open }.
 * @param {KeyPress} ev
 * @param {KeyContext} [ctx]
 * @returns {string | null}
 */
function resolve(ev, ctx = {}) {
  if (ev.ctrlKey || ev.metaKey || ev.defaultPrevented) return null;
  if (ev.repeat && ev.key === "Backspace") return null; // holding the key must not walk the whole trail
  for (const row of TABLE) {
    if (!row.action || !matches(row, ev, ctx)) continue;
    if (ctx.typing && !row.anyFocus) return null;
    if (ctx.splitter && /^Arrow/.test(ev.key)) return null; // the edge has them
    return row.action;
  }
  return null;
}

module.exports = { TABLE, ACTIONS, resolve };
