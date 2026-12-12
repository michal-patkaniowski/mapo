import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

// what the services use through ports.fs; a fake in test/fakes.mjs has the same functions
export const exists = (p) => fs.existsSync(p);
export const readText = (p) => fs.readFileSync(p, "utf8");
/** Creates the folders above the file when they are missing. */
export function writeText(p, text) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, text, "utf8");
}
export const mkdirp = (p) => void fs.mkdirSync(p, { recursive: true });
export const realPath = (p) => fs.realpathSync.native(p);

export function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    throw new Error(`Cannot read JSON ${file}: ${e.message}`);
  }
}

export function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n", "utf8");
}

export function sha1(text) {
  return crypto.createHash("sha1").update(text).digest("hex").slice(0, 12);
}

/** Tiny .env parser (KEY=value, # comments, optional quotes). Does not touch process.env. */
export function parseEnvFile(file) {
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
