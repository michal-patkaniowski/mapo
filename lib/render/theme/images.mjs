import fs from "node:fs";
import path from "node:path";
import tokens from "../../../core/theme-tokens.cjs";

const { LIMITS } = tokens;

// Brand images are embedded in the page as data: URIs, so a page never fetches anything. Checked for size, type and script.
/** @type {Record<string, string>} */
export const IMAGE_TYPES = { svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", ico: "image/x-icon" };
export const IMAGE_RE = /\.(svg|png|jpe?g|webp|gif|ico)$/i;

/**
 * @param {string} ext
 * @param {Buffer} buf
 * @returns {boolean}
 */
function looksLike(ext, buf) {
  const head = buf.subarray(0, 16);
  if (ext === "png") return head.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  if (ext === "jpg" || ext === "jpeg") return head[0] === 0xff && head[1] === 0xd8;
  if (ext === "gif") return head.subarray(0, 3).toString("latin1") === "GIF";
  if (ext === "webp") return head.subarray(0, 4).toString("latin1") === "RIFF" && head.subarray(8, 12).toString("latin1") === "WEBP";
  if (ext === "ico") return head[0] === 0 && head[1] === 0 && head[2] === 1 && head[3] === 0;
  if (ext === "svg") return /^\s*(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(buf.toString("utf8", 0, 2048).replace(/^﻿/, ""));
  return false;
}

/**
 * Read a brand image and return a data: URI, or report why not.
 * @param {string} file
 * @param {import("../../../types/index.js").AddIssue} add
 * @param {string} where
 * @returns {string | null} the data: URI, or null (and why, through `add`)
 */
export function readImage(file, add, where) {
  /** @param {string} message */
  const fail = (message) => { add("error", where, message); return null; };
  const ext = (file.match(IMAGE_RE) || [])[1]?.toLowerCase();
  if (!ext) return fail(`"${file}" is not an image file (svg, png, jpg, webp, gif or ico)`);
  let buf;
  try { buf = fs.readFileSync(file); } catch { return fail(`cannot read ${file}`); }
  if (buf.length > LIMITS.imageBytes) return fail(`${path.basename(file)} is ${Math.ceil(buf.length / 1024)} KB, the limit is ${LIMITS.imageBytes / 1024} KB`);
  if (!looksLike(ext, buf)) return fail(`${path.basename(file)} does not look like a ${ext} file`);
  if (ext === "svg" && /<script|javascript:|\son[a-z]+\s*=/i.test(buf.toString("utf8"))) return fail(`${path.basename(file)} contains script; an svg logo must be a plain image`);
  return `data:${IMAGE_TYPES[ext]};base64,${buf.toString("base64")}`;
}
