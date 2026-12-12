// The left panel's tabs, and walking a flow.
import { test, expect, hash, tab } from "./helpers.mjs";

test("each tab lists its items, and an item selects what it is about", async ({ page }) => {
  await tab(page, "Questions").click();
  await expect(page.locator("#tabpanel")).toContainText("Should the cache expire?");
  await page.locator("#tabpanel").getByText("Should the cache expire?").click();
  expect(await hash(page)).toMatch(/^#question:Q1/);
  await expect(page.locator("#detail")).toContainText("Should the cache expire?");

  await tab(page, "Risks").click();
  await expect(page.locator("#tabpanel")).toContainText("The store may grow without limit");
  await tab(page, "Spec").click();
  await expect(page.locator("#tabpanel")).toContainText("A request is answered from the store");
  await tab(page, "Commits").click();
  await expect(page.locator("#tabpanel")).toContainText("feat: the api and a store");
  await tab(page, "Drift").click();
  await expect(page.locator("#tabpanel")).not.toBeEmpty();
});

test("the tab chosen is the one marked", async ({ page }) => {
  await tab(page, "Risks").click();
  await expect(tab(page, "Risks")).toHaveAttribute("aria-selected", "true");
  await expect(tab(page, "Questions")).toHaveAttribute("aria-selected", "false");
});

test("a flow opens its bar, the arrow keys and buttons step through it, and closing it leaves the flow", async ({ page }) => {
  await tab(page, "Flows").click();
  await page.locator("#tabpanel").getByText("A request").first().click();
  await expect(page.locator("#flowbar")).toBeVisible();
  expect(await hash(page)).toBe("#flow:F1");

  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#flowbar")).toContainText("step 1 of 2");
  expect(await hash(page)).toBe("#step:F1.s1");
  await expect(page.locator("#detail")).toContainText("alpha");

  await page.getByRole("button", { name: "Next step" }).click();
  await expect(page.locator("#flowbar")).toContainText("step 2 of 2");
  await expect(page.getByRole("button", { name: "Next step" })).toBeDisabled();

  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("#flowbar")).toContainText("step 1 of 2");

  await page.getByRole("button", { name: "Close flow" }).click();
  await expect(page.locator("#flowbar")).toBeHidden();
});
