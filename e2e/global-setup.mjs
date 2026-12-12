// Builds the page the browser tests open: the fixture repository (test/fixture.mjs), `mapo all` on it, the path in MAPO_E2E_PAGE.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { fixture } from "../test/fixture.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export default function globalSetup() {
  const repo = fixture();
  // The default style moves nodes under the pointer (depth), which makes a click land beside its target. The tests that are not about
  // styles use the flat style, which stands still; the style tests switch in Settings, as a reader does.
  const config = path.join(repo, ".mapo", "config.json");
  fs.writeFileSync(config, JSON.stringify({ ...JSON.parse(fs.readFileSync(config, "utf8")), theme: { graph: { style: "flat" } } }, null, 2) + "\n");
  execFileSync("node", [path.join(root, "bin", "mapo.mjs"), "--dir", path.join(repo, ".mapo"), "--repo", repo, "all", "fx"], { cwd: repo, stdio: "pipe" });
  process.env.MAPO_E2E_PAGE = pathToFileURL(path.join(repo, ".mapo", "dist", "fx.html")).href;
}
