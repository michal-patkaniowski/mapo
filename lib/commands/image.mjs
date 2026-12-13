import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readJson } from "../adapters/fs.mjs";
import { buildPage } from "../render/pipeline.mjs";
import { makeImage, oldPictures } from "../services/image.mjs";
import { normalizeOptions, withDefaults } from "../../core/image.cjs";

/**
 * The pictures to make: one from the flags when they describe one (or when the map lists none), else every picture the map lists, with the flags over each.
 * @param {import("../../types/index.js").FeatureContext} ctx
 * @returns {{ file: string, options: Partial<import("../../core/image.cjs").ImageOptions> }[]}
 */
function plan({ ports, id, flags }) {
  const p = ports.featurePaths(id);
  const listed = /** @type {import("../../types/index.js").ExportSpec[]} */ (readJson(p.feature).exports ?? []);
  const { options: given, errors } = normalizeOptions({
    format: flags.format, scale: flags.scale, theme: flags.theme, transparent: flags.transparent || undefined,
    footer: flags["no-footer"] ? false : undefined, legend: flags["no-legend"] ? false : undefined, select: flags.select, flow: flags.flow, edges: flags.edges,
  }, "option");
  if (errors.length) throw new Error(errors.join("\n"));
  if (flags.out || !listed.length) {
    const format = withDefaults(given, flags.out).format;
    return [{ file: flags.out ? path.resolve(flags.out) : path.join(ports.env.dir, "dist", `${id}.${format}`), options: given }];
  }
  return listed.map(({ file, ...own }) => ({ file: path.resolve(p.dir, file), options: { ...normalizeOptions(own, "exports").options, ...given } }));
}

/**
 * mapo image [id]: the picture of the map as PNG or SVG, made by the page itself in a headless browser; every picture the map lists in `exports`
 * (or the one the flags describe); with --check, only says which listed pictures are missing or older than the map.
 * @param {import("../../types/index.js").FeatureContext} ctx
 * @returns {boolean}
 */
function run(ctx) {
  const { env, ports, id, flags } = ctx;
  const pictures = plan(ctx);
  if (flags.check) {
    const p = ports.featurePaths(id);
    const old = oldPictures(ports, { files: pictures.map((x) => x.file), inputs: [p.feature, p.derived] });
    for (const o of old) console.log(`  ${o.why === "missing" ? "missing" : "older than the map"}: ${path.relative(process.cwd(), o.file) || o.file}`);
    console.log(old.length ? `${id}: ${old.length} of ${pictures.length} picture${pictures.length === 1 ? "" : "s"} to make again (mapo image ${id})` : `${id}: ${pictures.length} picture${pictures.length === 1 ? "" : "s"} up to date`);
    return old.length === 0;
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mapo-image-"));
  try {
    const page = buildPage(env, id, { out: path.join(tmp, `${id}.html`) }).file;
    let said = false;
    for (const pic of pictures) {
      const r = makeImage(ports, { page, out: pic.file, options: pic.options, browser: /** @type {string | undefined} */ (flags.browser) });
      if (!said) { console.log(`  browser: ${r.browser} (${r.source})`); said = true; }
      if (r.note) console.warn(`  warn  ${r.note}`);
      console.log(`${id}: wrote ${r.file} (${(r.bytes / 1024).toFixed(0)} KB${r.width ? `, ${r.width} x ${r.height}` : ""})`);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return true;
}

export default { perFeature: true, run };
