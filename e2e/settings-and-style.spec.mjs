// Settings: reading, the graph look, the light/dark switch.
import { test, expect, node } from "./helpers.mjs";

const open = async (page) => { await page.locator("#settings-btn").click(); await expect(page.locator("#settings-panel")).toBeVisible(); };
const lookSelect = (page) => page.locator("#settings-panel select").filter({ has: page.locator('option[value="crisp"]') });
/** The page's theme says "flat" (every effect off), so the cards are switched on here, as a reader does under Details. */
const cardsOn = async (page) => {
  await page.locator("#settings-panel summary", { hasText: /^Details$/ }).click();
  await page.locator("#settings-panel label.check", { hasText: /^Cards$/ }).locator("input").check();
  await expect(page.locator("body")).toHaveClass(/fx-cards/);
};
const radius = (page) => page.locator("g.node .box").first().evaluate((b) => getComputedStyle(b).rx);

test("Settings opens from the gear and closes with Escape, the gear says whether it is open", async ({ page }) => {
  await open(page);
  await expect(page.locator("#settings-btn")).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#settings-panel")).toContainText(/graph look/i);
  await page.keyboard.press("Escape");
  await expect(page.locator("#settings-panel")).toBeHidden();
  await expect(page.locator("#settings-btn")).toHaveAttribute("aria-expanded", "false");
});

test("the look can be switched, the cards are drawn again in it, and the choice survives a reload", async ({ page }) => {
  await open(page);
  await expect(page.locator("html")).toHaveAttribute("data-graph", "modern");   // the page's theme says "flat", an older name for modern
  await cardsOn(page);
  await expect(page.locator("body")).toHaveClass(/l-soft/);
  const seen = {};
  for (const look of ["crisp", "bold", "band", "soft"]) {
    await lookSelect(page).selectOption(look);
    await expect(page.locator("body")).toHaveClass(new RegExp(`l-${look}`));
    await expect(page.locator("body")).not.toHaveClass(look === "soft" ? /l-crisp/ : /l-soft/);
    seen[look] = await radius(page);
  }
  expect(seen.soft).toBe("13px");
  expect(seen.crisp).toBe("5px");
  expect(seen.band).toBe("3px");
  expect(new Set(Object.values(seen)).size, "each look draws the cards differently").toBe(4);
  await lookSelect(page).selectOption("bold");
  await page.reload();
  await expect(page.locator("body")).toHaveClass(/l-bold/);
});

test("the look changes only how the cards are drawn: the same boxes in the same places", async ({ page }) => {
  await open(page);
  await cardsOn(page);
  const placed = () => page.locator("g.node").evaluateAll((ns) => ns.map((n) => n.getAttribute("transform")));
  const before = await placed();
  for (const look of ["crisp", "bold", "band"]) {
    await lookSelect(page).selectOption(look);
    await expect(page.locator("body")).toHaveClass(new RegExp(`l-${look}`));
    expect(await placed(), look).toEqual(before);
  }
});

test("a theme.css rule on body changes one measure in any look", async ({ page }) => {
  await open(page);
  await cardsOn(page);
  await page.addStyleTag({ content: "body { --card-r: 2px; }" });
  for (const look of ["soft", "crisp", "bold", "band"]) {
    await lookSelect(page).selectOption(look);
    await expect(page.locator("body")).toHaveClass(new RegExp(`l-${look}`));
    expect(await radius(page), look).toBe("2px");
  }
});

test("in every look a component can still be selected", async ({ page }) => {
  await open(page);
  await cardsOn(page);
  for (const look of ["soft", "crisp", "bold", "band"]) {
    await lookSelect(page).selectOption(look);
    await page.keyboard.press("Escape");
    await node(page, "alpha").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#detail h2")).toBeVisible();
    await page.keyboard.press("Escape");
    await open(page);
  }
});

test("a stored choice of the orbs (the immersive style, now gone) is read as modern", async ({ page }) => {
  await page.evaluate(() => localStorage.setItem("mapo-graph-style", JSON.stringify({ style: "immersive", orbs: { caption: "below" } })));
  await page.reload();
  await expect(page.locator("body")).toHaveClass(/g-modern/);
  await expect(page.locator("body")).toHaveClass(/l-soft/);
  await expect(page.locator("g.node").first()).toBeVisible();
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
