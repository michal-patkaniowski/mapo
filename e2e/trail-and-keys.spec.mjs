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
  await expect(page.locator("#detail")).toBeHidden();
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

// ── what the trail keeps about a stop, and the ways a stop is reached ────────────────────────────

test("a stop remembers the details tab: Back to a component shows the Code tab it was left on", async ({ page }) => {
  await node(page, "alpha").click();
  await page.locator("#detail .dtabs button", { hasText: "Code" }).click();
  await expect(page.locator("#detail .code")).toBeVisible();
  await node(page, "store").click();
  await back(page).click();
  await expect(page.locator("#detail h2")).toContainText("alpha");
  await expect(page.locator("#detail .code")).toBeVisible();
});

test("a flow is one stop however many steps are walked: Back leaves the flow, Forward returns to the step it was left on", async ({ page }) => {
  await node(page, "alpha").click();
  await page.locator("#tabs button", { hasText: "Flows" }).click();
  await page.locator("#tabpanel").getByText("A request").first().click();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#flowbar")).toContainText("step 2 of 2");
  await page.goBack();
  await expect(page.locator("#flowbar")).toBeHidden();
  await expect(page.locator("#detail h2")).toContainText("alpha");
  await page.goForward();
  await expect(page.locator("#flowbar")).toContainText("step 2 of 2");
  expect(await hash(page)).toBe("#step:F1.s2");
});

test("a reload in the middle of a flow comes back to the same step", async ({ page }) => {
  await page.locator("#tabs button", { hasText: "Flows" }).click();
  await page.locator("#tabpanel").getByText("A request").first().click();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.reload();
  await expect(page.locator("#flowbar")).toContainText("step 2 of 2");
  expect(await hash(page)).toBe("#step:F1.s2");
});

test("an address typed in (the hash changed from outside) becomes a stop of its own", async ({ page }) => {
  await node(page, "alpha").click();
  await page.evaluate(() => { location.hash = "#component:gamma"; });
  await expect(page.locator("#detail h2")).toContainText("gamma");
  await back(page).click();
  await expect(page.locator("#detail h2")).toContainText("alpha");
});

test("an address the page cannot make sense of shows nothing selected instead of an error", async ({ page }) => {
  await page.evaluate(() => { location.hash = "#component:no-such-thing"; });
  await expect(page.locator("#detail")).toBeHidden();
});

test("Escape closes the recent list first and leaves the selection alone", async ({ page }) => {
  await node(page, "alpha").click();
  await node(page, "store").click();
  await page.locator("#recent-btn").click();
  await expect(page.locator("#recent")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#recent")).toBeHidden();
  await expect(page.locator("#detail h2")).toContainText("store");
});

test("the card's Back and Forward buttons are disabled where there is nowhere to go; Back to nothing closes the card, the key brings it back", async ({ page }) => {
  await node(page, "alpha").click();
  await expect(back(page)).toBeEnabled();      // back to nothing selected
  await expect(forward(page)).toBeDisabled();
  await back(page).click();
  await expect(page.locator("#detail")).toBeHidden();    // nothing selected, so no card and no buttons
  await page.keyboard.press("Shift+Backspace");
  await expect(page.locator("#detail h2")).toContainText("alpha");
  await expect(forward(page)).toBeDisabled();
});

test("selecting the same thing twice does not add a stop", async ({ page }) => {
  await node(page, "alpha").click();
  await node(page, "alpha").click();
  await back(page).click();
  await expect(page.locator("#detail")).toBeHidden();
});
