// The chart in rows (the default) or columns: layout.direction from config.json and feature.json, the reader's switch in Settings (remembered, the selection stays),
// the order and the connections in a row, and the picture that follows the chart. OpenSpec change vertical-layout.
import { test, expect } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const bin = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "bin", "mapo.mjs");
test.beforeEach(async ({ page }) => { await page.addInitScript(() => { try { localStorage.setItem("mapo-help-seen", "1"); } catch (_) { /* no storage */ } }); });

/**
 * A map of two lanes: G with three components written leaf first (the order by calls puts a1, a2, a3 left to right) and H with one,
 * and an edge from the first of G to the one of H.
 * @param {{ config?: object, feature?: object }} [layouts] the `layout` of config.json and of feature.json
 */
function build({ config, feature } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mapo-e2e-vertical-"));
  const data = path.join(dir, ".mapo");
  fs.mkdirSync(path.join(data, "features", "v"), { recursive: true });
  fs.writeFileSync(path.join(data, "config.json"), JSON.stringify({ repo: "..", theme: { graph: { style: "flat" } }, ...(config ? { layout: config } : {}) }));
  const c = (id, group) => ({ id, name: id, kind: "function", group, planned: "new", role: id });
  fs.writeFileSync(path.join(data, "features", "v", "feature.json"), JSON.stringify({
    id: "v", title: "Vertical", groups: [{ id: "g", label: "G" }, { id: "h", label: "H" }],
    components: [c("a3", "g"), c("a2", "g"), c("a1", "g"), c("h1", "h")],
    edges: [{ from: "a1", to: "a2", type: "calls" }, { from: "a2", to: "a3", type: "calls" }, { from: "a1", to: "h1", type: "calls" }],
    ...(feature ? { layout: feature } : {}),
  }));
  execFileSync("node", [bin, "--dir", data, "--repo", dir, "build", "v"], { cwd: dir, stdio: "pipe" });
  return pathToFileURL(path.join(data, "dist", "v.html")).href;
}

/** Where each box is drawn, by name: the translate of its group. @param {import("@playwright/test").Page} page */
const places = (page) => page.locator("g.node").evaluateAll((nodes) => Object.fromEntries(nodes.map((n) => {
  const m = /translate\(([\d.]+),([\d.]+)\)/.exec(n.getAttribute("transform") ?? "");
  return [n.querySelector(".name")?.textContent ?? "", { x: Number(m?.[1]), y: Number(m?.[2]), w: Number(n.querySelector(".box")?.getAttribute("width")) }];
})));
/** The rectangles of the lanes, in order. @param {import("@playwright/test").Page} page */
const lanes = (page) => page.locator("rect.lane-bg").evaluateAll((rs) => rs.map((r) => ({ x: Number(r.getAttribute("x")), y: Number(r.getAttribute("y")), w: Number(r.getAttribute("width")), h: Number(r.getAttribute("height")) })));
const directionSelect = (page) => page.locator("#settings-panel select").filter({ has: page.locator('option[value="vertical"]') });
const setDirection = async (page, value) => {
  if (!(await page.locator("#settings-panel").isVisible())) await page.locator("#settings-btn").click();
  await directionSelect(page).selectOption(value);
};

test("a map is vertical unless it says otherwise: a lane is a row, the callers to the left", async ({ page }) => {
  await page.goto(build());
  const p = await places(page);
  expect(p.a1.y).toBe(p.a2.y);
  expect(p.a2.x).toBeGreaterThan(p.a1.x);
  expect(p.h1.y).toBeGreaterThan(p.a1.y);
  const [g, h] = await lanes(page);
  expect(h.y).toBeGreaterThan(g.y);
  expect(h.w).toBe(g.w);
});

test("layout.direction horizontal: a lane is a column, the first box of it at the top", async ({ page }) => {
  await page.goto(build({ config: { direction: "horizontal" } }));
  const p = await places(page);
  expect(p.a1.x).toBe(p.a2.x);
  expect(p.a2.y).toBeGreaterThan(p.a1.y);
  expect(p.h1.x).toBeGreaterThan(p.a1.x);
  const [g, h] = await lanes(page);
  expect(h.x).toBeGreaterThan(g.x);
  expect(g.h).toBe(h.h);
});

test("layout.direction vertical in config.json: a lane is a row, the callers to the left, and every row as wide as the widest", async ({ page }) => {
  await page.goto(build({ config: { direction: "vertical" } }));
  const p = await places(page);
  expect(p.a1.y).toBe(p.a2.y);
  expect(p.a2.y).toBe(p.a3.y);
  expect(p.a2.x).toBeGreaterThan(p.a1.x);
  expect(p.a3.x).toBeGreaterThan(p.a2.x);
  expect(p.h1.y).toBeGreaterThan(p.a1.y);
  expect(p.h1.x).toBe(p.a1.x);
  const [g, h] = await lanes(page);
  expect(h.y).toBeGreaterThan(g.y + g.h);
  expect(h.w).toBe(g.w);
  await expect(page.locator("#graph")).toHaveAttribute("viewBox", new RegExp(`^0 0 ${g.w + 32} `));
});

test("a map's own layout.direction wins over the folder's", async ({ page }) => {
  await page.goto(build({ config: { direction: "vertical" }, feature: { direction: "horizontal" } }));
  const p = await places(page);
  expect(p.a1.x).toBe(p.a2.x);
});

test("a connection to a lane below leaves the bottom of the box and enters the top of the other", async ({ page }) => {
  await page.goto(build({ config: { direction: "vertical" } }));
  const p = await places(page);
  const ds = await page.locator("path.edge").evaluateAll((ps) => ps.map((e) => e.getAttribute("d") ?? ""));
  const cross = ds.find((d) => d.endsWith(`${p.h1.x + p.h1.w / 2},${p.h1.y}`));
  expect(cross, "an edge ends at the top middle of h1").toBeTruthy();
  expect(cross).toMatch(new RegExp(`^M${p.a1.x + p.a1.w / 2},${p.a1.y + 66} C`));        // and leaves the bottom middle of a1
});

test("the reader switches the direction in Settings: the chart is drawn again, the selection stays, and it is remembered", async ({ page }) => {
  const url = build({ config: { direction: "horizontal" } });
  await page.goto(url);
  await page.locator('g.node[aria-label^="a2,"]').focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("g.node.sel")).toHaveCount(1);
  await setDirection(page, "vertical");
  const p = await places(page);
  expect(p.a1.y).toBe(p.a2.y);
  await expect(page.locator("g.node.sel .name")).toHaveText("a2");
  await expect(page.locator("path.edge")).toHaveCount(3);                         // drawn again, not added to the old ones
  await expect(page.locator("g.node")).toHaveCount(4);
  await page.reload();
  expect((await places(page)).a1.y).toBe((await places(page)).a2.y);             // still vertical
  await setDirection(page, "");                                                  // the map's own: horizontal
  const q = await places(page);
  expect(q.a1.x).toBe(q.a2.x);
});

test("the reader's choice wins over the map's, and the help says where a caller stands", async ({ page }) => {
  await page.goto(build({ config: { direction: "vertical" } }));
  await setDirection(page, "horizontal");
  const p = await places(page);
  expect(p.a1.x).toBe(p.a2.x);
  await page.locator("#help-btn").click();
  await expect(page.locator("#help")).toContainText("the callers stand above what they call");
  await page.keyboard.press("Escape");
  await setDirection(page, "vertical");
  await page.locator("#help-btn").click();
  await expect(page.locator("#help")).toContainText("the callers stand to the left of what they call");
});

test("the picture follows the chart: a vertical chart is exported in rows", async ({ page }) => {
  await page.goto(build({ config: { direction: "vertical" } }));
  const svg = await page.evaluate(() => /** @type {any} */ (window).MapoApp.views.export.exportImage({ format: "svg", scale: 1, theme: "light", transparent: false, footer: false, legend: false, select: null, flow: null, edges: null, mode: "rest", scheme: "page" }).then((r) => r.svg));
  const boxes = [...svg.matchAll(/<g[^>]*transform="translate\(([\d.]+),([\d.]+)\)"/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));
  expect(boxes.length).toBeGreaterThanOrEqual(4);
  const ys = new Set(boxes.map((b) => b.y));
  expect(ys.size).toBe(2);                                                        // two rows
});
