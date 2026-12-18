// Conversations that are in the map's thread files (one file for each author, embedded at build time): shown with who wrote what, an assistant's
// answer drawn as markdown and never as HTML, a colleague's ask left to the colleague, drafts that a file now holds dropped, a reply carried to the assistant.
// The page is the fixture map built with two thread files (e2e/global-setup.mjs): the reader is "Reader One", the colleague "Ola".
import { threadsTest as test, expect, tab } from "./helpers.mjs";

const cards = (page) => page.locator("#tabpanel .notecard");
const thread = (page, id) => page.locator(`#tabpanel .notecard[data-note="${id}"]`);

async function clipboard(page) {
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t) => { /** @type {any} */ (window).__copied = t; } } }));
}

test("the saved conversations are listed with every author's messages in time order, and where each stands", async ({ page }) => {
  await tab(page, "Notes").click();
  await expect(cards(page)).toHaveCount(3);
  await expect(tab(page, "Notes").locator(".n")).toHaveAttribute("data-n", "3");

  const t1 = thread(page, "t1");
  await expect(t1.locator(".msg .who")).toHaveText(["Reader One", "claude, for Reader One", "Ola", "Reader One"]);
  await expect(t1.locator(".tag.goes")).toHaveText("alpha");
  await expect(t1.locator(".tag.warn")).toHaveText("waiting for Claude");            // the reader asked again and nothing answered
  await expect(t1.locator(".msg .tag", { hasText: "not saved" })).toHaveCount(0);   // everything here is in a file

  await expect(thread(page, "o1").locator(".tag.warn")).toHaveText("waiting for Ola's Claude");
  await expect(thread(page, "o1").locator(".tag", { hasText: /whole map/ })).toHaveCount(1);
  await expect(thread(page, "t2").locator(".notetags .tag.ok")).toHaveText("answered");
  await expect(thread(page, "t2").locator(".msg.assistant .tag.ok", { hasText: "changed the map" })).toHaveCount(1);
});

test("an assistant's answer is drawn as markdown; HTML in it stays text and nothing runs", async ({ page }) => {
  await tab(page, "Notes").click();
  const answer = thread(page, "t1").locator(".msg.assistant");
  await expect(answer.locator("strong")).toHaveText("answers");
  await expect(answer.locator("code")).toHaveText("src/api.js");
  await expect(answer.locator("li")).toHaveCount(2);

  const hostile = thread(page, "t2").locator(".msg.assistant");
  await expect(hostile).toContainText('<img src=x onerror="window.__pwned = 1">');
  await expect(hostile.locator("img")).toHaveCount(0);
  await expect(hostile.locator("strong")).toHaveText("bold");
  expect(await page.evaluate(() => /** @type {any} */ (window).__pwned)).toBeUndefined();
});

test("the copy carries the reader's own unanswered ask with its whole conversation, and never a colleague's ask", async ({ page }) => {
  await clipboard(page);
  await tab(page, "Notes").click();
  await expect(page.locator("#note-copy")).toBeDisabled();                           // nothing new: everything is saved
  await page.getByRole("button", { name: "Copy all again" }).click();
  const text = await page.evaluate(() => /** @type {any} */ (window).__copied);
  expect(text).toContain("## Threads (1)");                                           // t1 only: o1 is for Ola's assistant, t2 is answered
  expect(text).toContain("(thread `t1`)");
  expect(text).toContain("**Reader One (person), 2026-12-10T10:20:00Z, ASK:**");
  expect(text).toContain("**claude, for Reader One (assistant), 2026-12-10T10:05:00Z:**");
  expect(text).toContain("**Ola (person), 2026-12-10T10:10:00Z:**");                 // a colleague's words, named outside the fence
  expect(text).toContain("Answer id for this thread: `t1.a5`");
  expect(text).not.toContain("Messages to save");                                     // nothing is only in the browser
  expect(text).not.toContain("is there a cache");
});

test("a reply is a draft until a file holds it; the copy asks the assistant to save it, and a message that is in a file is not a draft any more", async ({ page }) => {
  await clipboard(page);
  await tab(page, "Notes").click();
  await thread(page, "t2").getByLabel("Reply in this thread").fill("Thanks, and what about gamma?");
  await thread(page, "t2").getByRole("button", { name: "Add and ask Claude" }).click();
  await expect(thread(page, "t2").locator(".msg .tag", { hasText: "not saved" })).toHaveCount(1);
  await expect(thread(page, "t2").locator(".tag.warn")).toHaveText("waiting for Claude");
  await page.locator("#note-copy").click();
  const text = await page.evaluate(() => /** @type {any} */ (window).__copied);
  expect(text).toContain("Messages to save (not saved yet), as JSON:");
  expect(text).toContain('"text": "Thanks, and what about gamma?"');
  expect(text).toContain("(thread `t2`)");

  // the browser keeps a copy of a message that a file now holds: it is saved, and the copy is dropped
  await page.evaluate(() => {
    const key = "mapo-notes:fx";
    const kept = JSON.parse(localStorage.getItem(key) || "{}");
    kept.drafts.push({ id: "t1.c", thread: "t1", by: { type: "person", name: "Reader One" }, text: "a stale copy of Ola's message", at: "2026-12-10T10:10:00Z" });
    localStorage.setItem(key, JSON.stringify(kept));
  });
  await page.reload();
  await expect(page.locator("g.node").first()).toBeVisible();
  await tab(page, "Notes").click();
  await expect(thread(page, "t1").locator(".msg")).toHaveCount(4);
  await expect(thread(page, "t1")).not.toContainText("a stale copy");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("mapo-notes:fx") || "{}").drafts.map((d) => d.id))).toHaveLength(1);
  await thread(page, "t2").getByRole("button", { name: "Delete this message" }).click();
});

test("a ticket and a pull request in a note are links that open in a new tab", async ({ page }) => {
  await tab(page, "Notes").click();
  const note = thread(page, "t1").locator(".msg", { hasText: "I agree with the answer" });
  const links = note.locator("a.ticket");
  await expect(links).toHaveText(["PROJ-123", "#55", "acme/billing#9"]);
  for (const i of [0, 1, 2]) {
    await expect(links.nth(i)).toHaveAttribute("target", "_blank");
    await expect(links.nth(i)).toHaveAttribute("rel", "noopener noreferrer");
  }
  await expect(links.nth(0)).toHaveAttribute("href", "https://acme.atlassian.net/browse/PROJ-123");
  await expect(links.nth(1)).toHaveAttribute("href", "https://github.com/acme/shop/pull/55");
  await expect(links.nth(2)).toHaveAttribute("href", "https://github.com/acme/billing/pull/9");
});

test("in an answer, a symbol in code or in a link is left as it is", async ({ page }) => {
  await tab(page, "Notes").click();
  const answer = thread(page, "t2").locator(".msg.assistant");
  await expect(answer.locator("a.ticket")).toHaveText("#58");
  await expect(answer.locator("a.ticket")).toHaveAttribute("href", "https://github.com/acme/shop/pull/58");
  await expect(answer.locator("code a, a a")).toHaveCount(0);
  await expect(answer.locator("code")).toHaveText("#59");
  await expect(answer.locator("a", { hasText: "#60" })).toHaveAttribute("href", "https://example.com/x");
  await expect(answer.locator("a")).toHaveCount(2);
});
