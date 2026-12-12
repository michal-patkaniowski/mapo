// The page's script files are listed once, in viewer/manifest.json, and the build inlines exactly those, in that order.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderHtml, buildModel, loadVocabulary } from "../lib/render/build.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "viewer", "manifest.json"), "utf8"));
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");

test("manifest: every listed file exists, none is listed twice", () => {
  for (const f of [...manifest.styles, ...manifest.scripts]) assert.ok(fs.existsSync(path.join(root, f)), `${f} is listed but missing`);
  assert.equal(new Set(manifest.scripts).size, manifest.scripts.length, "a script is listed twice");
  assert.equal(new Set(manifest.styles).size, manifest.styles.length, "a style is listed twice");
});

test("manifest: every script and style file in viewer/ is listed, so a new one cannot be forgotten", () => {
  const walk = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(`${dir}/${d.name}`) : [`${dir}/${d.name}`]));
  const files = walk("viewer");
  const scripts = files.filter((f) => /\.(js|cjs)$/.test(f));
  const styles = files.filter((f) => f.endsWith(".css"));
  assert.deepEqual(scripts.filter((f) => !manifest.scripts.includes(f)), [], "a script in viewer/ that the page would not load: add it to viewer/manifest.json");
  assert.deepEqual(styles.filter((f) => !manifest.styles.includes(f)), [], "a stylesheet in viewer/ that the page would not load: add it to viewer/manifest.json");
});

test("manifest: the page holds each listed script once, in the listed order, after the model", () => {
  const vocab = loadVocabulary({ dir: path.join(root, ".mapo-none") });
  const html = renderHtml(buildModel({ feature: { id: "f", title: "T" }, vocabulary: vocab, derived: null }));
  let at = html.indexOf("const MODEL = ");
  assert.ok(at > 0);
  for (const f of manifest.scripts) {
    const text = read(f);
    // a module (.cjs) is plain CommonJS that the build wraps so the page gets window.MapoXxx
    const name = "Mapo" + path.basename(f, ".cjs").replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase());
    const body = f.endsWith(".cjs") ? `(function (module) {\n${text}\nwindow.${name} = module.exports;\n})({ exports: {} });` : text;
    const i = html.indexOf(`<script>\n${body}\n</script>`, at);
    assert.ok(i > at, `${f} is not in the page after the previous script`);
    assert.equal(html.indexOf(text, i + text.length), -1, `${f} appears twice`);
    at = i;
  }
  assert.equal((html.match(/<script>/g) || []).length, manifest.scripts.length + 1);
});

test("manifest: a file it lists that cannot be read is an error that names the file", () => {
  const model = buildModel({ feature: { id: "f", title: "T" }, vocabulary: loadVocabulary({ dir: path.join(root, ".mapo-none") }), derived: null });
  assert.throws(() => renderHtml(model, { manifest: { ...manifest, scripts: [...manifest.scripts, "viewer/nope.js"] } }), /manifest\.json lists viewer\/nope\.js/);
});
