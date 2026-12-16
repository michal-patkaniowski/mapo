// A reader sees the boxes of a lane with the callers on top, unless the map says layout.orderByFlow is false (config.json or feature.json).
import { test, expect } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const bin = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "bin", "mapo.mjs");

/** Builds a map whose components are written bottom-up (the callee first) and returns the page's address. */
function build(layout) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mapo-e2e-order-"));
  const data = path.join(dir, ".mapo");
  fs.mkdirSync(path.join(data, "features", "o"), { recursive: true });
  fs.writeFileSync(path.join(data, "config.json"), JSON.stringify({ repo: "..", theme: { graph: { style: "flat" } }, ...(layout ? { layout } : {}) }));
  const c = (id, group) => ({ id, name: id, kind: "function", group, planned: "new", role: id });
  fs.writeFileSync(path.join(data, "features", "o", "feature.json"), JSON.stringify({
    id: "o", title: "Order", groups: [{ id: "g", label: "G" }, { id: "h", label: "H" }],
    components: [c("leaf", "g"), c("lone", "g"), c("middle", "g"), c("entry", "g"), c("other", "h")],
    edges: [{ from: "entry", to: "middle", type: "calls" }, { from: "middle", to: "leaf", type: "calls" }],
  }));
  execFileSync("node", [bin, "--dir", data, "--repo", dir, "build", "o"], { cwd: dir, stdio: "pipe" });
  return pathToFileURL(path.join(data, "dist", "o.html")).href;
}

/** The names of the boxes of the first lane, in the order they are read: left to right in a row (the default direction). */
const firstLane = (page) => page.locator("g.node").evaluateAll((nodes) =>
  nodes.map((n) => ({ y: Number(/translate\(([\d.]+),([\d.]+)\)/.exec(n.getAttribute("transform") ?? "")?.[2]), x: Number(/translate\(([\d.]+)/.exec(n.getAttribute("transform") ?? "")?.[1]), name: n.querySelector(".name")?.textContent ?? "" }))
    .filter((b, _, all) => b.y === Math.min(...all.map((a) => a.y))).sort((a, b) => a.x - b.x).map((b) => b.name));

test("a lane shows callers first (to the left in a row) and the unconnected ones last", async ({ page }) => {
  await page.goto(build());
  await expect(page.locator("g.node")).toHaveCount(5);
  expect(await firstLane(page)).toEqual(["entry", "middle", "leaf", "lone"]);
  await expect(page.locator("#help")).toContainText("the callers stand to the left of what they call");     // the first visit opens How to read this
});

test("layout.orderByFlow false in config.json keeps the order the map was written in", async ({ page }) => {
  await page.goto(build({ orderByFlow: false }));
  await expect(page.locator("g.node")).toHaveCount(5);
  expect(await firstLane(page)).toEqual(["leaf", "lone", "middle", "entry"]);
  await expect(page.locator("#help")).toContainText("How to read this");
  await expect(page.locator("#help")).not.toContainText("stand to the left of what they call");
});
