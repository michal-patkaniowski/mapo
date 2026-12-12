// The one object a service receives instead of importing git and the file system: service(ports, input).
//   ports.git   the git functions (each takes the repository first)
//   ports.fs    exists, readText, writeText (makes the folders above), mkdirp, realPath, readJson, writeJson
//   ports.hash  a short content hash of a text
//   ports.env   where the data folder and the repository are, and the config (see resolveEnv)
//   ports.featurePaths(id)  { dir, feature, derived }: where a feature's files are in the data folder
//   ports.log   where progress goes (console.log, or a collector in a test)
// The lists below are what the real adapters and the fakes in test/fakes.mjs must both have; test/ports.test.mjs checks it.
import * as git from "./git.mjs";
import * as files from "./fs.mjs";
import { featurePaths } from "./env.mjs";

export const GIT_METHODS = ["git", "resolveSha", "commitInfo", "fileHistory", "regionHistory", "showFile", "remoteUrl", "commitBody", "commitPatch", "historyWithDiff", "blameLines", "commitHeader", "remoteShas", "commitLog"];
export const FS_METHODS = ["exists", "readText", "writeText", "mkdirp", "realPath", "readJson", "writeJson"];

const pick = (from, names) => Object.fromEntries(names.map((n) => [n, from[n]]));

export function createPorts({ env, log = console.log } = {}) {
  return Object.freeze({ git: Object.freeze(pick(git, GIT_METHODS)), fs: Object.freeze(pick(files, FS_METHODS)), hash: files.sha1, env, featurePaths: (id) => featurePaths(env, id), log });
}
