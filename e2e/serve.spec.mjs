// `mapo serve` in a real browser: the page is opened at the address the process printed, the reader's note is saved to their own file as it is
// written, an answer written into the file by the reader's assistant shows without a reload, and a page opened from disk has none of it.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test as base, expect } from "@playwright/test";
import { skipHelp, open, tab } from "./helpers.mjs";

const bin = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "bin", "mapo.mjs");

/** @type {import("node:child_process").ChildProcess | null} */
let child = null;
let address = "";
let threads = "";
let control = "";
let repoDir = "";

base.describe.configure({ mode: "serial" });

base.beforeAll(async () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "mapo-e2e-serve-"));
  fs.cpSync(/** @type {string} */ (process.env.MAPO_E2E_REPO), repo, { recursive: true });
  repoDir = repo;
  // a git repository, so that Sync is offered (there is no remote: it commits here only)
  /** @param {...string} a */
  const git = (...a) => execFileSync("git", ["-c", "commit.gpgsign=false", "-c", "user.name=Reader One", "-c", "user.email=reader@example.com", ...a], { cwd: repo, stdio: "ignore" });
  fs.writeFileSync(path.join(repo, ".gitignore"), ".mapo/dist/\ncalls.jsonl\nfake-claude-mode.txt\n.mapo/features/fx/threads/ola.json\n");   // what the tests make, apart from the reader's own thread file
  git("init", "-q", "-b", "main"); git("add", "-A"); git("commit", "-qm", "the map");
  threads = path.join(repo, ".mapo", "features", "fx", "threads");
  control = path.join(repo, "fake-claude-mode.txt");
  const fake = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "fake-claude.mjs");
  child = spawn(process.execPath, [bin, "serve", "fx", "--no-open", "--claude", fake, "--dir", path.join(repo, ".mapo"), "--repo", repo], { cwd: repo, env: { ...process.env, FAKE_CLAUDE_LOG: path.join(repo, "calls.jsonl"), MAPO_AUTHOR: "Reader One", FAKE_CLAUDE_CONTROL: control }, stdio: ["ignore", "pipe", "pipe"] });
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
const mine = () => path.join(threads, "reader-one.private.json");     // what the reader asks of their assistant, and its answers, are private
const shared = () => path.join(threads, "reader-one.json");
const read = () => JSON.parse(fs.readFileSync(mine(), "utf8"));

test("a note written in a served page is in the reader's own file at once, no longer a draft, and Add and ask Claude is one action", async ({ page }) => {
  fs.writeFileSync(control, "answer");
  await open(page, "alpha");
  await page.keyboard.press("n");
  await box(page).fill("Why is alpha here?");
  await box(page).press("Control+Enter");
  await expect(cards(page)).toHaveCount(1);
  await expect.poll(() => fs.existsSync(mine())).toBe(true);
  const file = read();
  expect(file.author).toBe("Reader One");
  expect(file.messages[0]).toMatchObject({ text: "Why is alpha here?", by: { name: "Reader One" }, ask: true, target: { id: "alpha" } });
  expect(file.messages[0].copiedAt).toBeUndefined();
  await expect(cards(page).first()).toContainText("Because it answers.");     // no second click: the run started when the note was saved
  expect(read().messages[1]).toMatchObject({ by: { name: "claude", for: "Reader One" }, level: "answer" });
  await expect(cards(page).first().locator("#ask-now")).toHaveCount(0);
  await expect(cards(page).first().locator(".tag", { hasText: "not saved" })).toHaveCount(0);
  await expect(cards(page).first().locator(".tag", { hasText: /^private$/ })).toHaveCount(1);     // a question for their own assistant is the reader's alone
  expect(fs.existsSync(shared())).toBe(false);
  // the page can ask, so it has no Copy for Claude
  await expect(page.locator("#note-copy")).toHaveCount(0);
  await expect(page.locator("#note-again")).toHaveCount(0);
});

test("a reply is saved too, and the answer the reader's assistant writes into the file shows without a reload", async ({ page }) => {
  await tab(page, "Notes").click();
  await expect(cards(page)).toHaveCount(1);                                  // the note from the first test is read back from the file
  await cards(page).first().getByLabel("Reply in this thread").fill("And what about beta?");
  await cards(page).first().getByLabel("Reply in this thread").press("Control+Shift+Enter");
  await expect.poll(() => read().messages.length).toBe(3);
  expect(read().messages[2]).toMatchObject({ text: "And what about beta?", by: { type: "person", name: "Reader One" } });
  expect(read().messages[2].ask).toBeUndefined();
  // the assistant, in the reader's session, writes its answer into the file
  const data = read();
  data.messages.push({ id: `${data.messages[0].id}.a3`, thread: data.messages[0].thread, by: { type: "assistant", name: "claude", for: "Reader One" }, text: "Because it **answers** requests.", at: new Date().toISOString(), changed: false });
  fs.writeFileSync(mine(), JSON.stringify(data, null, 2));
  await expect(cards(page).first()).toContainText("Because it answers requests.");
  await expect(cards(page).first().locator(".tag", { hasText: "no change" }).first()).toBeVisible();
  await expect(page.locator("#note-copy")).toHaveCount(0);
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

/** A question of the reader's that waits for an answer and has not been asked (as one left by an earlier session, or while a run was going), written into their file. */
async function note(page, text) {
  const data = read();
  const id = `w${data.messages.length}x${Math.random().toString(36).slice(2, 7)}`;
  data.messages.push({ id, thread: id, by: { type: "person", name: "Reader One" }, text, at: new Date().toISOString(), target: null, ask: true });
  fs.writeFileSync(mine(), JSON.stringify(data, null, 2));
  await expect(cards(page).filter({ hasText: text })).toHaveCount(1);
}
const card = (page, text) => cards(page).filter({ hasText: text });

test("Ask Claude: one click answers at once (no step to confirm), read-only, and the answer is in the file", async ({ page }) => {
  fs.writeFileSync(control, "answer");
  await tab(page, "Notes").click();
  await note(page, "What is beta for?");
  const c = card(page, "What is beta for?");
  await expect(c.locator("#ask-now")).toHaveAttribute("title", /may use Read, Grep, Glob; at most \$0\.3 and 5 min/);
  await c.locator("#ask-now").click();
  await expect(c.locator("#ask-send")).toHaveCount(0);                              // nothing to confirm
  await expect(c).toContainText("Because it answers.");                           // the answer, read from the file the process wrote
  await expect(c.locator(".tag", { hasText: "answered without looking at the code" })).toHaveCount(0);
  const m = read().messages.find((x) => x.by.type === "assistant" && x.thread === read().messages.find((y) => y.text === "What is beta for?").id);
  expect(m).toMatchObject({ level: "answer", changed: false, by: { name: "claude", for: "Reader One" } });
  await expect(c.locator("#ask-now")).toHaveCount(0);      // nothing waits any more
});

test("Ask Claude, change: the map's file is edited, said in words, and Undo puts it back", async ({ page }) => {
  fs.writeFileSync(control, "edit");
  const file = path.join(repoDir, ".mapo", "features", "fx", "feature.json");
  const before = fs.readFileSync(file, "utf8");
  await tab(page, "Notes").click();
  await note(page, "Please rename alpha");
  const c = card(page, "Please rename alpha");
  await c.locator("select.compose-mode").first().selectOption("change");            // the reader's choice of how to send, kept in the browser
  await expect(c.locator("#ask-now")).toHaveAttribute("title", /may use Read, Grep, Glob, Edit \(the map's file only\)/);
  // the first visit's welcome dialog would open on a page that comes back by itself, if it were not told it is the same visit
  await page.addInitScript(() => { if (sessionStorage.getItem("mapo-after-change")) localStorage.removeItem("mapo-help-seen"); });
  await c.locator("#ask-now").click();                                              // no confirm step: choosing the mode was the deliberate act
  // the page reads the changed map by itself (nothing was left unsent), comes back with the list of notes open and the change to undo, and no welcome dialog
  await expect(page.locator("#flyout")).toBeVisible();
  const back = card(page, "Please rename alpha");
  await expect(back.locator(".runbox")).toContainText("The map changed: 1 component added, 1 component changed.");
  await expect(page.locator("#help")).not.toHaveAttribute("open", "");
  await expect(back.locator("#ask-reload")).toHaveCount(0);
  await expect(page.locator("g.node", { hasText: "Renamed by the fake" }).first()).toBeAttached();       // the chart shows the changed map
  expect(fs.readFileSync(file, "utf8")).not.toBe(before);
  expect(JSON.parse(fs.readFileSync(file, "utf8")).components.map((x) => x.id)).toContain("added");
  await back.locator("#ask-undo").click();
  await expect(back.locator(".runbox")).toContainText("Undone");
  expect(fs.readFileSync(file, "utf8")).toBe(before);
  await expect(back.locator(".tag", { hasText: "changed the map" })).toBeVisible();   // the answer says it did, as it did when it was given
});

test("Ask Claude: a change that does not validate is put back and the thread says so; Stop ends a run", async ({ page }) => {
  const file = path.join(repoDir, ".mapo", "features", "fx", "feature.json");
  const before = fs.readFileSync(file, "utf8");
  fs.writeFileSync(control, "bad-edit");
  await tab(page, "Notes").click();
  await note(page, "Break the map");
  const c = card(page, "Break the map");
  await c.locator("select.compose-mode").first().selectOption("change");
  await c.locator("#ask-now").click();
  await expect(c).toContainText("did not validate, so it was undone");
  expect(fs.readFileSync(file, "utf8")).toBe(before);
  await expect(c.locator("#ask-undo")).toHaveCount(0);

  fs.writeFileSync(control, "slow");
  await note(page, "Take your time");
  const d = card(page, "Take your time");
  await d.locator("select.compose-mode").first().selectOption("answer");
  await d.locator("#ask-now").click();
  await expect(d.locator("#ask-stop")).toBeVisible();
  await expect(d.locator(".runstep")).toHaveText("Reading lib/services/ask.mjs");   // what it is doing, before it has any words
  await d.locator("#ask-stop").click();
  await expect(d.locator(".runbox")).toContainText("stopped");
  expect(read().messages.some((m) => m.by.type === "assistant" && m.thread === read().messages.find((y) => y.text === "Take your time").id)).toBe(false);
});

test("an answer's ids lead to the map: a known id is a link that shows it in the details, an unknown one stays code", async ({ page }) => {
  fs.writeFileSync(control, "link");
  await open(page, "beta");
  await page.keyboard.press("n");
  await box(page).fill("Which piece matters?");
  await box(page).press("Control+Enter");
  const c = card(page, "Which piece matters?");
  await expect(c.locator("button.idlink")).toHaveCount(1);
  await expect(c.locator("code", { hasText: "nope" })).toHaveCount(1);
  await expect(c.locator("button.idlink")).toHaveAttribute("title", /^alpha: /);
  await c.locator("button.idlink").click();
  await expect(page.locator("#detail")).toContainText("alpha");
  await expect(page.locator("#app")).toHaveClass(/has-sel/);
});

test("the list beside the chart is pulled wider, narrower, kept, and put back by a double click", async ({ page }) => {
  await open(page, "beta");
  await tab(page, "Notes").click();
  const fly = page.locator("#flyout"), grip = page.locator(".flygrip.right"), lgrip = page.locator(".flygrip.left");
  /** @param {import("@playwright/test").Locator} loc */
  const boxOf = async (loc) => /** @type {{ x: number, y: number, width: number, height: number }} */ (await loc.boundingBox());
  const w0 = (await boxOf(fly)).width;
  const g = await boxOf(grip);
  await page.mouse.move(g.x + 4, g.y + 60); await page.mouse.down(); await page.mouse.move(g.x + 204, g.y + 60, { steps: 6 }); await page.mouse.up();
  const w1 = (await boxOf(fly)).width;
  expect(w1).toBeGreaterThan(w0 + 150);
  await page.reload();
  await tab(page, "Notes").click();
  expect((await boxOf(fly)).width).toBeCloseTo(w1, 0);
  await grip.dblclick();
  expect((await boxOf(fly)).width).toBeCloseTo(w0, 0);
  // its other side is pulled too, and the right side stays where it was
  const before = await boxOf(fly);
  const l = await boxOf(lgrip);
  await page.mouse.move(l.x + 4, l.y + 60); await page.mouse.down(); await page.mouse.move(l.x + 4 + 60, l.y + 60, { steps: 6 }); await page.mouse.up();
  const after = await boxOf(fly);
  expect(after.width).toBeCloseTo(before.width - 60, 0);
  expect(after.x + after.width).toBeCloseTo(before.x + before.width, 0);
  await page.reload();
  await tab(page, "Notes").click();
  expect((await boxOf(fly)).x).toBeCloseTo(after.x, 0);
});

test("the list is pulled taller and shorter by its bottom edge and by its bottom corners, kept, and put back by a double click", async ({ page }) => {
  await open(page, "beta");
  await tab(page, "Notes").click();
  const fly = page.locator("#flyout");
  /** @param {import("@playwright/test").Locator} loc */
  const boxOf = async (loc) => /** @type {{ x: number, y: number, width: number, height: number }} */ (await loc.boundingBox());
  const h0 = (await boxOf(fly)).height;
  const bottom = await boxOf(page.locator(".flygrip.bottom"));
  await page.mouse.move(bottom.x + bottom.width / 2, bottom.y + 4); await page.mouse.down(); await page.mouse.move(bottom.x + bottom.width / 2, bottom.y + 4 - 150, { steps: 6 }); await page.mouse.up();
  const h1 = (await boxOf(fly)).height;
  expect(h1).toBeLessThan(h0 - 100);
  await page.reload();
  await tab(page, "Notes").click();
  expect((await boxOf(fly)).height).toBeCloseTo(h1, 0);
  // a corner pulls both ways: the right one makes it wider and taller
  const before = await boxOf(fly);
  const corner = await boxOf(page.locator(".flygrip.br"));
  await page.mouse.move(corner.x + 9, corner.y + 9); await page.mouse.down(); await page.mouse.move(corner.x + 9 + 80, corner.y + 9 + 70, { steps: 6 }); await page.mouse.up();
  const after = await boxOf(fly);
  expect(after.width).toBeGreaterThan(before.width + 60);
  expect(after.height).toBeGreaterThan(before.height + 50);
  expect(after.x).toBeCloseTo(before.x, 0);
  // the left corner keeps the right side where it is
  const l = await boxOf(page.locator(".flygrip.bl"));
  await page.mouse.move(l.x + 9, l.y + 9); await page.mouse.down(); await page.mouse.move(l.x + 9 + 50, l.y + 9 - 40, { steps: 6 }); await page.mouse.up();
  const last = await boxOf(fly);
  expect(last.width).toBeCloseTo(after.width - 50, 0);
  expect(last.x + last.width).toBeCloseTo(after.x + after.width, 0);
  expect(last.height).toBeLessThan(after.height - 30);
  await page.locator(".flygrip.bottom").dblclick();
  expect((await boxOf(fly)).height).toBeCloseTo(h0, 0);
});

test("the send button is a round arrow named for what it does, and the dropdown says it once", async ({ page }) => {
  await tab(page, "Notes").click();
  const send = page.locator("#note-box-send");
  await expect(send).toHaveText("↑");
  await expect(send).toHaveAccessibleName("Ask Claude");
  await expect(page.locator(".composebar .compose-mode").first()).toContainText("Answer only");
  await page.locator(".composebar .compose-mode").first().selectOption("comment");
  await expect(page.locator("#note-box-send")).toHaveAccessibleName("Add comment");
});

test("a run shows its words as they come, not only when it is done", async ({ page }) => {
  fs.writeFileSync(control, "stream");
  await tab(page, "Notes").click();
  await note(page, "Say it slowly");
  const c = card(page, "Say it slowly");
  await c.locator("#ask-now").click();
  await expect(c.locator(".runtext")).toContainText("One");
  await expect(c.locator("#ask-stop")).toBeVisible();                              // still going
  await expect(c.locator(".runtext")).not.toContainText("three");                  // and the rest is not here yet
  await expect(c).toContainText("One two three.");                                 // the saved answer
});

test("the composer: the mode, the model and the effort are chosen in it, go with the run, and are remembered after a reload", async ({ page }) => {
  const log = path.join(repoDir, "calls.jsonl");
  fs.writeFileSync(control, "answer");
  await open(page, "beta");
  await tab(page, "Notes").click();
  const m = page.locator("#tabpanel select.compose-mode").first();
  await expect(m.locator("option")).toHaveText(["Answer only", "Answer + edit map", "Comment"]);
  await m.selectOption("answer");
  await page.locator("#tabpanel select.compose-model").first().selectOption("haiku");
  await page.locator("#tabpanel select.compose-effort").first().selectOption("low");
  // the whole line is inside the frame of the box and on one row: the way of sending, the model, the effort, and the button
  const frame = /** @type {{ x: number, y: number, width: number, height: number }} */ (await page.locator("#tabpanel .composer").first().boundingBox());
  const centres = [];
  for (const sel of ["select.compose-mode", "select.compose-model", "select.compose-effort", "button.send"]) {
    const b = /** @type {{ x: number, y: number, width: number, height: number }} */ (await page.locator(`#tabpanel .composer ${sel}`).first().boundingBox());
    expect(b.x).toBeGreaterThanOrEqual(frame.x); expect(b.x + b.width).toBeLessThanOrEqual(frame.x + frame.width);
    expect(b.y).toBeGreaterThanOrEqual(frame.y); expect(b.y + b.height).toBeLessThanOrEqual(frame.y + frame.height);
    centres.push(b.y + b.height / 2);
  }
  expect(Math.max(...centres) - Math.min(...centres)).toBeLessThan(4);
  await page.reload();
  await tab(page, "Notes").click();
  await expect(page.locator("#tabpanel select.compose-model").first()).toHaveValue("haiku");
  await expect(page.locator("#tabpanel select.compose-effort").first()).toHaveValue("low");
  await page.locator("#tabpanel select.compose-mode").first().selectOption("comment");
  await expect(page.locator("#tabpanel select.compose-model")).toHaveCount(0);       // a comment starts no run: nothing to choose
  await page.locator("#tabpanel select.compose-mode").first().selectOption("answer");
  await expect(page.locator("#note-box-send")).toHaveAttribute("title", /model haiku, effort low/);
  await note(page, "Which model answers this?");
  await card(page, "Which model answers this?").locator("#ask-now").click();
  await expect(card(page, "Which model answers this?")).toContainText("Because it answers.");
  const args = fs.readFileSync(log, "utf8").trim().split("\n").map((l) => JSON.parse(l)).pop().args;
  expect(args.slice(args.indexOf("--model"), args.indexOf("--model") + 2)).toEqual(["--model", "haiku"]);
  expect(args.slice(args.indexOf("--effort"), args.indexOf("--effort") + 2)).toEqual(["--effort", "low"]);
});

test("a conversation with Claude is private until the reader shares it; Share asks first, moves it into the shared file, and the private tag goes", async ({ page }) => {
  fs.writeFileSync(control, "answer");
  await open(page, "beta");
  await page.keyboard.press("n");
  await box(page).fill("Is this one private?");
  await box(page).press("Control+Enter");
  const c = card(page, "Is this one private?");
  await expect(c).toContainText("Because it answers.");
  await expect(c.locator(".tag", { hasText: /^private$/ })).toHaveCount(1);
  expect(read().messages.map((m) => m.text)).toContain("Is this one private?");
  expect(fs.existsSync(shared()) && JSON.parse(fs.readFileSync(shared(), "utf8")).messages.some((m) => m.text === "Is this one private?")).toBe(false);
  await c.getByRole("button", { name: "Share", exact: true }).click();
  await expect(c.locator(".confirmrow")).toContainText("cannot be made private again");
  await c.locator("#confirm-yes").click();
  await expect(c.locator(".tag", { hasText: /^private$/ })).toHaveCount(0);
  const sharedMessages = JSON.parse(fs.readFileSync(shared(), "utf8")).messages;
  expect(sharedMessages.map((m) => m.text)).toContain("Is this one private?");
  expect(sharedMessages.some((m) => m.by.type === "assistant")).toBe(true);                      // Claude's answer went with it
  expect(read().messages.some((m) => m.text === "Is this one private?")).toBe(false);
});

test("a thread of the reader's own is deleted after one question in the page, from their files; a colleague's is not theirs to delete", async ({ page }) => {
  await tab(page, "Notes").click();
  await box(page).fill("A remark for the team");
  await box(page).press("Control+Shift+Enter");                                                   // a comment: shared
  const c = card(page, "A remark for the team");
  await expect(c).toBeVisible();
  await expect.poll(() => fs.existsSync(shared()) && JSON.parse(fs.readFileSync(shared(), "utf8")).messages.some((m) => m.text === "A remark for the team")).toBe(true);
  await expect(c.locator(".tag", { hasText: /^private$/ })).toHaveCount(0);
  await c.getByRole("button", { name: "Delete this thread" }).click();
  await expect(c.locator(".confirmrow")).toContainText("may still have a copy");
  await c.locator("#confirm-no").click();
  await expect(c.locator(".confirmrow")).toHaveCount(0);
  await expect(c).toBeVisible();                                                                  // kept
  await c.getByRole("button", { name: "Delete this thread" }).click();
  await c.locator("#confirm-yes").click();
  await expect(card(page, "A remark for the team")).toHaveCount(0);
  expect(JSON.parse(fs.readFileSync(shared(), "utf8")).messages.some((m) => m.text === "A remark for the team")).toBe(false);
  await expect(cards(page).filter({ hasText: "Is there a cache?" }).getByRole("button", { name: "Delete this thread" })).toHaveCount(0);   // Ola's
});

test("Sync is offered in a git repository, says when there is something to share, and does what mapo sync does", async ({ page }) => {
  await tab(page, "Notes").click();
  await box(page).fill("To be committed");
  await box(page).press("Control+Shift+Enter");
  await expect(card(page, "To be committed")).toBeVisible();
  await expect(page.locator("#note-sync")).toContainText("something to share");
  await page.locator("#note-sync").click();
  await expect(page.locator(".notemsg")).toContainText("committed");
  await expect(page.locator("#note-sync")).not.toContainText("something to share");
  expect(execFileSync("git", ["log", "--format=%s", "-1"], { cwd: repoDir, encoding: "utf8" })).toContain("threads: Reader One");
  expect(execFileSync("git", ["ls-files", "--", "*.private.json"], { cwd: repoDir, encoding: "utf8" }).trim()).toBe("");   // a private file is never committed
});
