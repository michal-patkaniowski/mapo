// Settings: reading, the graph style, the light/dark switch.
import { test, expect, node } from "./helpers.mjs";

const open = async (page) => { await page.locator("#settings-btn").click(); await expect(page.locator("#settings-panel")).toBeVisible(); };
const styleSelect = (page) => page.locator("#settings-panel select").filter({ has: page.locator('option[value="immersive"]') });

test("Settings opens from the gear and closes with Escape, the gear says whether it is open", async ({ page }) => {
  await open(page);
  await expect(page.locator("#settings-btn")).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#settings-panel")).toContainText(/graph style/i);
  await page.keyboard.press("Escape");
  await expect(page.locator("#settings-panel")).toBeHidden();
  await expect(page.locator("#settings-btn")).toHaveAttribute("aria-expanded", "false");
});

test("the graph style can be switched, the graph is drawn again in it, and the choice survives a reload", async ({ page }) => {
  await open(page);
  await expect(page.locator("html")).toHaveAttribute("data-graph", "modern");   // the page's theme says "flat", an older name for modern
  for (const style of ["modern", "immersive", "modern"]) {
    await styleSelect(page).selectOption(style);
    await expect(page.locator("body")).toHaveClass(new RegExp(`g-${style}`));
  }
  await styleSelect(page).selectOption("immersive");
  await page.reload();
  await expect(page.locator("body")).toHaveClass(/g-immersive/);
});

test("in the modern and immersive styles a component can still be selected", async ({ page }) => {
  await open(page);
  for (const style of ["modern", "immersive"]) {
    await styleSelect(page).selectOption(style);
    await page.keyboard.press("Escape");
    // by keyboard: the orbs move under a pointer (and in that style the boxes are hidden, the orbs are what is focused)
    await (style === "immersive" ? page.locator(".o-orb").first() : node(page, "alpha")).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#detail h2")).toBeVisible();
    await page.keyboard.press("Escape");
    await open(page);
  }
});

test("W wraps long lines in code and diffs, and the Settings checkbox follows", async ({ page }) => {
  await node(page, "alpha").click();
  await page.keyboard.press("w");
  await open(page);
  await expect(page.getByLabel("Wrap long lines in code and diffs")).toBeChecked();
});

test("the light/dark button switches the theme on the page", async ({ page }) => {
  const before = await page.locator("html").getAttribute("data-theme");
  await page.locator("#theme").click();
  const after = await page.locator("html").getAttribute("data-theme");
  expect(after).not.toBe(before);
  expect(["light", "dark"]).toContain(after);
});

test("the orbs: a quiet disc for each component, and the one under the pointer opens a card with what the chart's box says", async ({ page }) => {
  await open(page);
  await styleSelect(page).selectOption("immersive");
  await page.keyboard.press("Escape");
  const orbs = page.locator(".o-orb");
  await expect(orbs).toHaveCount(7);
  await expect(page.locator("#orbs")).toHaveClass(/look-quiet/);
  await expect(page.locator("#orbs")).toHaveClass(/cap-below/);
  await expect(page.locator(".o-card .oc-title")).toHaveCount(0);
  await page.waitForTimeout(3000);                                                   // the orbs arrive from the back at the start
  const alpha = orbs.filter({ hasText: "alpha" }).first();
  await alpha.hover();
  await expect(page.locator(".o-card .oc-title")).toHaveText("alpha");
  await expect(page.locator(".o-card")).toContainText("function · modified");
  await expect(page.locator(".o-card")).toContainText(/change · \d+ lines?/);
  // the others stay readable while one is looked at
  const faded = await orbs.evaluateAll((os) => os.map((o) => Number(getComputedStyle(o).opacity)));
  expect(Math.min(...faded)).toBeGreaterThanOrEqual(0.5);
  await page.mouse.move(5, 300);
  await expect(page.locator(".o-card .oc-title")).toHaveCount(0);
});
