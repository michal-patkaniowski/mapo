// `mapo serve` in a real browser: the page is opened at the address the process printed, the reader's note is saved to their own file as it is
// written, an answer written into the file by the reader's assistant shows without a reload, and a page opened from disk has none of it.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test as base, expect } from "@playwright/test";
import { skipHelp, open, tab } from "./helpers.mjs";

const bin = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "bin", "mapo.mjs");

/** @type {import("node:child_process").ChildProcess | null} */
let child = null;
let address = "";
let threads = "";

base.describe.configure({ mode: "serial" });

base.beforeAll(async () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "mapo-e2e-serve-"));
  fs.cpSync(/** @type {string} */ (process.env.MAPO_E2E_REPO), repo, { recursive: true });
  threads = path.join(repo, ".mapo", "features", "fx", "threads");
  child = spawn(process.execPath, [bin, "serve", "fx", "--no-open", "--dir", path.join(repo, ".mapo"), "--repo", repo], { cwd: repo, env: { ...process.env, MAPO_AUTHOR: "Reader One" }, stdio: ["ignore", "pipe", "pipe"] });
  address = await new Promise((resolve, reject) => {
    let out = "";
    child?.stdout?.on("data", (c) => { out += c; const m = /(http:\/\/127\.0\.0\.1:\d+\/\?t=[\w-]+)/.exec(out); if (m) resolve(m[1]); });
    child?.on("exit", (code) => reject(new Error(`mapo serve ended (${code}): ${out}`)));
    setTimeout(() => reject(new Error(`mapo serve printed no address: ${out}`)), 30000);
  });
});
base.afterAll(() => { child?.kill(); });

const test = base.extend({
  page: async ({ page }, use) => {
    await skipHelp(page);
    /** @type {string[]} */
    const problems = [];
    page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error") problems.push(`console.error: ${m.text()}`); });
    await page.goto(address);
    await expect(page.locator("g.node").first()).toBeVisible();
    await use(page);
    expect(problems, "the page reported errors").toEqual([]);
  },
});

const box = (page) => page.locator("#note-box");
const cards = (page) => page.locator("#tabpanel .notecard");
const mine = () => path.join(threads, "reader-one.json");
const read = () => JSON.parse(fs.readFileSync(mine(), "utf8"));

test("a note written in a served page is in the reader's own file at once, and no longer a draft", async ({ page }) => {
  await open(page, "alpha");
  await page.keyboard.press("n");
  await box(page).fill("Why is alpha here?");
  await box(page).press("Control+Enter");
  await expect(cards(page)).toHaveCount(1);
  await expect.poll(() => fs.existsSync(mine())).toBe(true);
  const file = read();
  expect(file.author).toBe("Reader One");
  expect(file.messages.map((m) => [m.text, m.by.name, m.ask, m.target?.id])).toEqual([["Why is alpha here?", "Reader One", true, "alpha"]]);
  expect(file.messages[0].copiedAt).toBeUndefined();
  await expect(cards(page).first().locator(".tag", { hasText: "not saved" })).toHaveCount(0);
  await expect(cards(page).first().getByRole("button", { name: "Delete this note" })).toHaveCount(0); // it is saved: the file is the reader's to change
  // a waiting ask is what the copy carries, with nothing "new" in the browser
  await expect(page.locator("#note-copy")).toHaveText("Copy 1 thread for Claude");
  await expect(page.locator("#note-again")).toHaveCount(0);
});

test("a reply is saved too, and the answer the reader's assistant writes into the file shows without a reload", async ({ page }) => {
  await tab(page, "Notes").click();
  await expect(cards(page)).toHaveCount(1);                                  // the note from the first test is read back from the file
  await cards(page).first().getByRole("button", { name: "Reply" }).click();
  await page.locator(".replybox").fill("And what about beta?");
  await page.locator(".replybox").press("Control+Shift+Enter");
  await expect.poll(() => read().messages.length).toBe(2);
  expect(read().messages[1]).toMatchObject({ text: "And what about beta?", by: { type: "person", name: "Reader One" } });
  expect(read().messages[1].ask).toBeUndefined();
  // the assistant, in the reader's session, writes its answer into the file
  const data = read();
  data.messages.push({ id: `${data.messages[0].id}.a3`, thread: data.messages[0].thread, by: { type: "assistant", name: "claude", for: "Reader One" }, text: "Because it **answers** requests.", at: new Date().toISOString(), changed: false });
  fs.writeFileSync(mine(), JSON.stringify(data, null, 2));
  await expect(cards(page).first()).toContainText("Because it answers requests.");
  await expect(cards(page).first().locator(".tag", { hasText: "no change" })).toBeVisible();
  await expect(page.locator("#note-copy")).toHaveText("Nothing new to copy");   // answered: nothing waits any more
});

test("a colleague's file that arrives (a git pull) shows too, and the reader's name is the process's, in Settings", async ({ page }) => {
  await tab(page, "Notes").click();
  fs.writeFileSync(path.join(threads, "ola.json"), JSON.stringify({ author: "Ola", messages: [{ id: "o1", thread: "o1", by: { type: "person", name: "Ola" }, text: "Is there a cache?", at: "2026-12-17T08:00:00Z", target: null }] }));
  await expect(cards(page).filter({ hasText: "Is there a cache?" })).toHaveCount(1);
  await page.locator("#settings-btn").click();
  await expect(page.getByText("This page is served by mapo serve")).toBeVisible();
  await expect(page.getByLabel("Your name for notes")).toHaveCount(0);
});

test("a page opened from disk finds no process and works as before", async ({ page: _unused, browser }) => {
  const page = await browser.newPage();
  await skipHelp(page);
  /** @type {string[]} */
  const requests = [];
  page.on("request", (r) => { if (/^https?:/.test(r.url())) requests.push(r.url()); });
  await page.goto(/** @type {string} */ (process.env.MAPO_E2E_PAGE));
  await expect(page.locator("g.node").first()).toBeVisible();
  await tab(page, "Notes").click();
  await page.locator("#settings-btn").click();
  await expect(page.getByLabel("Your name for notes")).toHaveCount(1);
  expect(requests).toEqual([]);
  await page.close();
});
