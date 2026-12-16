// A reader opens a map and looks at one piece.
import { test, expect, node, open, hash, detailTab } from "./helpers.mjs";

test("the map opens: title, one node per component, the tabs with their counts, no errors", async ({ page }) => {
  await expect(page.locator("#title")).toHaveText("Fixture feature");
  await expect(page.locator("g.node")).toHaveCount(7);
  await expect(page.locator("#tabs button")).toHaveText(["Questions(1)", "Risks(1)", "Spec(2)", "Flows(1)", "Commits(2)", "Structure(0)", "Drift(2)", "Notes(0)"]);
  await expect(page.locator("#detail")).toBeHidden();         // nothing is selected, so there is no card
  await page.locator("#help-btn").click();
  await expect(page.locator("#help")).toContainText("How to read this");
  await expect(page.locator("#help")).toContainText("the callers stand to the left of what they call");
});

test("selecting a component shows what it is, puts it in the address, and marks it", async ({ page }) => {
  await node(page, "alpha").click();
  await expect(page.locator("#detail h2")).toContainText("alpha");
  await expect(page.locator("#detail .chiprow").first()).toContainText("Modified");
  await expect(page.locator("#detail")).toContainText("Answers a request.");
  expect(await hash(page)).toBe("#component:alpha");
  await expect(node(page, "alpha")).toHaveClass(/sel/);
});

test("a component's Code tab shows its source with the commit marks, and History its commits", async ({ page }) => {
  await node(page, "alpha").click();
  await detailTab(page, "Code").click();
  await expect(page.locator("#detail .code")).toContainText("export function alpha()");
  await expect(page.locator("#detail .code button.mark.feat").first()).toBeVisible();
  await detailTab(page, "History").click();
  await expect(page.locator("#detail")).toContainText("feat: the api and a store");
});

test("a component with no code yet and one whose path is gone say so", async ({ page }) => {
  await node(page, "cache").click();
  await expect(page.locator("#detail")).toContainText(/no code yet/i);
  await open(page, "lost");       // by the keyboard: the card of the one before can stand over the next box
  await expect(page.locator("#detail")).toContainText(/not found|missing/i);
});

test("the search box narrows the graph to what matches, and clearing it brings everything back", async ({ page }) => {
  await page.locator("#search").fill("stor");
  await expect(page.locator("g.node.dim")).not.toHaveCount(0);
  await expect(node(page, "store")).not.toHaveClass(/dim/);
  await expect(node(page, "gamma")).toHaveClass(/dim/);
  await page.locator("#search").fill("");
  await expect(page.locator("g.node.dim")).toHaveCount(0);
});

test("the open-questions switch dims the components with none", async ({ page }) => {
  await page.locator("#onlyOpen").check();
  await expect(node(page, "cache")).not.toHaveClass(/dim/);
  await expect(node(page, "gamma")).toHaveClass(/dim/);
});

test("zoom in, out and fit change the size of the drawing", async ({ page }) => {
  const width = () => page.locator("#graph").evaluate((s) => s.getBoundingClientRect().width);
  const w0 = await width();
  await page.locator("#zoomIn").click();
  expect(await width()).toBeGreaterThan(w0);
  await page.locator("#zoomOut").click();
  await page.locator("#zoomOut").click();
  expect(await width()).toBeLessThan(w0);
  await page.locator("#zoomFit").click();
  expect(await width()).toBeGreaterThan(0);
});
