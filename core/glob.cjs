/**
 * Minimal glob: "**" crosses folders, "*" stays inside one path segment.
 * @param {string} glob
 * @returns {RegExp}
 */
function globToRegex(glob) {
  // Split on "**" first so the "*" it contains is never rewritten by the single-star rule.
  /** @param {string} s */
  const part = (s) => s.replace(/[.+^${}()|[\]\\]/g, (m) => "\\" + m).replace(/\*/g, "[^/]*");
  const re = glob
    .split("**/")
    .map((chunk) => chunk.split("**").map(part).join(".*"))
    .join("(?:.*/)?");
  return new RegExp("^" + re + "$");
}

module.exports = { globToRegex };
