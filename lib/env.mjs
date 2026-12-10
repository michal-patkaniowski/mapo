import fs from "node:fs";
import path from "node:path";
import { parseEnvFile, readJson } from "./util.mjs";

/**
 * Resolve where codematrix keeps its data, from (in priority order):
 *   CLI flags > process env > .env in cwd > defaults.
 *
 *   CODEMATRIX_DIR   folder (relative to cwd unless absolute) holding config.json, vocabulary.json, features/
 *   CODEMATRIX_REPO  git repository the features describe (default: parent of the data folder... i.e. cwd)
 */
export function resolveEnv(flags = {}, cwd = process.cwd()) {
  const dotenv = parseEnvFile(path.join(cwd, ".env"));
  const pick = (flag, key, dflt) => flags[flag] ?? process.env[key] ?? dotenv[key] ?? dflt;

  const dir = path.resolve(cwd, pick("dir", "CODEMATRIX_DIR", ".codematrix"));
  const configFile = path.join(dir, "config.json");
  const config = fs.existsSync(configFile) ? readJson(configFile) : {};

  const repoRaw = pick("repo", "CODEMATRIX_REPO", config.repo ?? cwd);
  // a relative `repo` inside config.json is relative to the data folder
  const repo = path.resolve(flags.repo || process.env.CODEMATRIX_REPO || dotenv.CODEMATRIX_REPO ? cwd : dir, repoRaw);

  return { cwd, dir, repo, config, featuresDir: path.join(dir, "features") };
}

export function listFeatures(env) {
  if (!fs.existsSync(env.featuresDir)) return [];
  return fs
    .readdirSync(env.featuresDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(env.featuresDir, d.name, "feature.json")))
    .map((d) => d.name);
}

export function featurePaths(env, id) {
  const dir = path.join(env.featuresDir, id);
  return {
    dir,
    feature: path.join(dir, "feature.json"),
    derived: path.join(dir, "derived.json"),
  };
}
