import { test as base, expect } from "@playwright/test";

/** A page opened on the fixture map that fails the test on any script error or console error. */
export const test = base.extend({
  page: async ({ page }, use) => {
    const problems = [];
    page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error") problems.push(`console.error: ${m.text()}`); });
    await page.goto(process.env.MAPO_E2E_PAGE);
    await expect(page.locator("g.node").first()).toBeVisible();
    await use(page);
    expect(problems, "the page reported errors").toEqual([]);
  },
});
export { expect };

export const node = (page, name) => page.locator("g.node", { hasText: name }).first();
export const hash = (page) => page.evaluate(() => location.hash);
export const tab = (page, name) => page.locator("#tabs button", { hasText: name });
export const detailTab = (page, name) => page.locator("#detail .dtabs button", { hasText: name });
export const back = (page) => page.getByRole("button", { name: "Back to the previous item" });
export const forward = (page) => page.getByRole("button", { name: "Forward to the next item" });
