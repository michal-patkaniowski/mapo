// The golden test: what the Node side produces for one fixed repository must not change unless a change is meant.
// A fixture repository is built with fixed names and dates (so its commit ids are the same on every machine), the real command
// `mapo all` runs on it, and what comes out is compared with the files in test/golden/:
//   feature.json   the authored file after refresh (the commit rule writes the commits it found back into it)
//   derived.json   the facts read from git
//   model.json     the model the page embeds
//   shell.html     the page with the viewer's own files (css, scripts) and the model cut out, leaving what the Node side makes:
//                  the theme, the title, the brand, the template
// Changing a golden file is a decision: run `UPDATE_GOLDEN=1 npm test`, read the diff, and say in the pull request why it changed.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { fixture } from "./fixture.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bin = path.join(root, "bin", "mapo.mjs");
const goldenDir = path.join(root, "test", "golden");
const update = !!process.env.UPDATE_GOLDEN;

/** The embedded model, taken out of the page. */
function modelOf(html) {
  const m = html.match(/const MODEL = (.*);\r?\n/);
  assert.ok(m, "the page has no model");
  return JSON.parse(m[1]);
}

/** The page with every file of the viewer and the model replaced by a marker: what is left is what the Node side adds. */
function shellOf(html) {
  const dir = path.join(root, "viewer");
  const own = (d) => fs.readdirSync(path.join(root, d)).filter((f) => /\.(js|cjs|css)$/.test(f)).map((f) => [`${d}/${f}`, fs.readFileSync(path.join(root, d, f), "utf8")]);
  const parts = [...own("viewer"), ...own("viewer/views"), ...own("core")];
  parts.push(["viewer/viewer.css+styles.css", [fs.readFileSync(path.join(dir, "viewer.css"), "utf8"), fs.readFileSync(path.join(dir, "styles.css"), "utf8")].join("\n")]);
  parts.sort((a, b) => b[1].length - a[1].length); // the longest first, so a file inside a joined one is not cut twice
  let out = html.replace(/const MODEL = .*;\r?\n/, "const MODEL = «model»;\n");
  for (const [name, text] of parts) if (text && out.includes(text)) out = out.split(text).join(`«${name}»`);
  return out.replace(/Mapo \d+\.\d+\.\d+[-\w.]*/g, "Mapo «version»");
}

// the time of the run is not compared, and a UTC date is written "Z" by some versions of git and "+00:00" by others
const normTime = (o) => JSON.parse(JSON.stringify(o, (k, v) => (k === "generatedAt" ? "«time»" : typeof v === "string" ? v.replace(/^(\d{4}-\d\d-\d\dT[\d:]+)\+00:00$/, "$1Z") : v)));
const pretty = (o) => JSON.stringify(o, null, 2) + "\n";

function check(name, actual) {
  const file = path.join(goldenDir, name);
  if (update) { fs.mkdirSync(goldenDir, { recursive: true }); fs.writeFileSync(file, actual); return; }
  assert.ok(fs.existsSync(file), `${name} is missing: run UPDATE_GOLDEN=1 npm test and read it`);
  // the line endings of a checkout are not part of what is compared
  assert.equal(actual.replace(/\r\n/g, "\n"), fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n"), `${name} changed: if that is meant, run UPDATE_GOLDEN=1 npm test, read the diff and say why in the pull request`);
}

test("golden: refresh and build on the fixture repository give the same files as before", () => {
  const repo = fixture();
  const run = (...a) => execFileSync("node", [bin, "--dir", path.join(repo, ".mapo"), "--repo", repo, ...a], { cwd: repo, encoding: "utf8", env: { ...process.env, MAPO_AUTHOR: "Golden" } });
  const out = run("all", "fx");
  assert.match(out, /fx: wrote /);
  const dir = path.join(repo, ".mapo", "features", "fx");
  const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));

  const feature = read("feature.json");
  assert.equal(feature.commits.items.length, 2, "the commit rule found the feature's two commits");
  const derived = normTime(read("derived.json"));
  const html = fs.readFileSync(path.join(repo, ".mapo", "dist", "fx.html"), "utf8");

  check("feature.json", pretty(feature));
  check("derived.json", pretty(derived));
  check("model.json", pretty(normTime(modelOf(html))));
  check("shell.html", shellOf(html));

  // a second run changes nothing but the time
  run("all", "fx");
  assert.deepEqual(normTime(read("derived.json")), derived);
  assert.deepEqual(read("feature.json"), feature);
});
