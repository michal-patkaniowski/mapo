// The way back: the trail of what was looked at, the browser's history, and the keys.
import { test, expect, node, hash, back, forward } from "./helpers.mjs";

test("Back and Forward walk the trail of what was selected", async ({ page }) => {
  await node(page, "alpha").click();
  await node(page, "store").click();
  await node(page, "gamma").click();
  expect(await hash(page)).toBe("#component:gamma");

  await back(page).click();
  await expect(page.locator("#detail h2")).toContainText("store");
  expect(await hash(page)).toBe("#component:store");
  await back(page).click();
  await expect(page.locator("#detail h2")).toContainText("alpha");
  await forward(page).click();
  await expect(page.locator("#detail h2")).toContainText("store");
});

test("the browser's own Back button does the same (the page writes history entries)", async ({ page }) => {
  await node(page, "alpha").click();
  await node(page, "store").click();
  await page.goBack();
  await expect(page.locator("#detail h2")).toContainText("alpha");
  await page.goForward();
  await expect(page.locator("#detail h2")).toContainText("store");
});

test("the recent list opens and picks an earlier item", async ({ page }) => {
  await node(page, "alpha").click();
  await node(page, "store").click();
  await page.locator("#recent-btn").click();
  await expect(page.locator("#recent")).toBeVisible();
  await page.locator("#recent").getByText("alpha").first().click();
  await expect(page.locator("#detail h2")).toContainText("alpha");
});

test("keys: Backspace goes back, Shift+Backspace forward, Escape clears the selection", async ({ page }) => {
  await node(page, "alpha").click();
  await node(page, "store").click();
  await page.keyboard.press("Backspace");
  await expect(page.locator("#detail h2")).toContainText("alpha");
  await page.keyboard.press("Shift+Backspace");
  await expect(page.locator("#detail h2")).toContainText("store");
  await page.keyboard.press("Escape");
  await expect(page.locator("#detail")).toContainText("How to read this");
  expect(await hash(page)).toBe("");
  await page.keyboard.press("Backspace");
  await expect(page.locator("#detail h2")).toContainText("store");
});

test("keys: / goes to the search box, but typing in it does not trigger the other keys", async ({ page }) => {
  await page.keyboard.press("/");
  await expect(page.locator("#search")).toBeFocused();
  await page.keyboard.type("w?");
  await expect(page.locator("#search")).toHaveValue("w?");
  await expect(page.locator("#settings-panel")).toBeHidden();
});

test("keys: ? opens the list of keys in Settings, Escape closes it", async ({ page }) => {
  await page.keyboard.press("?");
  await expect(page.locator("#settings-panel")).toBeVisible();
  await expect(page.locator("#settings-panel")).toContainText("Keys the page understands");
  await page.keyboard.press("Escape");
  await expect(page.locator("#settings-panel")).toBeHidden();
});

test("keys: Enter on a focused graph node opens it", async ({ page }) => {
  await node(page, "gamma").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#detail h2")).toContainText("gamma");
});

test("a reload comes back to the same item, from the address", async ({ page }) => {
  await node(page, "store").click();
  await page.reload();
  await expect(page.locator("#detail h2")).toContainText("store");
});
