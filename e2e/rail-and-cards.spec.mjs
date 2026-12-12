// The page without panels: the rail and the list it opens, the card for what is selected, and the help dialog.
import { test, expect, node, tab, hash } from "./helpers.mjs";
import { test as plain, expect as expectPlain } from "@playwright/test";

test("the rail opens a list over the chart, the same button closes it, and Esc closes it when nothing is selected", async ({ page }) => {
  await expect(page.locator("#flyout")).toBeHidden();
  await tab(page, "Questions").click();
  await expect(page.locator("#flyout")).toBeVisible();
  await expect(page.locator("#flyout-title")).toHaveText("Questions");
  await tab(page, "Risks").click();
  await expect(page.locator("#flyout-title")).toHaveText("Risks");                   // another button changes the list
  await tab(page, "Risks").click();
  await expect(page.locator("#flyout")).toBeHidden();                                // the same one closes it
  await tab(page, "Spec").click();
  await page.locator("#flyout-close").click();
  await expect(page.locator("#flyout")).toBeHidden();
  await tab(page, "Flows").click();
  await page.keyboard.press("Escape");
  await expect(page.locator("#flyout")).toBeHidden();
});

test("the chart keeps the whole window: the list floats over it, and the card is there only while something is selected", async ({ page }) => {
  const chart = await page.locator("#chart").boundingBox();
  const canvas = await page.locator("#canvas").boundingBox();
  expect(canvas?.width).toBeCloseTo(chart?.width ?? 0, 0);
  await tab(page, "Questions").click();
  await page.locator("#tabpanel").getByText("Should the cache expire?").click();
  expect(await hash(page)).toMatch(/^#question:Q1/);
  await expect(page.locator("#detail")).toBeVisible();
  await expect(page.locator("#flyout")).toBeVisible();                               // choosing from the list leaves the list open
  expect((await page.locator("#canvas").boundingBox())?.width).toBeCloseTo(canvas?.width ?? 0, 0);
  await page.keyboard.press("Escape");                                               // the card first ...
  await expect(page.locator("#detail")).toBeHidden();
  await expect(page.locator("#flyout")).toBeVisible();
  await page.keyboard.press("Escape");                                               // ... then the list
  await expect(page.locator("#flyout")).toBeHidden();
});

test("the rail shows the names when expanded, and remembers it", async ({ page }) => {
  const width = () => page.locator("#rail").evaluate((e) => e.getBoundingClientRect().width);
  const narrow = await width();
  await page.locator("#rail-toggle").click();
  await expect(page.locator("#rail-toggle")).toHaveAttribute("aria-pressed", "true");
  expect(await width()).toBeGreaterThan(narrow + 80);
  const label = () => page.locator("#tabs .lbl").first().evaluate((e) => e.getBoundingClientRect().width);
  expect(await label()).toBeGreaterThan(30);
  await page.reload();
  expect(await label()).toBeGreaterThan(30);
  await page.locator("#rail-toggle").click();
  expect(await label()).toBeLessThanOrEqual(1);          // still there for a screen reader, not drawn
});

test("the ? button and the title open How to read this in a dialog; Esc closes it and the focus returns", async ({ page }) => {
  await expect(page.locator("#help")).toBeHidden();
  await page.locator("#help-btn").click();
  await expect(page.locator("#help")).toBeVisible();
  await expect(page.locator("#help h2")).toHaveText("How to read this");
  await page.keyboard.press("Escape");
  await expect(page.locator("#help")).toBeHidden();
  await expect(page.locator("#help-btn")).toBeFocused();
  await page.locator("#title").click();
  await expect(page.locator("#help")).toBeVisible();
  await page.locator("#help .help-close").click();
  await expect(page.locator("#help")).toBeHidden();
});

test("selecting a component puts it in the middle of what the cards leave free (when the chart is big enough to move)", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 800 });
  for (let i = 0; i < 6; i++) await page.locator("#zoomIn").click();
  await tab(page, "Questions").click();
  // a box in the last lane: one near the left edge cannot be scrolled to the middle, there is nothing to its left
  const name = await page.locator("g.node").evaluateAll((ns) => ns.map((n) => ({ x: Number(/translate\(([\d.]+)/.exec(n.getAttribute("transform") ?? "")?.[1]), name: n.querySelector(".name")?.textContent ?? "" })).sort((a, b) => b.x - a.x)[0].name);
  await node(page, name).focus();                                                    // (by keyboard: the list may cover the box)
  await page.keyboard.press("Enter");
  await expect(page.locator("#detail")).toBeVisible();
  await page.waitForTimeout(700);                                                    // the chart scrolls smoothly
  const [n, fly, det] = await Promise.all([node(page, name).boundingBox(), page.locator("#flyout").boundingBox(), page.locator("#detail").boundingBox()]);
  const free = { left: (fly?.x ?? 0) + (fly?.width ?? 0), right: det?.x ?? 0 };
  const middle = (n?.x ?? 0) + (n?.width ?? 0) / 2;
  expect(middle).toBeGreaterThan(free.left);
  expect(middle).toBeLessThan(free.right);
});

plain("the first visit opens How to read this by itself, once", async ({ page }) => {
  await page.goto(process.env.MAPO_E2E_PAGE ?? "");
  await expectPlain(page.locator("#help")).toBeVisible();
  await page.keyboard.press("Escape");
  await expectPlain(page.locator("#help")).toBeHidden();
  await page.reload();
  await expectPlain(page.locator("g.node").first()).toBeVisible();
  await expectPlain(page.locator("#help")).toBeHidden();
});
