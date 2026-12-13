// The page without panels: the rail and the list it opens, the card for what is selected, and the help dialog.
import { test, expect, node, open, tab, hash, detailTab } from "./helpers.mjs";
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

test("selecting a component puts it in the middle of what the list leaves free (when the chart is big enough to move)", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 800 });
  for (let i = 0; i < 6; i++) await page.locator("#zoomIn").click();
  await tab(page, "Questions").click();
  // a box in the last lane: one near the left edge cannot be scrolled to the middle, there is nothing to its left
  const name = await page.locator("g.node").evaluateAll((ns) => ns.map((n) => ({ x: Number(/translate\(([\d.]+)/.exec(n.getAttribute("transform") ?? "")?.[1]), name: n.querySelector(".name")?.textContent ?? "" })).sort((a, b) => b.x - a.x)[0].name);
  await open(page, name);                                                            // (by keyboard: the list may cover the box)
  await expect(page.locator("#detail")).toBeVisible();
  await page.waitForTimeout(700);                                                    // the chart scrolls smoothly
  const [n, fly] = await Promise.all([node(page, name).boundingBox(), page.locator("#flyout").boundingBox()]);
  const middle = (n?.x ?? 0) + (n?.width ?? 0) / 2;
  expect(middle).toBeGreaterThan((fly?.x ?? 0) + (fly?.width ?? 0));
});

/** The box of an element, or a failed test when it is not drawn. @param {import("@playwright/test").Locator} loc */
async function bounds(loc) { const b = await loc.boundingBox(); if (!b) throw new Error("not drawn"); return b; }
const apart = (a, b) => a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;

test("a component's card stands beside its box, never over it, and says on which side", async ({ page }) => {
  await open(page, "alpha");
  await expect(page.locator("#detail")).toBeVisible();
  await expect(page.locator("#detail")).toHaveAttribute("data-place", /^(right|left|below|above)$/);
  expect(apart(await bounds(page.locator("#detail")), await bounds(node(page, "alpha")))).toBe(true);
  const chart = await bounds(page.locator("#chart")), card = await bounds(page.locator("#detail"));
  expect(card.x).toBeGreaterThanOrEqual(chart.x);
  expect(card.x + card.width).toBeLessThanOrEqual(chart.x + chart.width + 1);
  expect(card.y).toBeGreaterThanOrEqual(chart.y);
  expect(card.y + card.height).toBeLessThanOrEqual(chart.y + chart.height + 1);
});

test("the card follows its box when the chart is moved", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 800 });
  for (let i = 0; i < 4; i++) await page.locator("#zoomIn").click();
  await open(page, "store");
  await page.waitForTimeout(700);
  const gap = async () => { const n = await bounds(node(page, "store")), c = await bounds(page.locator("#detail")); return [c.x - n.x, c.y - n.y]; };
  const before = await gap();
  const area = await bounds(page.locator("#canvas"));
  await page.mouse.move(area.x + area.width / 2, area.y + area.height - 30);
  await page.mouse.down();
  await page.mouse.move(area.x + area.width / 2 - 40, area.y + area.height - 70, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  const after = await gap();
  expect(Math.abs(after[0] - before[0])).toBeLessThan(30);       // the card is still where it was against the box
});

test("a card that is not about a box is docked to an edge, on the side with fewer of the boxes it lights", async ({ page }) => {
  await tab(page, "Questions").click();
  await page.locator("#tabpanel").getByText("Should the cache expire?").click();
  await expect(page.locator("#detail")).toHaveAttribute("data-place", /^dock-/);
  const chart = await bounds(page.locator("#chart")), card = await bounds(page.locator("#detail"));
  expect(card.height).toBeGreaterThan(chart.height - 40);          // full height
});

test("the header of a component's card is its box made large; the file and the lines are with the code", async ({ page }) => {
  await open(page, "alpha");
  const head = page.locator("#detail .chead");
  await expect(head.locator("h2")).toHaveText("alpha");
  await expect(head.locator(".csub")).toContainText("function");
  await expect(head.locator(".lede")).toContainText("Answers a request.");
  await expect(head.locator(".chiprow")).toContainText("Modified");
  await expect(page.locator("#detail .loc")).toHaveCount(0);
  await detailTab(page, "Code").click();
  await expect(page.locator("#detail .loc .path")).toContainText("src/");
  await detailTab(page, "History").click();
  await expect(page.locator("#detail .loc .path")).toBeVisible();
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

test("the pointer on a box lights it with its connections as a click would, Enter opens its card, and the card can be dragged by its header", async ({ page }) => {
  const any = page.locator("g.node").first();
  await any.hover();
  await expect(page.locator("g.node.sel")).toHaveCount(1);                       // lit as selected is ...
  await expect(page.locator("g.node.dim").first()).toBeVisible();                 // ... and the others recede
  expect(await page.locator("path.edge.hl").count()).toBeGreaterThan(0);          // its connections are lit
  await expect(page.locator("#detail")).toBeHidden();                             // but hovering opens no card
  await page.mouse.move(2, 2);
  await expect(page.locator("g.node.sel")).toHaveCount(0);                        // and the light goes with the pointer
  await any.hover();
  await page.keyboard.press("Enter");
  await expect(page.locator("#detail")).toBeVisible();                            // Enter shows the details of what the pointer is on
  const head = page.locator("#detail .chead h2").first();
  const at = await page.locator("#detail").boundingBox();
  const grip = await head.boundingBox();
  if (!at || !grip) throw new Error("not drawn");
  await page.mouse.move(grip.x + 4, grip.y + 4);
  await page.mouse.down();
  await page.mouse.move(grip.x + 4 - 120, grip.y + 4 + 60, { steps: 6 });
  await page.mouse.up();
  const moved = await page.locator("#detail").boundingBox();
  expect(Math.round((moved?.x ?? 0) - at.x)).toBe(-120);                          // it went where it was taken
  expect(Math.round((moved?.y ?? 0) - at.y)).toBe(60);
  await head.dblclick();
  const back = await page.locator("#detail").boundingBox();
  expect(Math.round(back?.x ?? 0)).toBe(Math.round(at.x));                        // a double click on the header gives it back to the rules
});

test("a chip in the card's header goes where it says: the one risk or question it counts is opened", async ({ page }) => {
  await open(page, "store");
  await page.locator("#detail .chead .tag.goes", { hasText: "open risk" }).click();
  expect(await hash(page)).toMatch(/^#risk:K1/);
  await expect(page.locator("#detail")).toContainText("The store may grow without limit");
});

/** Takes hold of an element at a point and lets go after moving by (dx, dy). @param {import("@playwright/test").Page} page @param {{ x: number, y: number }} from @param {number} dx @param {number} dy */
async function pull(page, from, dx, dy) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 6 });
  await page.mouse.up();
}

test("the card is made smaller or larger by its edges, keeps its size and place after a reload, and its header gives it back to the rules", async ({ page }) => {
  await open(page, "store");
  const card = page.locator("#detail");
  await expect(card).toBeVisible();
  const at = await card.boundingBox();
  const east = await page.locator(".rz-e").boundingBox();
  if (!at || !east) throw new Error("not drawn");
  await pull(page, { x: east.x + east.width / 2, y: east.y + east.height / 2 }, -80, 0);       // the right edge in by 80
  const narrower = await card.boundingBox();
  expect(Math.round(narrower?.width ?? 0)).toBe(Math.round(at.width) - 80);
  expect(Math.round(narrower?.x ?? 0)).toBe(Math.round(at.x));                                 // pulled by an edge, it stays where it was

  const south = await page.locator(".rz-s").boundingBox();
  if (!south) throw new Error("not drawn");
  await pull(page, { x: south.x + south.width / 2, y: south.y + south.height / 2 }, 0, -60);   // the bottom edge up by 60
  const shorter = await card.boundingBox();
  expect(Math.round(shorter?.height ?? 0)).toBeLessThan(Math.round(at.height));

  await page.reload();
  await expect(card).toBeVisible();
  const kept = await card.boundingBox();
  expect(Math.round(kept?.width ?? 0)).toBe(Math.round(narrower?.width ?? 0));                 // the size, and the place, are the reader's after a reload
  expect(Math.round(kept?.height ?? 0)).toBe(Math.round(shorter?.height ?? 0));
  expect(Math.round(kept?.x ?? 0)).toBe(Math.round(narrower?.x ?? 0));
  expect(Math.round(kept?.y ?? 0)).toBe(Math.round(narrower?.y ?? 0));

  await page.locator("#detail .chead h2").first().dblclick();                                  // the header: back to the rules, size and place
  const back = await card.boundingBox();
  expect(Math.round(back?.width ?? 0)).toBe(Math.round(at.width));
});

test("the card cannot be made smaller than its header needs, nor larger than the chart", async ({ page }) => {
  await open(page, "store");
  const card = page.locator("#detail");
  const se = await page.locator(".rz-se").boundingBox();
  if (!se) throw new Error("not drawn");
  await pull(page, { x: se.x + se.width / 2, y: se.y + se.height / 2 }, -900, -900);
  const small = await card.boundingBox();
  expect(Math.round(small?.width ?? 0)).toBe(300);
  expect(Math.round(small?.height ?? 0)).toBe(160);
  const grown = await page.locator(".rz-se").boundingBox();
  if (!grown) throw new Error("not drawn");
  await pull(page, { x: grown.x + grown.width / 2, y: grown.y + grown.height / 2 }, 3000, 3000);
  const chart = await page.locator("#chart").boundingBox();
  const big = await card.boundingBox();
  expect((big?.x ?? 0) + (big?.width ?? 0)).toBeLessThanOrEqual((chart?.x ?? 0) + (chart?.width ?? 0));
  expect((big?.y ?? 0) + (big?.height ?? 0)).toBeLessThanOrEqual((chart?.y ?? 0) + (chart?.height ?? 0));
});

test("the list can be moved over the chart by its header, is where it was left after a reload, and a double click puts it back", async ({ page }) => {
  await tab(page, "Questions").click();
  const list = page.locator("#flyout");
  await expect(list).toBeVisible();
  const at = await list.boundingBox();
  const head = await page.locator("#flyout .fhead").boundingBox();
  if (!at || !head) throw new Error("not drawn");
  await pull(page, { x: head.x + 24, y: head.y + 10 }, 200, 60);
  const moved = await list.boundingBox();
  expect(Math.round((moved?.x ?? 0) - at.x)).toBe(200);
  expect(Math.round((moved?.y ?? 0) - at.y)).toBe(60);

  await page.reload();
  await tab(page, "Questions").click();
  const kept = await list.boundingBox();
  expect(Math.round(kept?.x ?? 0)).toBe(Math.round(moved?.x ?? 0));
  expect(Math.round(kept?.y ?? 0)).toBe(Math.round(moved?.y ?? 0));

  const h2 = await page.locator("#flyout .fhead").boundingBox();
  if (!h2) throw new Error("not drawn");
  await page.mouse.dblclick(h2.x + 24, h2.y + 10);
  const back = await list.boundingBox();
  expect(Math.round(back?.x ?? 0)).toBe(Math.round(at.x));
  expect(Math.round(back?.y ?? 0)).toBe(Math.round(at.y));
});
