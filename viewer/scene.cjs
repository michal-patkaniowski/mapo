/**
 * The geometry of the component graph as pure functions (no DOM, no colours, no theme): which lane each component is in,
 * where its box sits, how big the drawing is, and the path of an edge between two boxes.
 *
 * This is the middle layer between the data model and the renderer:
 *     model --buildScene--> scene --render(theme)--> SVG
 * A theme or graph style may change how a scene is drawn, never what is in it or where it is.
 *
 * Works in the browser (window.MapoScene) and in node (require).
 */
"use strict";

const W = 206, H = 66;          // a component box
const LANE_PAD = 12, LANE_GAP = 62, HEAD = 40, ROW_GAP = 14, MARGIN = 16;

/** @typedef {{ id: string, label: string, items: string[], x: number, w: number, h: number }} Lane */
/** @typedef {{ x: number, y: number, lane: number }} Box */

/**
 * @param {{id:string, group?:string}[]} components
 * @param {{id:string, label:string}[]} groups  lane order; components of no known group go to a trailing "Other" lane
 * @returns {{ width: number, height: number, lanes: Lane[], nodes: Map<string, Box> }}
 */
function buildScene(components, groups) {
  /** @type {Lane[]} */
  const lanes = (groups || []).map((g) => ({ ...g, items: [], x: 0, w: 0, h: 0 }));
  /** @type {Lane} */
  const other = { id: "__other", label: "Other", items: [], x: 0, w: 0, h: 0 };
  for (const c of components) (lanes.find((l) => l.id === c.group) || other).items.push(c.id);
  if (other.items.length) lanes.push(other);
  const used = lanes.filter((l) => l.items.length);

  /** @type {Map<string, Box>} */
  const nodes = new Map();
  let x = MARGIN, maxH = 0;
  used.forEach((l, i) => {
    l.x = x;
    l.w = W + LANE_PAD * 2;
    l.items.forEach((id, j) => nodes.set(id, { x: x + LANE_PAD, y: HEAD + 10 + j * (H + ROW_GAP), lane: i }));
    l.h = HEAD + 10 + l.items.length * (H + ROW_GAP) + 4;
    maxH = Math.max(maxH, l.h);
    x += W + LANE_PAD * 2 + LANE_GAP;
  });
  if (!used.length) return { width: 2 * MARGIN, height: 2 * MARGIN, lanes: used, nodes };
  return { width: x - LANE_GAP + MARGIN, height: maxH + MARGIN, lanes: used, nodes };
}

/**
 * Path of an edge from box a to box b (each {x, y, lane}): forward and backward edges leave and enter on facing sides, same-lane edges loop out to the right.
 * @param {Box} a
 * @param {Box} b
 * @returns {string}
 */
function edgePath(a, b) {
  const ay = a.y + H / 2, by = b.y + H / 2;
  if (a.lane < b.lane) {
    const x1 = a.x + W, x2 = b.x, dx = Math.max(40, (x2 - x1) / 2);
    return `M${x1},${ay} C${x1 + dx},${ay} ${x2 - dx},${by} ${x2},${by}`;
  }
  if (a.lane > b.lane) {
    const x1 = a.x, x2 = b.x + W, dx = Math.max(40, (x1 - x2) / 2);
    return `M${x1},${ay} C${x1 - dx},${ay} ${x2 + dx},${by} ${x2},${by}`;
  }
  const x = a.x + W, off = 34 + Math.min(46, Math.abs(ay - by) / 5);
  return `M${x},${ay} C${x + off},${ay} ${x + off},${by} ${x},${by}`;
}

module.exports = { W, H, LANE_PAD, LANE_GAP, HEAD, ROW_GAP, MARGIN, buildScene, edgePath };
