// The picture of a map, made by the page itself: a browser opens the built page with a request in its address, the page draws the chart and
// writes the PNG or SVG into itself, and the browser prints the page. This reads what it printed and writes the file, and only a good one.
// (The page is built by the command, since a service may not use the render layer; this gets its path.)
import { pathToFileURL } from "node:url";
import { withDefaults, encodeRequest, readAnswer, decodeAnswer, pngSize } from "../../core/image.cjs";

/** The error a command can tell from the others: there is no browser to make a picture with. */
export class NoBrowserError extends Error {
  constructor() {
    super("no browser found to make the picture with. Set MAPO_BROWSER (or --browser, or \"browser\" in config.json) to a Chrome, Edge or Chromium, or use the page's Export button, which needs none");
    this.code = "NO_BROWSER";
  }
}

/** How much time the page is given to draw, in the browser's own (virtual) time, which runs as fast as the page works. */
const BUDGET_MS = 30000;

/**
 * Makes one picture of the map whose built page is at `page`, and writes it to `out`.
 * @param {import("../../types/index.js").Ports} ports
 * @param {{ page: string, out: string, options?: Partial<import("../../core/image.cjs").ImageOptions>, browser?: string, timeoutMs?: number }} input
 * @returns {{ file: string, bytes: number, width: number | null, height: number | null, browser: string, source: string, note: string }}
 */
export function makeImage(ports, { page, out, options = {}, browser: flag, timeoutMs }) {
  const found = ports.browser.find({ flag, config: /** @type {string | undefined} */ (ports.env.config?.browser) });
  if (!found) throw new NoBrowserError();
  const opts = withDefaults(options, out);
  const url = `${pathToFileURL(page).href}#${encodeRequest(opts)}`;
  const r = ports.browser.run(found.path, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--mute-audio", `--virtual-time-budget=${BUDGET_MS}`, "--dump-dom", url], { timeoutMs });
  const tail = (/** @type {string} */ t) => t.trim().split(/\r?\n/).slice(-3).join(" | ").slice(0, 300);
  if (r.error) throw new Error(`could not start ${found.path}: ${r.error}`);
  if (r.timedOut) throw new Error(`${found.path} did not finish in time`);
  const answer = readAnswer(r.stdout);
  if (!answer) throw new Error(`${found.path} printed no picture (exit code ${r.status})${r.stderr.trim() ? `: ${tail(r.stderr)}` : ""}`);
  if (answer.state === "error") throw new Error(`the page could not make the picture: ${answer.body}`);
  if (answer.state !== "done") throw new Error("the page did not finish making the picture");
  const decoded = decodeAnswer(answer.body, opts.format);
  if ("error" in decoded) throw new Error(decoded.error);
  const size = opts.format === "png" ? pngSize(decoded.bytes) : null;
  ports.fs.writeBytes(out, decoded.bytes);
  return { file: out, bytes: decoded.bytes.length, width: size ? size.width : null, height: size ? size.height : null, browser: found.path, source: found.source, note: answer.note };
}

/**
 * Which of the pictures a map keeps are missing or older than the map's own files (feature.json, derived.json).
 * @param {import("../../types/index.js").Ports} ports
 * @param {{ files: string[], inputs: string[] }} input  the pictures, and the files they are made from
 * @returns {{ file: string, why: "missing" | "older" }[]}
 */
export function oldPictures(ports, { files, inputs }) {
  const newest = Math.max(0, ...inputs.map((f) => ports.fs.mtimeMs(f) ?? 0));
  /** @type {{ file: string, why: "missing" | "older" }[]} */
  const old = [];
  for (const file of files) {
    const t = ports.fs.mtimeMs(file);
    if (t === null) old.push({ file, why: "missing" });
    else if (t < newest) old.push({ file, why: "older" });
  }
  return old;
}
