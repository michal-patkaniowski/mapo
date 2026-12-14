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

const W = 206, H = 66;          // a component box: the least width (a lane widens for a longer name) and the height
const MAX_W = 420;              // the widest a box grows; a name still longer is squeezed to fit, never cut
const NAME_X = 30, NAME_PAD = 10;   // where the name starts in a box, and the room kept after it
const LANE_PAD = 12, LANE_GAP = 62, HEAD = 40, ROW_GAP = 14, MARGIN = 16;
// vertical only: the room between two rows (a connection needs it), where a row's boxes start under its top, and the padding under them
const ROW_LANE_GAP = 48, ROW_TOP = 46, ROW_PAD = 14;

/** @typedef {"horizontal" | "vertical"} Direction horizontal: the lanes are columns, side by side; vertical: the lanes are rows, one under the other */
/** @typedef {{ id: string, label: string, items: string[], x: number, y: number, w: number, h: number }} Lane `y` is set in a vertical scene only (a horizontal lane is as high as the chart) */
/** @typedef {{ x: number, y: number, lane: number, w?: number }} Box a box; `w` is its width (W when absent) */

/**
 * How wide a box must be to show a name and the line under it in full: the marks on the top right (`marksWidth`) come after the name.
 * @param {number} nameWidth  the name's width in px
 * @param {number} subWidth  the line under the name, in px
 * @param {number} [marksWidth]
 * @returns {number} between W and MAX_W
 */
function boxWidth(nameWidth, subWidth, marksWidth = 0) {
  const need = NAME_X + Math.max(nameWidth + (marksWidth ? marksWidth + NAME_PAD : 0), subWidth) + NAME_PAD;
  return Math.max(W, Math.min(MAX_W, Math.ceil(need)));
}

/**
 * @param {{id:string, group?:string}[]} components
 * @param {{id:string, label:string}[]} groups  lane order; components of no known group go to a trailing "Other" lane
 * @param {(id: string) => number} [widthOf]  the width a component's box needs (see boxWidth); every box is W wide when absent. In a column (horizontal) the lane is as wide as its widest box and every box has that width; in a row (vertical) each box has its own width.
 * @param {Direction} [direction]  "horizontal" (default) or "vertical"
 * @returns {{ width: number, height: number, lanes: Lane[], nodes: Map<string, Box>, direction: Direction }}
 */
function buildScene(components, groups, widthOf, direction = "horizontal") {
  /** @type {Lane[]} */
  const lanes = (groups || []).map((g) => ({ ...g, items: [], x: 0, y: 0, w: 0, h: 0 }));
  /** @type {Lane} */
  const other = { id: "__other", label: "Other", items: [], x: 0, y: 0, w: 0, h: 0 };
  for (const c of components) (lanes.find((l) => l.id === c.group) || other).items.push(c.id);
  if (other.items.length) lanes.push(other);
  const used = lanes.filter((l) => l.items.length);

  /** @type {Map<string, Box>} */
  const nodes = new Map();
  if (direction === "vertical") return buildRows(used, nodes, widthOf);
  let x = MARGIN, maxH = 0;
  used.forEach((l, i) => {
    l.x = x;
    const boxW = Math.max(W, ...l.items.map((id) => (widthOf ? widthOf(id) : W)));
    l.w = boxW + LANE_PAD * 2;
    l.items.forEach((id, j) => nodes.set(id, { x: x + LANE_PAD, y: HEAD + 10 + j * (H + ROW_GAP), lane: i, w: boxW }));
    l.h = HEAD + 10 + l.items.length * (H + ROW_GAP) + 4;
    maxH = Math.max(maxH, l.h);
    x += l.w + LANE_GAP;
  });
  if (!used.length) return { width: 2 * MARGIN, height: 2 * MARGIN, lanes: used, nodes, direction };
  return { width: x - LANE_GAP + MARGIN, height: maxH + MARGIN, lanes: used, nodes, direction };
}

/**
 * The lanes as rows, one under the other: each box in a row as wide as its own name needs, every row as wide as the widest (as a column is as high as the highest).
 * @param {Lane[]} used  the lanes that have boxes, in order
 * @param {Map<string, Box>} nodes  filled
 * @param {((id: string) => number) | undefined} widthOf
 * @returns {{ width: number, height: number, lanes: Lane[], nodes: Map<string, Box>, direction: Direction }}
 */
function buildRows(used, nodes, widthOf) {
  let y = 4, widest = 0;
  used.forEach((l, i) => {
    l.x = MARGIN;
    l.y = y;
    l.h = ROW_TOP + H + ROW_PAD;
    let x = l.x + LANE_PAD;
    for (const id of l.items) {
      const w = Math.max(W, widthOf ? widthOf(id) : W);
      nodes.set(id, { x, y: y + ROW_TOP, lane: i, w });
      x += w + ROW_GAP;
    }
    l.w = x - ROW_GAP + LANE_PAD - l.x;
    widest = Math.max(widest, l.w);
    y += l.h + ROW_LANE_GAP;
  });
  if (!used.length) return { width: 2 * MARGIN, height: 2 * MARGIN, lanes: used, nodes, direction: "vertical" };
  for (const l of used) l.w = widest;
  return { width: widest + 2 * MARGIN, height: y - ROW_LANE_GAP + 8, lanes: used, nodes, direction: "vertical" };
}

/**
 * Path of an edge from box a to box b (each {x, y, lane}). Horizontal: forward and backward edges leave and enter on facing sides (right and left), same-lane edges loop out to the right.
 * Vertical: to a lane below it leaves the bottom and enters the top, to a lane above the reverse, within a lane it loops under the row.
 * @param {Box} a
 * @param {Box} b
 * @param {Direction} [direction]
 * @returns {string}
 */
function edgePath(a, b, direction = "horizontal") {
  const aw = a.w || W, bw = b.w || W;
  if (direction === "vertical") {
    const ax = a.x + aw / 2, bx = b.x + bw / 2;
    if (a.lane !== b.lane) {
      const down = a.lane < b.lane;
      const y1 = down ? a.y + H : a.y, y2 = down ? b.y : b.y + H, dy = Math.max(40, Math.abs(y2 - y1) / 2) * (down ? 1 : -1);
      return `M${ax},${y1} C${ax},${y1 + dy} ${bx},${y2 - dy} ${bx},${y2}`;
    }
    const y = a.y + H, off = 34 + Math.min(46, Math.abs(ax - bx) / 5);
    return `M${ax},${y} C${ax},${y + off} ${bx},${y + off} ${bx},${y}`;
  }
  const ay = a.y + H / 2, by = b.y + H / 2;
  if (a.lane < b.lane) {
    const x1 = a.x + aw, x2 = b.x, dx = Math.max(40, (x2 - x1) / 2);
    return `M${x1},${ay} C${x1 + dx},${ay} ${x2 - dx},${by} ${x2},${by}`;
  }
  if (a.lane > b.lane) {
    const x1 = a.x, x2 = b.x + bw, dx = Math.max(40, (x1 - x2) / 2);
    return `M${x1},${ay} C${x1 - dx},${ay} ${x2 + dx},${by} ${x2},${by}`;
  }
  const x = a.x + aw, off = 34 + Math.min(46, Math.abs(ay - by) / 5);
  return `M${x},${ay} C${x + off},${ay} ${x + off},${by} ${x},${by}`;
}

module.exports = { W, H, LANE_PAD, LANE_GAP, HEAD, ROW_GAP, ROW_LANE_GAP, ROW_TOP, ROW_PAD, MARGIN, MAX_W, NAME_X, boxWidth, buildScene, edgePath };
