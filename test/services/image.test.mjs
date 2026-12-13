// The picture service: what is run, what is read back, and that only a good answer is written.
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { createRequire } from "node:module";
import { makeImage, oldPictures, NoBrowserError } from "../../lib/services/image.mjs";
import { fakePorts, defined } from "../fakes.mjs";
const I = createRequire(import.meta.url)("../../core/image.cjs");

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("0000000d49484452", "hex"), Buffer.from("00000320000001900806000000", "hex"), Buffer.alloc(8)]);
const page = (state, body, note = "") => `<html><body><pre id="mapo-export" data-state="${state}"${note ? ` data-note="${note}"` : ""}>${body}</pre></body></html>`;
const good = page("done", "data:image/png;base64," + PNG.toString("base64"));
const run = (stdout, extra = {}) => ({ status: 0, stdout, stderr: "", timedOut: false, error: null, ...extra });
const withBrowser = (answer, found = { path: "/usr/bin/chrome", source: "found on this machine" }) => fakePorts({ browser: { find: () => found, run: () => answer } });
/** what the fake file system holds at a path */
const bytesAt = (p, file) => defined(p.fs.bytes.get(path.resolve(file)), `bytes at ${file}`);

test("image service: runs the browser on the page with the request in its address, and writes the PNG it printed", () => {
  const p = fakePorts({ browser: { find: () => ({ path: "/usr/bin/chrome", source: "MAPO_BROWSER" }), run: () => run(good) } });
  const r = makeImage(p, { page: "/tmp/p.html", out: "/out/map.png", options: { theme: "dark", flow: "f-save" } });
  assert.deepEqual([r.file, r.bytes, r.width, r.height, r.browser, r.source], ["/out/map.png", PNG.length, 800, 400, "/usr/bin/chrome", "MAPO_BROWSER"]);
  assert.equal(Buffer.compare(Buffer.from(bytesAt(p, "/out/map.png")), PNG), 0);
  const call = defined(p.browser.calls.find((c) => c[0] === "run"));
  const args = /** @type {string[]} */ (call[2]);
  assert.equal(call[1], "/usr/bin/chrome");
  assert.ok(args.includes("--headless=new") && args.includes("--dump-dom"));
  assert.ok(args.some((a) => a.startsWith("--virtual-time-budget=")), "the browser waits for the picture");
  const url = defined(args.at(-1));
  assert.match(url, /^file:\/\/.*p\.html#mapo-export=/);
  assert.deepEqual(I.parseRequest(url.slice(url.indexOf("#"))), { format: "png", scale: 2, theme: "dark", transparent: false, footer: true, legend: true, select: null, flow: "f-save", edges: null });
});

test("image service: the format comes from the file name, and an SVG is written as text", () => {
  const p = withBrowser(run(page("done", "&lt;svg xmlns=&quot;x&quot;&gt;&lt;g/&gt;&lt;/svg&gt;")));
  const r = makeImage(p, { page: "/p.html", out: "/out/m.svg" });
  assert.equal(r.width, null);
  assert.equal(Buffer.from(bytesAt(p, "/out/m.svg")).toString(), '<svg xmlns="x"><g/></svg>\n');
});

test("image service: the page's note (a lowered scale) comes back", () => {
  const p = withBrowser(run(page("done", "data:image/png;base64," + PNG.toString("base64"), "scale 3 lowered to 2")));
  assert.equal(makeImage(p, { page: "/p.html", out: "/o.png" }).note, "scale 3 lowered to 2");
});

test("image service: no browser is a NoBrowserError that says what to set", () => {
  const p = withBrowser(null, /** @type {any} */ (null));
  assert.throws(() => makeImage(p, { page: "/p.html", out: "/o.png" }), (e) => e instanceof NoBrowserError && e.code === "NO_BROWSER" && /MAPO_BROWSER/.test(e.message) && /Export button/.test(e.message));
});

test("image service: a bad answer is an error that says why, and nothing is written", () => {
  /** @type {[ReturnType<typeof run>, RegExp][]} */
  const cases = [
    [run("<html></html>", { status: 1, stderr: "boom\nit failed" }), /printed no picture \(exit code 1\): boom \| it failed/],
    [run(page("error", "there is no flow &quot;x&quot; in this map")), /the page could not make the picture: there is no flow "x" in this map/],
    [run(page("wait", "")), /did not finish making/],
    [run(page("done", "data:image/png;base64," + Buffer.from("this is not a png, not at all, not at all, no").toString("base64"))), /not a PNG/],
    [run(page("done", "hello")), /not a PNG/],
    [run("", { timedOut: true }), /did not finish in time/],
    [run("", { error: "spawn ENOENT" }), /could not start .*spawn ENOENT/],
  ];
  for (const [answer, message] of cases) {
    const p = withBrowser(answer);
    p.fs.writeBytes("/o.png", Uint8Array.from([9]));
    assert.throws(() => makeImage(p, { page: "/p.html", out: "/o.png" }), message);
    assert.deepEqual([...bytesAt(p, "/o.png")], [9], "the older picture is left as it was");
  }
});

test("image service: the browser is looked for with --browser, then config.json", () => {
  const p = fakePorts({ env: { config: { browser: "edge" } }, browser: { find: (o) => ({ path: JSON.stringify(o), source: "x" }), run: () => run(good) } });
  assert.equal(makeImage(p, { page: "/p.html", out: "/o.png", browser: "chrome" }).browser, '{"flag":"chrome","config":"edge"}');
});

test("image service: which pictures are missing or older than the map's files", () => {
  const p = fakePorts({ files: { "/f/feature.json": "{}", "/f/derived.json": "{}" } });
  p.fs.writeBytes("/f/old.png", Uint8Array.from([1]));      // written first, so older than ...
  p.fs.writeText("/f/derived.json", "{ }");                 // ... the file that was rewritten after it
  p.fs.writeBytes("/f/new.png", Uint8Array.from([1]));
  assert.deepEqual(oldPictures(p, { files: ["/f/old.png", "/f/new.png", "/f/none.png"], inputs: ["/f/feature.json", "/f/derived.json", "/f/no-derived.json"] }), [
    { file: "/f/old.png", why: "older" }, { file: "/f/none.png", why: "missing" },
  ]);
});
