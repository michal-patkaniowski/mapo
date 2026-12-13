// The picture of a map (core/image.cjs): options, the request in the address, the scale that fits, the footer, and how an answer is read.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const I = createRequire(import.meta.url)("../../core/image.cjs");

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("0000000d49484452", "hex"), Buffer.from("00000320000001900806000000", "hex"), Buffer.alloc(8)]);

test("image options: defaults are a 2x light PNG with a footer", () => {
  assert.deepEqual(I.withDefaults({}), { format: "png", scale: 2, theme: "light", transparent: false, footer: true, legend: true, select: null, flow: null, edges: null });
  assert.equal(I.withDefaults({}, "x/map.svg").format, "svg", "the format comes from the file's extension");
  assert.equal(I.withDefaults({ format: "png" }, "x/map.svg").format, "png", "but what is said wins");
});

test("image options: strings from a command line are understood, wrong values are errors, unknown keys are warnings", () => {
  const ok = I.normalizeOptions({ scale: "3", theme: "dark", transparent: "true", footer: "false", flow: "f-save" }, "--");
  assert.deepEqual(ok.options, { scale: 3, theme: "dark", transparent: true, footer: false, flow: "f-save" });
  assert.deepEqual(I.normalizeOptions({ legend: "false", edges: "data_flow, control_flow" }).options, { legend: false, edges: ["data_flow", "control_flow"] });
  assert.deepEqual(I.normalizeOptions({ edges: ["a"] }).options, { edges: ["a"] });
  assert.match(I.normalizeOptions({ edges: " , " }, "--edges").errors[0], /--edges: edges must name at least one kind of edge/);
  assert.deepEqual(ok.errors, []);
  const bad = I.normalizeOptions({ scale: 4, theme: "blue", format: "gif", transparent: "yes", select: "", colour: 1 }, "exports[0]");
  assert.equal(bad.errors.length, 5);
  assert.ok(bad.errors.every((e) => e.startsWith("exports[0]: ")));
  assert.deepEqual(bad.warnings, ['exports[0]: unknown option "colour"']);
  assert.deepEqual(I.normalizeOptions({ file: "a.png" }).warnings, [], "file belongs to the list entry, not to the options");
});

test("image request: what is put in the address is read back, and a plain page is not a request", () => {
  const h = I.encodeRequest({ scale: 3, theme: "dark", select: "a b&c" });
  assert.ok(h.startsWith("mapo-export="));
  assert.ok(!/[ &"]/.test(h), "safe in an address");
  assert.deepEqual(I.parseRequest("#" + h), { format: "png", scale: 3, theme: "dark", transparent: false, footer: true, legend: true, select: "a b&c", flow: null, edges: null });
  assert.equal(I.parseRequest(""), null);
  assert.equal(I.parseRequest("#c-1"), null);
  assert.match(I.parseRequest("#mapo-export=%7Bnot json").error, /cannot be read/);
  assert.match(I.parseRequest("#mapo-export=" + encodeURIComponent('{"scale":9}')).error, /scale must be one of/);
});

test("image scale: lowered to fit the canvas, and said so; a map that cannot fit at all is told to make an SVG", () => {
  assert.deepEqual(I.fitScale(1800, 1000, 2), { scale: 2, lowered: false, message: null, tooBig: false });
  const wide = I.fitScale(7200, 1000, 3);
  assert.equal(wide.scale, 2);
  assert.equal(wide.message, "scale 3 lowered to 2: the map is 7200 wide");
  const area = I.fitScale(9000, 9000, 3);
  assert.equal(area.scale, 1, "never below 1");
  assert.equal(area.tooBig, true, "81 million pixels at 1x is more than the area allowed");
  const huge = I.fitScale(20000, 900, 2);
  assert.equal(huge.tooBig, true);
  assert.equal(huge.scale, 1);
  assert.match(huge.message, /make an SVG/);
});

test("image footer: the title, the head, and where Mapo is", () => {
  assert.equal(I.footerText({ title: "Workspace", head: "0123456789abcdef" }), "Workspace · code @ 01234567 · Mapo · https://github.com/michal-patkaniowski/mapo");
  assert.equal(I.footerText({ title: "Workspace" }), "Workspace · Mapo · https://github.com/michal-patkaniowski/mapo");
  assert.ok(!/derived/.test(I.footerText({ title: "W", head: "abc" })), "the footer does not say when the facts were derived");
});

test("image legend: sections one under another, items wrapped at the right edge, nothing for an empty section", () => {
  const L = I.layoutLegend([{ title: "Edges", items: [{ w: 100 }, { w: 100 }, { w: 100 }] }, { title: "Empty", items: [] }, { title: "Marks", items: [{ w: 50 }] }], { width: 380, pad: 10, titleW: 50, gap: 10, rowH: 20, top: 10 });
  assert.deepEqual(L.titles, [{ section: 0, x: 10, y: 10 }, { section: 2, x: 10, y: 50 }]);
  assert.deepEqual(L.items.map((i) => [i.section, i.item, i.x, i.y]), [[0, 0, 60, 10], [0, 1, 170, 10], [0, 2, 60, 30], [2, 0, 60, 50]]);
  assert.equal(L.height, 10 + 3 * 20 + 4);
  assert.deepEqual(I.layoutLegend([{ title: "x", items: [] }], { width: 400 }), { titles: [], items: [], height: 0 });
});

test("image file name: from the map's id, safe as a file name", () => {
  assert.equal(I.fileName("my-feature", "png"), "my-feature.png");
  assert.equal(I.fileName("../a b/c", "svg"), "a-b-c.svg");
  assert.equal(I.fileName("", "png"), "map.png");
});

test("image answer: found in what the browser printed, with its state", () => {
  assert.equal(I.readAnswer("<html><body>no answer</body></html>"), null);
  assert.deepEqual(I.readAnswer('<body><pre id="mapo-export" data-state="done">data:image/png;base64,AAAA</pre></body>'), { state: "done", body: "data:image/png;base64,AAAA", note: "" });
  assert.deepEqual(I.readAnswer('<pre id="mapo-export" data-state="error">a &lt;b&gt; &amp; c</pre>'), { state: "error", body: "a <b> & c", note: "" });
  assert.equal(I.readAnswer('<pre id="mapo-export" data-state="done" data-note="scale 3 lowered to 2: the map is 7200 wide">x</pre>').note, "scale 3 lowered to 2: the map is 7200 wide");
  assert.equal(I.readAnswer('<pre id="mapo-export"></pre>').state, "wait", "no state is not done");
});

test("image answer: a PNG must be a PNG and an SVG must be an SVG, or nothing is written", () => {
  const good = I.decodeAnswer("data:image/png;base64," + PNG.toString("base64"), "png");
  assert.equal(Buffer.compare(Buffer.from(good.bytes), PNG), 0);
  assert.deepEqual(I.pngSize(good.bytes), { width: 800, height: 400 });
  assert.match(I.decodeAnswer("hello", "png").error, /not a PNG/);
  assert.match(I.decodeAnswer("data:image/png;base64," + Buffer.from("not a png at all, not at all, not at all").toString("base64"), "png").error, /signature/);
  assert.match(I.decodeAnswer("data:image/png;base64,", "png").error, /not a PNG/);
  assert.equal(Buffer.from(I.decodeAnswer('<svg xmlns="x"><g/></svg>', "svg").bytes).toString(), '<svg xmlns="x"><g/></svg>\n');
  assert.match(I.decodeAnswer("<html></html>", "svg").error, /not an SVG/);
  assert.equal(I.pngSize(new Uint8Array(40)), null);
});

// ── exports in feature.json ──────────────────────────────────────────
import { validateFeature } from "../../core/validate.cjs";
import { loadVocabulary } from "../../lib/render/build.mjs";
const vocab = loadVocabulary({ dir: "/nowhere" });
const feature = (exports) => ({
  id: "f", title: "F", components: [{ id: "a", name: "A", planned: "new" }],
  flows: [{ id: "f-save", title: "Save", steps: [{ id: "s1", component: "a" }] }], exports,
});

test("validate exports: a good list passes, and none is fine", () => {
  assert.deepEqual(validateFeature(feature(undefined), vocab).errors, []);
  const ok = validateFeature(feature([{ file: "../map.png" }, { file: "flow.svg", flow: "f-save", scale: 3, theme: "dark" }, { file: "x", format: "png", select: "a" }]), vocab);
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.warnings, []);
});

test("validate exports: what is wrong is named by its place", () => {
  const r = validateFeature(feature([{}, { file: "a.gif" }, { file: "a.png", flow: "nope" }, { file: "a.png", select: "f-save" }, { file: "a.png", scale: 5 }, "x"]), vocab);
  assert.deepEqual(r.errors, [
    "exports[0]: file is required (a path, relative to the feature's folder)",
    'exports[1]: file a.gif is neither .png nor .svg, so say "format"',
    'exports[2]: flow names "nope", which is not a flow',
    'exports[3]: select names "f-save", which is not a component',
    "exports[4]: scale must be one of 1, 2, 3",
    "exports[5] must be an object",
  ]);
  assert.deepEqual(validateFeature(feature({ file: "a.png" }), vocab).errors, ["exports must be a list"]);
});

test("validate exports: an unknown option is a warning", () => {
  const r = validateFeature(feature([{ file: "a.png", dpi: 300 }]), vocab);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, ['exports[0]: unknown option "dpi"']);
});
