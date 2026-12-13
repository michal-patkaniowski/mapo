// The picture of the map: the Export button and its menu, what the PNG and the SVG are, and `mapo image` run for real in a headless browser.
import { test, expect, open, skipHelp } from "./helpers.mjs";
import { test as plain, expect as expectPlain } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bin = path.join(root, "bin", "mapo.mjs");
const I = createRequire(import.meta.url)("../core/image.cjs");
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Opens the menu and takes what an item downloads. @param {import("@playwright/test").Page} page @param {string} item */
async function exportAs(page, item) {
  if (await page.locator("#exportMenu").isHidden()) await page.locator("#exportBtn").click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.locator("#exportMenu").getByRole("menuitem", { name: item, exact: true }).click()]);
  return { download, bytes: fs.readFileSync(/** @type {string} */ (await download.path())) };
}
/** The SVG text the page makes with these options, without downloading. @param {import("@playwright/test").Page} page @param {object} [o] */
const svgOf = (page, o = {}) => page.evaluate((o) => /** @type {any} */ (window).MapoApp.views.export.exportImage({ format: "svg", scale: 1, theme: "light", transparent: false, footer: true, legend: true, select: null, flow: null, edges: null, mode: "rest", scheme: "page", ...o }).then((r) => r.svg), o);

test("the Export button opens a menu, and Esc closes it without clearing the selection", async ({ page }) => {
  await open(page, "alpha");
  await page.locator("#exportBtn").click();
  await expect(page.locator("#exportMenu")).toBeVisible();
  await expect(page.locator("#exportMenu").getByRole("menuitem")).not.toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator("#exportMenu")).toBeHidden();
  await expect(page.locator("g.node.sel")).toHaveCount(1);
});

test("PNG gives a PNG twice the size of the SVG, named after the map", async ({ page }) => {
  const svg = await svgOf(page, { legend: true });
  const size = { width: Number(/ width="(\d+)"/.exec(svg)?.[1]), height: Number(/ height="(\d+)"/.exec(svg)?.[1]) };
  const { download, bytes } = await exportAs(page, "PNG");
  expect(download.suggestedFilename()).toMatch(/\.png$/);
  expect([...bytes.subarray(0, 8)]).toEqual(PNG_SIGNATURE);
  const got = I.pngSize(bytes);
  expect(got.width).toBe(size.width * 2);
  expect(got.height).toBe(size.height * 2);
});

test("the SVG stands alone: no script, no class, no reference to the page, and the names are text", async ({ page }) => {
  const { download, bytes } = await exportAs(page, "SVG");
  expect(download.suggestedFilename()).toMatch(/\.svg$/);
  const svg = bytes.toString("utf8");
  expect(svg).toMatch(/^<svg /);
  expect(svg).not.toMatch(/<script|class=|tabindex|var\(--/);
  expect(svg).toContain(">alpha</text>");
  expect(svg).toMatch(/Mapo · https:\/\/github\.com\/michal-patkaniowski\/mapo<\/text>/);        // the footer
});

test("the picture has the radii and the stripe of the look that is on, and every look is the same shape", async ({ page }) => {
  // the cards effect is on and the look comes from the reader's stored choice; the page's own theme says "flat" (every effect off)
  const radii = { soft: "13", crisp: "5", bold: "10", band: "3" };
  const stripe = { soft: [7, 12, 4, 42], crisp: [1, 1, 4, 64], bold: [6, 10, 5, 46], band: [1, 1, 4, 64] };
  /** @type {string[]} */
  const placed = [];
  for (const look of ["soft", "crisp", "bold", "band"]) {
    await page.evaluate((l) => localStorage.setItem("mapo-graph-style", JSON.stringify({ look: l, effects: { cards: true } })), look);
    await page.reload();
    await expect(page.locator("body")).toHaveClass(new RegExp(`l-${look}`));
    const svg = await svgOf(page, { legend: false, footer: false });
    const card = /<rect width="206" height="66" rx="([\d.]+)"/.exec(svg);
    expect(card?.[1], `${look}: a card's radius`).toBe(radii[look]);
    const bar = /<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" rx="[\d.]+" style="fill:[^"]*;stroke:none"/.exec(svg);
    expect(bar?.slice(1).map(Number), `${look}: the status stripe`).toEqual(stripe[look]);
    placed.push([...svg.matchAll(/transform="translate\([^)]*\)"/g)].map((m) => m[0]).join(" "));
  }
  expect(new Set(placed).size, "the boxes are in the same places in every look").toBe(1);
});

test("two pictures of one map are the same, whatever is selected; 'as shown now' keeps the selection", async ({ page }) => {
  const rest = await svgOf(page);
  await open(page, "alpha");
  expect(await svgOf(page), "the selection is not in a picture at rest").toBe(rest);
  expect(await svgOf(page, { mode: "now" }), "but it is when the reader asks for the page as it is").not.toBe(rest);
});

test("the picture has a legend of the edges, colours and marks it shows, lane titles as on screen, and the footer says where Mapo is", async ({ page }) => {
  const svg = await svgOf(page);
  expect(svg).toContain(">EDGES</text>");
  expect(svg).toContain(">COLOURS</text>");
  expect(svg).toContain(">Control flow</text>");
  expect(svg, "the legend names the colour of a box that is in the picture").toContain(">modified</text>");
  expect(svg, "lane titles are in capitals, as the page shows them").toContain(">API</text>");
  expect(svg).toContain("code @ ");
  expect(svg).toContain("https://github.com/michal-patkaniowski/mapo");
  expect(svg).not.toMatch(/derived/);
  expect(await svgOf(page, { legend: false })).not.toContain(">EDGES</text>");
});

test("what the reader switched off on the screen is not in the picture, nor in its legend; the selection is", async ({ page }) => {
  const dim = await page.evaluate(() => {
    const A = /** @type {any} */ (window).MapoApp;
    const label = /** @type {HTMLElement} */ (document.querySelector("#legend label"));
    const text = label.textContent;
    return [...A.dimLabel.entries()].find(([, v]) => v === text);
  });
  expect(dim, "the legend above the chart names a kind of edge").toBeTruthy();
  const [id, label] = dim;
  const whole = (await exportAs(page, "SVG")).bytes.toString("utf8");
  expect(whole).toContain(`marker-end="url(#ar-${id})"`);
  await page.locator("#legend label", { hasText: label }).click();
  const filtered = (await exportAs(page, "SVG")).bytes.toString("utf8");
  expect(filtered, "its edges are gone").not.toContain(`marker-end="url(#ar-${id})"`);
  expect(filtered, "and its line in the legend").not.toContain(`>${label}</text>`);
  await open(page, "alpha");
  const selected = (await exportAs(page, "SVG")).bytes.toString("utf8");
  expect(selected, "the selected box is drawn as on screen: the others are dimmed").toMatch(/opacity:0.[0-9]+/);
  if (await page.locator("#exportMenu").isHidden()) await page.locator("#exportBtn").click();
  await page.locator("#exportNow").uncheck();
  await page.keyboard.press("Escape");
  const rest = (await exportAs(page, "SVG")).bytes.toString("utf8");
  expect(rest, "unticked: the whole map at rest").toContain(`marker-end="url(#ar-${id})"`);
  expect(rest).toBe(whole);
});

test("a dark page can be exported light, and stays dark", async ({ page }) => {
  await page.locator("#theme").click();
  const dark = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
  const light = await svgOf(page, { scheme: "light" });
  const darkPicture = await svgOf(page);
  const background = (/** @type {string} */ svg) => /** @type {RegExpExecArray} */ (/<rect x="0" y="0"[^>]*style="fill:rgb\((\d+), (\d+), (\d+)\)/.exec(svg)).slice(1).map(Number);
  expect(background(light)[0]).toBeGreaterThan(200);
  expect(background(darkPicture)[0]).toBeLessThan(80);
  expect(await page.evaluate(() => document.documentElement.getAttribute("data-theme"))).toBe(dark);
});

test("transparent leaves out the background, and the footer can be left out", async ({ page }) => {
  const bare = await svgOf(page, { transparent: true, footer: false });
  expect(bare, "no rectangle behind the chart").not.toMatch(/^<svg[^>]*><rect x="0" y="0"/);
  expect(bare).not.toContain("github.com/michal-patkaniowski/mapo");
  expect(await svgOf(page)).toContain("github.com/michal-patkaniowski/mapo</text>");
});

// ───────────── the command, in a real headless browser ─────────────
plain.beforeEach(async ({ page }) => { await skipHelp(page); });

/** A map with one component whose name tries to become markup, and one flow; returns the folders. */
function buildHostile() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mapo-e2e-image-"));
  const git = (/** @type {string[]} */ ...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...a], { cwd: dir, stdio: "pipe" });
  git("init", "-q");
  fs.writeFileSync(path.join(dir, "f.txt"), "x");
  git("add", "-A");
  git("commit", "-qm", "first");
  const data = path.join(dir, ".mapo");
  fs.mkdirSync(path.join(data, "features", "h"), { recursive: true });
  fs.writeFileSync(path.join(data, "config.json"), JSON.stringify({ repo: "..", theme: { graph: { style: "flat" } } }));
  fs.writeFileSync(path.join(data, "features", "h", "feature.json"), JSON.stringify({
    id: "h", title: "Hostile",
    components: [{ id: "a", name: "</text><script>alert(1)</script>", kind: "function", planned: "new" }, { id: "b", name: "b", kind: "function", planned: "new" }],
    edges: [{ from: "a", to: "b", type: "calls" }],
    flows: [{ id: "f", title: "Go", steps: [{ id: "s1", component: "a" }, { id: "s2", component: "b" }] }],
    exports: [{ file: "../../../pics/map.png" }, { file: "../../../pics/flow.svg", flow: "f", theme: "dark" }],
  }));
  return { dir, data };
}
/** @param {string} dir @param {string} data @param {string[]} args */
const mapo = (dir, data, ...args) => execFileSync(process.execPath, [bin, "--dir", data, "--repo", dir, ...args], { cwd: dir, encoding: "utf8", stdio: "pipe" });
/** @param {unknown} e */
const noBrowser = (e) => /no browser found/.test(String(/** @type {{ stderr?: unknown }} */ (e).stderr));

plain("mapo image makes a PNG and an SVG with the page's own code, and a hostile name is text, not markup", async () => {
  const { dir, data } = buildHostile();
  const png = path.join(dir, "out.png"), svgFile = path.join(dir, "out.svg");
  let said = "";
  try { said = mapo(dir, data, "image", "h", "--out", png, "--scale", "1"); } catch (e) { if (noBrowser(e)) plain.skip(true, "no Chrome, Edge or Chromium on this machine"); throw e; }
  expectPlain(said).toMatch(/browser: .*\n.*wrote .*out\.png/);
  const bytes = fs.readFileSync(png);
  expectPlain([...bytes.subarray(0, 8)]).toEqual(PNG_SIGNATURE);
  mapo(dir, data, "image", "h", "--out", svgFile, "--flow", "f");
  const svg = fs.readFileSync(svgFile, "utf8");
  expectPlain(svg).toContain("&lt;/text&gt;&lt;script&gt;alert(1)&lt;/script&gt;</text>");
  expectPlain(svg).not.toMatch(/<script/);
  expectPlain(svg, "the numbered steps of the flow").toMatch(/>1<\/text>/);
});

plain("mapo image makes the pictures a map lists, 'all' makes them too, and --check says when they are old", async () => {
  const { dir, data } = buildHostile();
  const pics = path.join(dir, "pics");
  try { mapo(dir, data, "image", "h"); } catch (e) { if (noBrowser(e)) plain.skip(true, "no browser"); throw e; }
  expectPlain(fs.existsSync(path.join(pics, "map.png")) && fs.existsSync(path.join(pics, "flow.svg"))).toBe(true);
  expectPlain(mapo(dir, data, "image", "h", "--check")).toMatch(/2 pictures up to date/);
  const later = new Date(Date.now() + 60000);
  fs.utimesSync(path.join(data, "features", "h", "feature.json"), later, later);
  let failed = "";
  try { mapo(dir, data, "image", "h", "--check"); } catch (e) { failed = String(/** @type {{ stdout?: unknown }} */ (e).stdout); }
  expectPlain(failed).toMatch(/older than the map[\s\S]*2 of 2 pictures to make again/);
  fs.rmSync(pics, { recursive: true });
  mapo(dir, data, "all", "h");
  expectPlain(fs.existsSync(path.join(pics, "map.png")), "all makes the listed pictures").toBe(true);
});

plain("--edges draws only those kinds of edge and their legend; an unknown kind is an error that names the ones the map has", async () => {
  const { dir, data } = buildHostile();
  const svgFile = path.join(dir, "edges.svg");
  try { mapo(dir, data, "image", "h", "--out", svgFile, "--edges", "control_flow"); } catch (e) { if (noBrowser(e)) plain.skip(true, "no browser"); throw e; }
  const svg = fs.readFileSync(svgFile, "utf8");
  expectPlain(svg).toContain('marker-end="url(#ar-control_flow)"');
  let err = "";
  try { mapo(dir, data, "image", "h", "--out", path.join(dir, "no.svg"), "--edges", "nope"); } catch (e) { err = String(/** @type {{ stderr?: unknown }} */ (e).stderr); }
  expectPlain(err).toMatch(/this map has no edges of kind "nope" \(it has control_flow\)/);
});

plain("a bad request is an error that says why and writes nothing", async () => {
  const { dir, data } = buildHostile();
  const out = path.join(dir, "no.png");
  let err = "";
  try { mapo(dir, data, "image", "h", "--out", out, "--select", "zzz"); } catch (e) { err = String(/** @type {{ stderr?: unknown }} */ (e).stderr); }
  if (/no browser found/.test(err)) plain.skip(true, "no browser");
  expectPlain(err).toMatch(/there is no component "zzz" in this map/);
  expectPlain(fs.existsSync(out)).toBe(false);
});

