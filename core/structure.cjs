/**
 * Is the structure of the map one a person can take in? Pure rules (no DOM, no files), so they can be unit tested; buildModel puts the answer
 * on each component (`structure`) and on the model (`structure`), and the viewer draws it as a mark, a chip and a list.
 *
 * Two sources, never mixed up (each piece of advice says which it is):
 *   authored   `restructure` on a component in feature.json: { action: merge | split | move | keep, with?, to?, why }. What the author (a person or
 *              an assistant) judged, with the reason. `keep` is a decision that the shape stays, and silences the derived advice for that tile.
 *   derived    what the data says with no judgment: a tile that only one tile of its own lane uses ("fold it into that one"), a module longer than a
 *              person reads in one go (FILE_MAX lines), a tile linked to more tiles than a person follows (LINKS_MAX), and a lane with more tiles
 *              than a person holds in mind (LANE_MAX).
 *
 * Works in the browser (window.MapoStructure) and in node (require).
 */
"use strict";

/** The most tiles a lane holds before it is called crowded: past this a reader stops seeing the lane and starts counting it. */
const LANE_MAX = 7;
/** The most lines a module has before it is said to hold more than one job. */
const FILE_MAX = 400;
/** The most tiles one tile is linked to (either way) before it is said to do too much. */
const LINKS_MAX = 8;
/** What the author may advise. */
const ACTIONS = ["merge", "split", "move", "keep"];
/** The kinds a derived "fold it into its caller" is said of: code that has callers. A test, a document, a config or a plan is not folded into a caller. */
const FOLDABLE = new Set(["function", "class", "module"]);

/** @typedef {{ action: string, with?: string[], to?: string, why?: string }} Restructure the authored advice on a component */
/** @typedef {{ action: string, with: string[], to?: string, why: string, source: "authored" | "derived" }} Advice */

/**
 * @param {{ id: string, group?: string, kind?: string, restructure?: Restructure }[]} components

 * @param {{ from: string, to: string, type: string }[]} edges
 * @param {Map<string, number>} [lines] component id -> the lines of code it is (when git has been read)
 * @returns {Map<string, Advice[]>} component id -> its advice (only those that have some)
 */
function adviceFor(components, edges, lines = new Map()) {
  /** @type {Map<string, Advice[]>} */
  const out = new Map();
  /** @param {string} id @param {Advice} a */
  const put = (id, a) => { const l = out.get(id); if (l) l.push(a); else out.set(id, [a]); };
  const byId = new Map(components.map((c) => [c.id, c]));

  for (const c of components) {
    const r = c.restructure;
    if (r && ACTIONS.includes(r.action)) put(c.id, { action: r.action, with: r.with || [], ...(r.to ? { to: r.to } : {}), why: r.why || "", source: "authored" });
  }

  // derived: a long module, and a tile linked to more than a person follows: it does more than one thing
  /** @type {Map<string, Set<string>>} */
  const near = new Map();
  for (const e of edges) {
    if (!byId.has(e.from) || !byId.has(e.to) || e.from === e.to) continue;
    for (const [a, b] of [[e.from, e.to], [e.to, e.from]]) { const s = near.get(a) || new Set(); s.add(b); near.set(a, s); }
  }
  for (const c of components) {
    if (out.has(c.id) || !FOLDABLE.has(c.kind || "")) continue;
    const n = lines.get(c.id) || 0, links = (near.get(c.id) || new Set()).size;
    if (n > FILE_MAX) put(c.id, { action: "split", with: [], why: `It is ${n} lines long (more than ${FILE_MAX}): a file that long usually holds more than one job.`, source: "derived" });
    if (links > LINKS_MAX) put(c.id, { action: "split", with: [], why: `It is linked to ${links} other tiles (more than ${LINKS_MAX}): more than a person follows, so it likely does more than one thing.`, source: "derived" });
  }

  // derived: a tile whose only link is one `calls` from a tile of its own lane is that tile's helper, not a part of the structure
  /** @type {Map<string, { out: number, callers: string[] }>} */
  const links = new Map();
  for (const e of edges) {
    if (!byId.has(e.from) || !byId.has(e.to)) continue;
    const a = links.get(e.from) || { out: 0, callers: [] }; a.out++; links.set(e.from, a);
    const b = links.get(e.to) || { out: 0, callers: [] }; if (e.type === "calls") b.callers.push(e.from); else b.out++; links.set(e.to, b);
  }
  for (const c of components) {
    if (out.has(c.id) || !FOLDABLE.has(c.kind || "")) continue;
    const l = links.get(c.id);
    if (!l || l.out || l.callers.length !== 1) continue;
    const caller = byId.get(l.callers[0]);
    if (!caller || caller.group !== c.group || !FOLDABLE.has(caller.kind || "")) continue;
    put(c.id, { action: "merge", with: [caller.id], why: "Only this one tile of its lane uses it, and it uses nothing: it reads as a part of that tile, not as a tile.", source: "derived" });
  }
  return out;
}

/**
 * @param {{ id: string, label?: string }[]} groups
 * @param {{ id: string, group?: string }[]} components
 * @returns {{ id: string, label: string, tiles: number, crowded: boolean }[]} the lanes that have tiles, in the order of `groups`
 */
function lanesOf(groups, components) {
  const known = new Set(groups.map((g) => g.id));
  const count = new Map();
  for (const c of components) { const k = c.group && known.has(c.group) ? c.group : "__other"; count.set(k, (count.get(k) || 0) + 1); }
  const lanes = groups.map((g) => ({ id: g.id, label: g.label || g.id, tiles: count.get(g.id) || 0, crowded: false }));
  if (count.get("__other")) lanes.push({ id: "__other", label: "Other", tiles: count.get("__other"), crowded: false });
  return lanes.filter((l) => l.tiles).map((l) => ({ ...l, crowded: l.tiles > LANE_MAX }));
}

/**
 * The structure of the whole map: how many tiles each lane has, and how many pieces of advice there are of each action.
 * @param {{ id: string, label?: string }[]} groups
 * @param {{ id: string, group?: string }[]} components
 * @param {Map<string, Advice[]>} advice
 * @returns {{ laneMax: number, lanes: { id: string, label: string, tiles: number, crowded: boolean }[], advice: Record<string, number> }}
 */
function summarize(groups, components, advice) {
  /** @type {Record<string, number>} */
  const n = {};
  for (const list of advice.values()) for (const a of list) if (a.action !== "keep") n[a.action] = (n[a.action] || 0) + 1;
  return { laneMax: LANE_MAX, lanes: lanesOf(groups, components), advice: n };
}

module.exports = { LANE_MAX, FILE_MAX, LINKS_MAX, ACTIONS, adviceFor, lanesOf, summarize };
