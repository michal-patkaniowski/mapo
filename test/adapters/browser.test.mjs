// Finding a browser: what the person said wins and is never replaced, else the usual places are tried. (Running one is tried for real by test/image.e2e-like checks.)
import { test } from "node:test";
import assert from "node:assert/strict";
import { find, candidates } from "../../lib/adapters/browser.mjs";

/** a machine that has exactly these files */
const has = (...files) => (p) => files.includes(p);
const WIN = { PROGRAMFILES: "C:\\Program Files", "PROGRAMFILES(X86)": "C:\\Program Files (x86)", LOCALAPPDATA: "C:\\Users\\u\\AppData\\Local" };
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";

test("browser: the usual places are Chrome, Edge and Chromium of the system", () => {
  assert.equal(candidates("win32", WIN)[0], CHROME);
  assert.ok(candidates("win32", WIN).includes(EDGE));
  assert.ok(candidates("darwin", {})[0].endsWith("Google Chrome.app/Contents/MacOS/Google Chrome"));
  assert.ok(candidates("linux", {}).includes("/usr/bin/chromium"));
  assert.deepEqual(candidates("win32", {}), [], "no program folders known: nothing to try");
});

test("browser: with nothing said, the first usual one that is installed is used, and none is null", () => {
  assert.deepEqual(find({ platform: "win32", env: WIN, exists: has(EDGE) }), { path: EDGE, source: "found on this machine" });
  assert.equal(find({ platform: "win32", env: WIN, exists: has(CHROME, EDGE) })?.path, CHROME, "Chrome is tried before Edge");
  assert.equal(find({ platform: "win32", env: WIN, exists: has() }), null);
});

test("browser: a program on the PATH is found for a Linux machine", () => {
  const r = find({ platform: "linux", env: { PATH: "/opt/bin:/usr/local/bin" }, exists: has("/usr/local/bin/chromium-browser") });
  assert.equal(r?.path, "/usr/local/bin/chromium-browser");
});

test("browser: --browser wins over MAPO_BROWSER, which wins over config.json", () => {
  const exists = has("/a/one", "/b/two", "/c/three");
  assert.deepEqual(find({ flag: "/a/one", config: "/c/three", env: { MAPO_BROWSER: "/b/two" }, platform: "linux", exists }), { path: "/a/one", source: "--browser" });
  assert.deepEqual(find({ config: "/c/three", env: { MAPO_BROWSER: "/b/two" }, platform: "linux", exists }), { path: "/b/two", source: "MAPO_BROWSER" });
  assert.deepEqual(find({ config: "/c/three", env: {}, platform: "linux", exists }), { path: "/c/three", source: "browser in config.json" });
});

test("browser: a name stands for a browser, and what was said is never replaced by another", () => {
  assert.equal(find({ flag: "edge", platform: "win32", env: WIN, exists: has(CHROME, EDGE) })?.path, EDGE);
  assert.equal(find({ flag: "chrome", platform: "win32", env: WIN, exists: has(CHROME, EDGE) })?.path, CHROME);
  assert.throws(() => find({ flag: "chromium", platform: "win32", env: WIN, exists: has(CHROME) }), /--browser says "chromium", but no such browser was found/);
  assert.throws(() => find({ flag: "/not/there", platform: "linux", env: {}, exists: has(CHROME) }), /--browser says "\/not\/there", which is not a file or a program/);
  assert.throws(() => find({ env: { MAPO_BROWSER: "/gone" }, platform: "linux", exists: has("/usr/bin/chromium") }), /MAPO_BROWSER says "\/gone"/);
});
