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
  fs.writeFileSync(config, JSON.stringify({ ...JSON.parse(fs.readFileSync(config, "utf8")), theme: { graph: { style: "flat" } }, links: { tickets: { github: "https://github.com/acme/shop", jira: "https://acme.atlassian.net" } } }, null, 2) + "\n");
  // the name the reader writes under does not depend on the machine's git setting
  const mapo = (...args) => execFileSync("node", [path.join(root, "bin", "mapo.mjs"), "--dir", path.join(repo, ".mapo"), "--repo", repo, ...args], { cwd: repo, stdio: "pipe", env: { ...process.env, MAPO_AUTHOR: "Reader One" } });
  mapo("all", "fx");
  process.env.MAPO_E2E_REPO = repo; // the tests of `mapo serve` make a copy of it: serving builds the page again, and the others read it
  process.env.MAPO_E2E_PAGE = pathToFileURL(path.join(repo, ".mapo", "dist", "fx.html")).href;

  // a second page of the same map with conversations in its thread files: one thread answered and asked again, a colleague's comment and ask, a hostile answer
  const threads = path.join(repo, ".mapo", "features", "fx", "threads");
  fs.mkdirSync(threads, { recursive: true });
  const person = (name) => ({ type: "person", name });
  const claude = (forWho) => ({ type: "assistant", name: "claude", for: forWho });
  const write = (file, data) => fs.writeFileSync(path.join(threads, file), JSON.stringify(data, null, 2) + "\n");
  write("reader-one.json", { author: "Reader One", messages: [
    { id: "t1", thread: "t1", by: person("Reader One"), text: "Why does alpha answer here?", at: "2026-12-10T10:00:00Z", ask: true, target: { type: "component", id: "alpha" }, label: "alpha" },
    { id: "t1.a2", thread: "t1", by: claude("Reader One"), text: "Because it **answers** requests: see `src/api.js`.\n\n- one\n- two", at: "2026-12-10T10:05:00Z", changed: false },
    { id: "t1.b", thread: "t1", by: person("Reader One"), text: "But beta answers too.", at: "2026-12-10T10:20:00Z", ask: true },
    { id: "t2", thread: "t2", by: person("Reader One"), text: "A note about beta for the team.", at: "2026-12-10T09:00:00Z", ask: true, target: { type: "component", id: "beta" }, label: "beta" },
    { id: "t2.a2", thread: "t2", by: claude("Reader One"), text: "<img src=x onerror=\"window.__pwned = 1\"> **bold** stays bold. Fixed in #58, not in `#59` and not in [#60](https://example.com/x).", at: "2026-12-10T09:05:00Z", changed: true },
  ] });
  write("ola.json", { author: "Ola", messages: [
    { id: "t1.c", thread: "t1", by: person("Ola"), text: "I agree with the answer. It is PROJ-123 (see #55, also acme/billing#9).", at: "2026-12-10T10:10:00Z" },
    { id: "o1", thread: "o1", by: person("Ola"), text: "Claude, is there a cache anywhere?", at: "2026-12-10T08:00:00Z", ask: true, target: null },
  ] });
  mapo("build", "fx", "--out", path.join(repo, ".mapo", "dist", "fx-threads.html"));
  process.env.MAPO_E2E_PAGE_THREADS = pathToFileURL(path.join(repo, ".mapo", "dist", "fx-threads.html")).href;
  fs.rmSync(threads, { recursive: true });
}
