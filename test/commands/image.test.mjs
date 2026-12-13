// `mapo image` and `mapo all` as commands, on the fixture repository with a browser that answers as the page would (the page itself is tried
// in a real browser by e2e/export-image.spec.mjs): which pictures are made, where, with which options, and what is left alone.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fixture, FEATURE } from "../fixture.mjs";
import { resolveEnv } from "../../lib/adapters/env.mjs";
import { createPorts } from "../../lib/adapters/ports.mjs";
import image from "../../lib/commands/image.mjs";
import all from "../../lib/commands/all.mjs";
import { fakeBrowser } from "../fakes.mjs";
const I = createRequire(import.meta.url)("../../core/image.cjs");

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("0000000d49484452", "hex"), Buffer.from("00000320000001900806000000", "hex"), Buffer.alloc(8)]);
const pre = (state, body) => `<pre id="mapo-export" data-state="${state}">${body}</pre>`;

/** The fixture is made once (its commit dates count up with every call, so it is for one call a process), and each test gets a copy. */
let original = null;
function copyOfFixture() {
  original ??= fixture();
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), "mapo-image-test-"));
  fs.cpSync(original, copy, { recursive: true });
  return copy;
}

/** A repository with the fixture map, listing these exports; the command's context with a browser that answers for the page. */
function setup(exportsList, browser) {
  const repo = copyOfFixture();
  const dir = path.join(repo, ".mapo");
  const file = path.join(dir, "features", "fx", "feature.json");
  fs.writeFileSync(file, JSON.stringify({ ...FEATURE, ...(exportsList ? { exports: exportsList } : {}) }, null, 2));
  const env = resolveEnv({ dir, repo });
  const requests = [];
  const answering = fakeBrowser({
    find: () => ({ path: "/fake/chrome", source: "test" }),
    run: (_b, args) => {
      const url = /** @type {string} */ (args.at(-1));
      const request = I.parseRequest(url.slice(url.indexOf("#")));
      requests.push(request);
      return { status: 0, stderr: "", timedOut: false, error: null, stdout: request.format === "svg" ? pre("done", "&lt;svg xmlns=&quot;x&quot;&gt;&lt;/svg&gt;") : pre("done", "data:image/png;base64," + PNG.toString("base64")) };
    },
    ...browser,
  });
  const ports = { ...createPorts({ env }), browser: answering };
  const ctx = (flags = {}) => ({ env, ports, flags, id: "fx" });
  return { repo, dir, ctx, requests, answering, feature: file };
}
/** console output of a function, kept */
function quiet(fn) {
  const saved = [console.log, console.warn];
  /** @type {string[]} */
  const out = [];
  console.log = console.warn = (...a) => void out.push(a.join(" "));
  try { return { result: fn(), out }; } finally { [console.log, console.warn] = saved; }
}

test("mapo image: with nothing listed and no flags it writes <dir>/dist/<id>.png", () => {
  const s = setup(null);
  const { result } = quiet(() => image.run(s.ctx()));
  assert.equal(result, true);
  assert.equal(Buffer.compare(fs.readFileSync(path.join(s.dir, "dist", "fx.png")), PNG), 0);
  assert.deepEqual(s.requests, [{ format: "png", scale: 2, theme: "light", transparent: false, footer: true, legend: true, select: null, flow: null, edges: null }]);
});

test("mapo image: --out and the flags make one picture, the format from the file's name", () => {
  const s = setup([{ file: "ignored.png" }]);
  const out = path.join(s.repo, "docs", "flow.svg");
  quiet(() => image.run(s.ctx({ out, flow: "F1", theme: "dark", scale: "3", transparent: true, "no-footer": true, "no-legend": true, edges: "calls" })));
  assert.equal(fs.readFileSync(out, "utf8"), '<svg xmlns="x"></svg>\n');
  assert.deepEqual(s.requests, [{ format: "svg", scale: 3, theme: "dark", transparent: true, footer: false, legend: false, select: null, flow: "F1", edges: ["calls"] }]);
  assert.equal(fs.existsSync(path.join(s.dir, "features", "fx", "ignored.png")), false, "the listed pictures are not made when the flags say which one");
});

test("mapo image: makes every picture the map lists, each with its own options, the file relative to the feature's folder", () => {
  const s = setup([{ file: "../../../docs/map.png" }, { file: "../../../docs/flow.svg", flow: "F1", theme: "dark" }, { file: "sel", format: "png", select: "alpha", scale: 1 }]);
  quiet(() => image.run(s.ctx()));
  assert.ok(fs.existsSync(path.join(s.repo, "docs", "map.png")) && fs.existsSync(path.join(s.repo, "docs", "flow.svg")));
  assert.ok(fs.existsSync(path.join(s.dir, "features", "fx", "sel")));
  assert.deepEqual(s.requests.map((r) => [r.format, r.theme, r.flow, r.select, r.scale]), [["png", "light", null, null, 2], ["svg", "dark", "F1", null, 2], ["png", "light", null, "alpha", 1]]);
});

test("mapo image: a flag is checked before any browser is started", () => {
  const s = setup(null);
  assert.throws(() => image.run(s.ctx({ scale: "9" })), /scale must be one of 1, 2, 3/);
  assert.deepEqual(s.answering.calls, []);
});

test("mapo image: a page that fails to draw is an error, and the picture that was there stays", () => {
  const s = setup(null, { run: () => ({ status: 0, stderr: "", timedOut: false, error: null, stdout: pre("error", "no flow") }) });
  const target = path.join(s.dir, "dist", "fx.png");
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, "old");
  assert.throws(() => quiet(() => image.run(s.ctx())), /the page could not make the picture: no flow/);
  assert.equal(fs.readFileSync(target, "utf8"), "old");
});

test("mapo image --check: says which listed pictures are missing or older than the map, starts no browser, and fails for them", () => {
  const s = setup([{ file: "../../../docs/map.png" }]);
  let r = quiet(() => image.run(s.ctx({ check: true })));
  assert.equal(r.result, false);
  assert.match(r.out.join("\n"), /missing: .*map\.png[\s\S]*1 of 1 picture to make again/);
  quiet(() => image.run(s.ctx()));
  r = quiet(() => image.run(s.ctx({ check: true })));
  assert.equal(r.result, true);
  assert.match(r.out.join("\n"), /1 picture up to date/);
  const later = new Date(Date.now() + 60000);
  fs.utimesSync(s.feature, later, later);
  r = quiet(() => image.run(s.ctx({ check: true })));
  assert.equal(r.result, false);
  assert.match(r.out.join("\n"), /older than the map/);
  assert.equal(s.answering.calls.filter((c) => c[0] === "run").length, 1, "only the one real make started a browser");
});

test("mapo all: makes the pictures the map lists after the page; one that lists none never starts a browser", () => {
  const listed = setup([{ file: "../../../docs/map.png" }]);
  const { result } = quiet(() => all.run(listed.ctx({ out: path.join(listed.repo, "page.html") })));
  assert.equal(result, true);
  assert.ok(fs.existsSync(path.join(listed.repo, "docs", "map.png")));
  assert.ok(fs.existsSync(path.join(listed.repo, "page.html")), "--out is the page's, not the pictures'");
  assert.equal(listed.requests.length, 1);
  const none = setup(null);
  quiet(() => all.run(none.ctx()));
  assert.deepEqual(none.answering.calls, [], "no exports: no browser");
  assert.ok(fs.existsSync(path.join(none.dir, "dist", "fx.html")));
});

test("mapo all: with no browser the page is built, a warning says why the pictures were not, and it is not a failure", () => {
  const s = setup([{ file: "../../../docs/map.png" }], { find: () => null });
  const { result, out } = quiet(() => all.run(s.ctx()));
  assert.equal(result, true);
  assert.ok(fs.existsSync(path.join(s.dir, "dist", "fx.html")));
  assert.equal(fs.existsSync(path.join(s.repo, "docs", "map.png")), false);
  assert.match(out.join("\n"), /warn  the pictures in "exports" were not made: no browser found.*MAPO_BROWSER/);
});

test("mapo all: a picture that cannot be made for another reason is still an error", () => {
  const s = setup([{ file: "../../../docs/map.png" }], { run: () => ({ status: 1, stderr: "", timedOut: false, error: null, stdout: "" }) });
  assert.throws(() => quiet(() => all.run(s.ctx())), /printed no picture/);
});
