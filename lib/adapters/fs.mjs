import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

// what the services use through ports.fs; a fake in test/fakes.mjs has the same functions
/**
 * @param {string} p
 * @returns {boolean}
 */
export const exists = (p) => fs.existsSync(p);
/**
 * @param {string} p
 * @returns {string}
 */
export const readText = (p) => fs.readFileSync(p, "utf8");
/**
 * Creates the folders above the file when they are missing.
 * @param {string} p
 * @param {string} text
 * @returns {void}
 */
export function writeText(p, text) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, text, "utf8");
}
/**
 * @param {string} p
 * @returns {void}
 */
export const mkdirp = (p) => void fs.mkdirSync(p, { recursive: true });
/**
 * @param {string} p
 * @returns {string}
 */
export const realPath = (p) => fs.realpathSync.native(p);

/**
 * The names in a folder, sorted; none when there is no such folder.
 * @param {string} dir
 * @returns {string[]}
 */
export const list = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []);

/**
 * Reads a JSON file; the content is somebody's file, so what is in it is checked where it is used.
 * @param {string} file
 * @returns {any}
 */
export function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    throw new Error(`Cannot read JSON ${file}: ${/** @type {Error} */ (e).message}`);
  }
}

/**
 * @param {string} file
 * @param {unknown} data
 * @returns {void}
 */
export function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n", "utf8");
}

/**
 * A short content hash (12 hex characters).
 * @param {string} text
 * @returns {string}
 */
export function sha1(text) {
  return crypto.createHash("sha1").update(text).digest("hex").slice(0, 12);
}

/**
 * Tiny .env parser (KEY=value, # comments, optional quotes). Does not touch process.env.
 * @param {string} file
 * @returns {Record<string, string>}
 */
export function parseEnvFile(file) {
  /** @type {Record<string, string>} */
  const out = {};
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    if (line.trim().startsWith("#")) continue;
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return out;
}

/**
 * Writes bytes (a picture) so that a failure never leaves half a file: to a neighbour first, then renamed over the target. Creates the folders above.
 * @param {string} p
 * @param {Uint8Array} bytes
 * @returns {void}
 */
export function writeBytes(p, bytes) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const tmp = `${p}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(tmp, bytes);
    fs.renameSync(tmp, p);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

/**
 * When a file was last written, in milliseconds, or null when there is no such file.
 * @param {string} p
 * @returns {number | null}
 */
export function mtimeMs(p) {
  try { return fs.statSync(p).mtimeMs; } catch (_) { return null; }
}
