// What a reader sees of the chart itself: whole names, the others staying readable, dragging and the wheel instead of scrollbars,
// the view kept across a reload, and the tab kept from one component to the next.
import { test, expect, node, open, detailTab, skipHelp } from "./helpers.mjs";
import { test as plain, expect as expectPlain } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const bin = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "bin", "mapo.mjs");
plain.beforeEach(async ({ page }) => { await skipHelp(page); });

/** @param {import("@playwright/test").Locator} loc the box of an element on the page; a test fails if it is not drawn */
async function bounds(loc) {
  const b = await loc.boundingBox();
  if (!b) throw new Error("not drawn");
  return b;
}
const LONG = "a_component_named_in_a_way_that_needs_much_more_room_than_a_box_of_the_old_size_had";

/** Builds a map with one component whose name is long, and returns the page's address. `theme` is the config's theme: {} for the defaults. */
function buildLong(/** @type {object} */ theme = { graph: { style: "flat" } }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mapo-e2e-long-"));
  const data = path.join(dir, ".mapo");
  fs.mkdirSync(path.join(data, "features", "l"), { recursive: true });
  fs.writeFileSync(path.join(data, "config.json"), JSON.stringify({ repo: "..", theme }));
  const c = (id, name, group) => ({ id, name, kind: "function", group, planned: "new", role: name });
  fs.writeFileSync(path.join(data, "features", "l", "feature.json"), JSON.stringify({
    id: "l", title: "Long", groups: [{ id: "g", label: "G" }, { id: "h", label: "H" }],
    components: [c("short", "short", "h"), c("long", LONG, "g")],
    edges: [{ from: "short", to: "long", type: "calls" }],
  }));
  execFileSync("node", [bin, "--dir", data, "--repo", dir, "build", "l"], { cwd: dir, stdio: "pipe" });
  return pathToFileURL(path.join(data, "dist", "l.html")).href;
}

plain("a long name is shown whole: the box is as wide as it needs, and the name is not cut", async ({ page }) => {
  await page.goto(buildLong());
  const long = page.locator("g.node", { hasText: "a_component_named" }).first();
  await expectPlain(long.locator(".name")).toHaveText(LONG);
  const [box, name] = await Promise.all([bounds(long.locator(".box")), bounds(long.locator(".name"))]);
  expectPlain(name.x + name.width).toBeLessThanOrEqual(box.x + box.width);
  const short = await bounds(page.locator("g.node", { hasText: "short" }).first().locator(".box"));
  expectPlain(box.width, "the box grew for the long name").toBeGreaterThan(short.width);
});

test("the components that are not selected stay readable", async ({ page }) => {
  await node(page, "alpha").click();
  const dimmed = page.locator("g.node.dim").first();
  await expect(dimmed).toBeVisible();
  expect(Number(await dimmed.evaluate((n) => getComputedStyle(n).opacity))).toBeGreaterThanOrEqual(0.5);
});

test("dragging the chart pans it, and a drag does not select the box it ended on", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 600 });
  for (let i = 0; i < 6; i++) await page.locator("#zoomIn").click();
  const canvas = page.locator("#canvas");
  expect(await canvas.evaluate((c) => c.scrollWidth > c.clientWidth || c.scrollHeight > c.clientHeight)).toBe(true);
  expect(await canvas.evaluate((c) => getComputedStyle(c).scrollbarWidth)).toBe("none");       // it scrolls, but shows no scrollbars
  const before = await canvas.evaluate((c) => [c.scrollLeft, c.scrollTop]);
  const b = await bounds(canvas);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 - 120, b.y + b.height / 2 - 80, { steps: 6 });
  await page.mouse.up();
  const after = await canvas.evaluate((c) => [c.scrollLeft, c.scrollTop]);
  expect(after[0] > before[0] || after[1] > before[1], "the chart moved with the pointer").toBe(true);
  expect(await page.evaluate(() => location.hash), "nothing was selected by the drag").toBe("");
});

test("Ctrl + wheel zooms, and the zoom survives a reload", async ({ page }) => {
  const width = () => page.locator("#graph").evaluate((s) => s.getBoundingClientRect().width);
  const w0 = await width();
  const b = await bounds(page.locator("#canvas"));
  await page.mouse.move(b.x + 200, b.y + 150);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -400);
  await page.keyboard.up("Control");
  await expect.poll(width).toBeGreaterThan(w0 * 1.2);
  const w1 = await width();
  await page.waitForTimeout(500);       // the view is saved a moment after it stops moving
  await page.reload();
  await expect(page.locator("g.node").first()).toBeVisible();
  expect(Math.abs((await width()) - w1)).toBeLessThan(2);
  await page.locator("#zoomFit").click();
  await page.waitForTimeout(500);
  await page.reload();
  await expect(page.locator("g.node").first()).toBeVisible();
  expect(await width(), "after Fit, the next visit fits again").not.toBeCloseTo(w1, -1);
});

test("the tab stays across components: on one component's code, the next opens on its code", async ({ page }) => {
  await node(page, "alpha").click();
  await detailTab(page, "Code").click();
  await expect(page.locator("#detail .code")).toBeVisible();
  await open(page, "store");
  await expect(page.locator("#detail h2")).toContainText("store");
  await expect(page.locator("#detail .code, #detail .nocode").first()).toBeVisible();
  expect(await page.evaluate(() => location.hash)).toContain("tab=code");
});

plain("with no theme the map is modern with its effects on: cards, entrance, flow, lights, glow and animated panels, and no camera", async ({ page }) => {
  await page.goto(buildLong({}));
  await expectPlain(page.locator("html")).toHaveAttribute("data-graph", "modern");
  for (const fx of ["cards", "entrance", "flow", "lights", "glow", "panels"]) await expectPlain(page.locator("body")).toHaveClass(new RegExp(`fx-${fx}(\\s|$)`));
  for (const gone of ["parallax", "floor", "fade", "fly"]) await expectPlain(page.locator("body")).not.toHaveClass(new RegExp(`fx-${gone}(\\s|$)`));
  await expectPlain(page.locator("svg#graph > #lights")).toBeAttached();       // (this map has nothing built, so no light has a connection to travel on)
  await expectPlain(page.locator("#cam")).toHaveCount(0);
  // switching the effects off in Settings takes the lights away
  await page.locator("#settings-btn").click();
  await page.locator("#settings-panel summary", { hasText: "Details" }).click();
  await page.getByLabel("Lights travelling on the connections").uncheck();
  await expectPlain(page.locator("#lights")).toHaveCount(0);
});

test("the plain wheel scrolls the chart and does not zoom it; the toggle (and Settings) makes it zoom, and it is remembered", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 500 });
  const canvas = page.locator("#canvas");
  const width = () => page.locator("#graph").evaluate((s) => s.getBoundingClientRect().width);
  const scrolled = () => canvas.evaluate((c) => [c.scrollLeft, c.scrollTop]);
  for (let i = 0; i < 6; i++) await page.locator("#zoomIn").click();
  await canvas.evaluate((c) => { c.scrollTo(0, 0); });
  const w0 = await width();
  const b = await bounds(canvas);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.wheel(0, 200);
  await expect.poll(async () => (await scrolled())[1]).toBeGreaterThan(0);        // the chart moved down
  expect(await width(), "the size did not change").toBe(w0);
  await page.mouse.wheel(150, 0);
  await expect.poll(async () => (await scrolled())[0]).toBeGreaterThan(0);        // and sideways
  await expect(page.locator("#wheelMode")).toHaveAttribute("aria-pressed", "false");
  await page.locator("#wheelMode").click();                                       // now the wheel zooms
  await expect(page.locator("#wheelMode")).toHaveAttribute("aria-pressed", "true");
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.wheel(0, 400);
  await expect.poll(width).toBeLessThan(w0);
  await page.reload();
  await expect(page.locator("#wheelMode")).toHaveAttribute("aria-pressed", "true");       // remembered
  await page.locator("#settings-btn").click();
  const row = page.locator("#settings-panel label.check", { hasText: "mouse wheel zooms" }).locator("input");
  await expect(row).toBeChecked();
  await row.uncheck();
  await expect(page.locator("#wheelMode")).toHaveAttribute("aria-pressed", "false");
});

test("in rows, Fit fits the width and starts at the top", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 400 });
  await page.locator("#zoomFit").click();
  const [cw, sw, top] = await page.evaluate(() => { const c = /** @type {HTMLElement} */ (document.getElementById("canvas")); return [c.clientWidth, document.getElementById("graph")?.getBoundingClientRect().width ?? 0, c.scrollTop]; });
  expect(sw).toBeLessThanOrEqual(cw);
  expect(top).toBe(0);
});
