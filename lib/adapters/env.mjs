import fs from "node:fs";
import path from "node:path";
import { parseEnvFile, readJson } from "./fs.mjs";

/**
 * Resolve where mapo keeps its data, from (in priority order):
 *   CLI flags > process env > .env in cwd > defaults.
 *
 *   MAPO_DIR   folder (relative to cwd unless absolute) holding config.json, vocabulary.json, features/
 *   MAPO_REPO  git repository the features describe (default: parent of the data folder... i.e. cwd)
 * @param {{ dir?: string, repo?: string }} [flags]
 * @param {string} [cwd]
 * @returns {import("../../types/index.js").Env}
 */
export function resolveEnv(flags = {}, cwd = process.cwd()) {
  const dotenv = parseEnvFile(path.join(cwd, ".env"));
  /** @param {"dir" | "repo"} flag @param {string} key @param {string} dflt @returns {string} */
  const pick = (flag, key, dflt) => flags[flag] ?? process.env[key] ?? dotenv[key] ?? dflt;

  const dir = path.resolve(cwd, pick("dir", "MAPO_DIR", ".mapo"));
  const configFile = path.join(dir, "config.json");
  /** @type {import("../../types/index.js").Config} */
  const config = fs.existsSync(configFile) ? readJson(configFile) : {};

  const repoRaw = pick("repo", "MAPO_REPO", config.repo ?? cwd);
  // a relative `repo` inside config.json is relative to the data folder
  const repo = path.resolve(flags.repo || process.env.MAPO_REPO || dotenv.MAPO_REPO ? cwd : dir, repoRaw);

  return { cwd, dir, repo, config, featuresDir: path.join(dir, "features") };
}

/**
 * @param {import("../../types/index.js").Env} env
 * @returns {string[]}
 */
export function listFeatures(env) {
  if (!fs.existsSync(env.featuresDir)) return [];
  return fs
    .readdirSync(env.featuresDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(env.featuresDir, d.name, "feature.json")))
    .map((d) => d.name);
}

/**
 * @param {import("../../types/index.js").Env} env
 * @param {string} id
 * @returns {import("../../types/index.js").FeaturePaths}
 */
export function featurePaths(env, id) {
  const dir = path.join(env.featuresDir, id);
  return {
    dir,
    feature: path.join(dir, "feature.json"),
    derived: path.join(dir, "derived.json"),
    threads: path.join(dir, "threads"),
  };
}
