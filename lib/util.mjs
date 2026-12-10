import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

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

export function toPosix(p) {
  return p.split("\\").join("/");
}

/**
 * JSON for inlining inside a <script> block: "<" is escaped so "</script>" can never appear,
 * and the two JS line-separator characters are escaped.
 */
export function scriptSafeJson(data) {
  return JSON.stringify(data)
    .split("<").join("\\u003c")
    .split(String.fromCharCode(0x2028)).join("\\u2028")
    .split(String.fromCharCode(0x2029)).join("\\u2029");
}

export function slugify(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
