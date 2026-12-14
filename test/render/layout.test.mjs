// `layout` in config.json and in feature.json: checked by `mapo validate`, applied by `mapo build` (lib/render/pipeline.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkFeature, buildPage } from "../../lib/render/pipeline.mjs";

/** A data folder with one map; returns the environment the pipeline reads. */
function setup(config, featureLayout) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mapo-layout-"));
  const featureDir = path.join(dir, "features", "f");
  fs.mkdirSync(featureDir, { recursive: true });
  const feature = {
    id: "f", title: "F", groups: [{ id: "g", label: "G" }],
    components: [{ id: "leaf", name: "leaf", group: "g", planned: "new" }, { id: "top", name: "top", group: "g", planned: "new" }],
    edges: [{ from: "top", to: "leaf", type: "calls" }],
  };
  if (featureLayout !== undefined) feature.layout = featureLayout;
  fs.writeFileSync(path.join(featureDir, "feature.json"), JSON.stringify(feature));
  return { cwd: dir, dir, repo: dir, config, featuresDir: path.join(dir, "features") };
}
const modelOf = (file) => JSON.parse(String(/const MODEL = (.*);\r?\n/.exec(fs.readFileSync(file, "utf8"))?.[1]));
const layoutOf = (env) => { const out = path.join(env.dir, "out.html"); buildPage(env, "f", { out }); return modelOf(out).layout; };

test("validate: a layout that is not understood is a warning, an error under --strict", () => {
  const env = setup({ layout: { orderByFlow: "sometimes" } });
  const loose = checkFeature(env, "f");
  assert.deepEqual(loose.errors, []);
  assert.deepEqual(loose.warnings, ['layout.orderByFlow: must be true or false, not "sometimes"']);
  assert.deepEqual(checkFeature(env, "f", { strict: true }).errors, ['layout.orderByFlow: must be true or false, not "sometimes"']);
  assert.deepEqual(checkFeature(setup({}), "f").warnings, []);
});

test("build: the page's model has the layout: on by default, off from config.json, and the map's own key wins", () => {
  assert.deepEqual(layoutOf(setup({})), { orderByFlow: true, direction: "horizontal" });
  assert.deepEqual(layoutOf(setup({ layout: { orderByFlow: false } })), { orderByFlow: false, direction: "horizontal" });
  assert.deepEqual(layoutOf(setup({ layout: { orderByFlow: false } }, { orderByFlow: true })), { orderByFlow: true, direction: "horizontal" });
});

test("build: a layout that is not understood is reported and the default is used", () => {
  const env = setup({ layout: { orderByFlow: 3 } });
  const r = buildPage(env, "f", { out: path.join(env.dir, "out.html") });
  assert.deepEqual(r.themeWarnings, ["layout.orderByFlow: must be true or false, not 3"]);
  assert.deepEqual(layoutOf(setup({ layout: { orderByFlow: 3 } })), { orderByFlow: true, direction: "horizontal" });
  assert.deepEqual(layoutOf(setup({ layout: { direction: "vertical" } }, { direction: "horizontal" })), { orderByFlow: true, direction: "horizontal" });
  assert.deepEqual(layoutOf(setup({ layout: { direction: "vertical" } })), { orderByFlow: true, direction: "vertical" });
});
