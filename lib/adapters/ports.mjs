// The one object a service receives instead of importing git and the file system: service(ports, input).
//   ports.git   the git functions (each takes the repository first)
//   ports.fs    exists, readText, writeText (makes the folders above), mkdirp, realPath, readJson, writeJson
//   ports.browser  find a Chrome, Edge or Chromium and run it headless (find, run); open a file for the reader (open)
//   ports.hash  a short content hash of a text
//   ports.env   where the data folder and the repository are, and the config (see resolveEnv)
//   ports.featurePaths(id)  { dir, feature, derived, threads }: where a feature's files are in the data folder
//   ports.log   where progress goes (console.log, or a collector in a test)
// The lists below are what the real adapters and the fakes in test/fakes.mjs must both have; test/ports.test.mjs checks it.
import * as git from "./git.mjs";
import * as files from "./fs.mjs";
import * as browser from "./browser.mjs";
import { featurePaths } from "./env.mjs";

export const GIT_METHODS = ["git", "resolveSha", "commitInfo", "fileHistory", "regionHistory", "showFile", "remoteUrl", "commitBody", "commitPatch", "historyWithDiff", "blameLines", "commitHeader", "remoteShas", "commitLog"];
export const FS_METHODS = ["exists", "readText", "writeText", "mkdirp", "realPath", "readJson", "writeJson", "writeBytes", "mtimeMs", "list"];
export const BROWSER_METHODS = ["find", "run", "open"];

/**
 * A frozen subset of a module's functions, typed as the whole module: the lists above are the interface, and test/ports.test.mjs checks
 * that they name exactly what the real adapters and the fakes have.
 * @template T
 * @param {T} from
 * @param {string[]} names
 * @returns {T}
 */
const pick = (from, names) => /** @type {T} */ (Object.fromEntries(names.map((n) => [n, /** @type {Record<string, unknown>} */ (from)[n]])));

/**
 * @param {{ env?: import("../../types/index.js").Env | Partial<import("../../types/index.js").Env>, log?: (...parts: unknown[]) => void }} [options]
 * @returns {import("../../types/index.js").Ports}
 */
export function createPorts({ env, log = console.log } = {}) {
  const full = /** @type {import("../../types/index.js").Env} */ (env); // a test may pass a partial env; the services use what they need
  return Object.freeze({ git: Object.freeze(pick(git, GIT_METHODS)), fs: Object.freeze(pick(files, FS_METHODS)), browser: Object.freeze(pick(browser, BROWSER_METHODS)), hash: files.sha1, env: full, featurePaths: (/** @type {string} */ id) => featurePaths(full, id), log });
}
