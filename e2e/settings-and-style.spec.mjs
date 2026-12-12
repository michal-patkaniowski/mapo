// Settings: layout, reading, the graph style, the light/dark switch.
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
    await expect(page.locator("#detail h2")).not.toContainText("How to read this");
    await page.keyboard.press("Escape");
    await open(page);
  }
});

test("the dock choices move the panels: Details on the left puts it before the graph, Reset brings it back", async ({ page }) => {
  const x = (sel) => page.locator(sel).evaluate((e) => e.getBoundingClientRect().left);
  await open(page);
  const before = await x("#detail");
  await page.locator("#settings-panel select").nth(1).selectOption("left");
  expect(await x("#detail")).toBeLessThan(before);
  await page.getByRole("button", { name: "Reset layout and reading options" }).click();
  expect(Math.abs((await x("#detail")) - before)).toBeLessThan(2);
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
