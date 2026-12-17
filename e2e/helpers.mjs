import { test as base, expect } from "@playwright/test";

/** The first visit shows "How to read this" by itself; most tests are about something else, so they say it has been seen. @param {import("@playwright/test").Page} page */
export async function skipHelp(page) {
  await page.addInitScript(() => { try { localStorage.setItem("mapo-help-seen", "1"); } catch (_) { /* no storage: the dialog opens */ } });
}

/**
 * A test whose page is opened on a built map (the address is in the environment variable) and fails on any script error or console error.
 * @param {string} variable
 */
function pageTest(variable) {
  return base.extend({
  page: async ({ page }, use) => {
    await skipHelp(page);
    /** @type {string[]} */
    const problems = [];
    page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error") problems.push(`console.error: ${m.text()}`); });
    await page.goto(/** @type {string} */ (process.env[variable])); // set by e2e/global-setup.mjs
    await expect(page.locator("g.node").first()).toBeVisible();
    await use(page);
    expect(problems, "the page reported errors").toEqual([]);
  },
  });
}
/** The fixture map. */
export const test = pageTest("MAPO_E2E_PAGE");
/** The same map built with thread files (conversations by two authors in them). */
export const threadsTest = pageTest("MAPO_E2E_PAGE_THREADS");
export { expect };

/** @typedef {import("@playwright/test").Page} Page */

/**
 * Opens a component by the keyboard (focus the box, Enter). The card of the one before stands beside its box and can cover the next, so a click would land on the card.
 * @param {Page} page @param {string} name
 */
export async function open(page, name) {
  await node(page, name).focus();
  await page.keyboard.press("Enter");
}
/** @param {Page} page @param {string} name */
export const node = (page, name) => page.locator("g.node", { hasText: name }).first();
/** @param {Page} page */
export const hash = (page) => page.evaluate(() => location.hash);
/** @param {Page} page @param {string} name */
export const tab = (page, name) => page.locator("#tabs button", { hasText: name });
/** @param {Page} page @param {string} name */
export const detailTab = (page, name) => page.locator("#detail .dtabs button", { hasText: name });
/** @param {Page} page */
export const back = (page) => page.getByRole("button", { name: "Back to the previous item" });
/** @param {Page} page */
export const forward = (page) => page.getByRole("button", { name: "Forward to the next item" });
