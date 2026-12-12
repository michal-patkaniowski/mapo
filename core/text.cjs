/**
 * @param {string} p
 * @returns {string}
 */
function toPosix(p) {
  return p.split("\\").join("/");
}

/**
 * JSON for inlining inside a <script> block: "<" is escaped so "</script>" can never appear,
 * and the two JS line-separator characters are escaped.
 * @param {unknown} data
 * @returns {string}
 */
function scriptSafeJson(data) {
  return JSON.stringify(data)
    .split("<").join("\\u003c")
    .split(String.fromCharCode(0x2028)).join("\\u2028")
    .split(String.fromCharCode(0x2029)).join("\\u2029");
}

/**
 * @param {string} s
 * @returns {string}
 */
function slugify(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

module.exports = { toPosix, scriptSafeJson, slugify };
