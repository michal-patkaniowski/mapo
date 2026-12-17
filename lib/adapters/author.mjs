import { execFileSync } from "node:child_process";

/**
 * The name a reader's messages are written under, unless they change it in the page's Settings: `threads.author` of config.json, then
 * MAPO_AUTHOR, then the git user (`user.name`) of the data folder's repository, then "reader". It is a label, not a login.
 * @param {{ dir: string, config: import("../../types/index.js").Config }} env
 * @param {Record<string, string | undefined>} [vars]
 * @returns {string}
 */
export function resolveAuthor(env, vars = process.env) {
  const said = [env.config.threads?.author, vars.MAPO_AUTHOR].find((v) => typeof v === "string" && v.trim());
  if (said) return said.trim();
  try {
    const out = execFileSync("git", ["-C", env.dir, "config", "user.name"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    if (out) return out;
  } catch (_) { /* no git here, or no name set */ }
  return "reader";
}
