// Stand-ins for the ports a service receives (lib/adapters/ports.mjs), so a service can be tested without git or a disk.
// test/ports.test.mjs checks that a fake has exactly the functions of the real adapter and that the file fake behaves like the real one.
import assert from "node:assert/strict";
import path from "node:path";
import { GIT_METHODS, FS_METHODS } from "../lib/adapters/ports.mjs";

/**
 * A git that answers only what the test says. answers: { resolveSha: (repo, ref) => "abc..." , remoteUrl: null, ... }
 * (a function is called with the arguments, anything else is returned as it is). Everything else throws, naming the function,
 * so a service that asks for something the test did not expect fails loudly. Every call is kept in `calls`.
 * @param {Record<string, unknown>} [answers]
 * @returns {import("../types/index.js").GitPort & { calls: unknown[][] }}
 */
export function fakeGit(answers = {}) {
  /** @type {unknown[][]} */
  const calls = [];
  /** @type {Record<string, unknown>} */
  const git = { calls };
  for (const name of GIT_METHODS) {
    git[name] = (/** @type {unknown[]} */ ...args) => {
      calls.push([name, ...args]);
      if (!(name in answers)) throw new Error(`git.${name} is not faked (called with ${JSON.stringify(args)})`);
      const a = answers[name];
      return typeof a === "function" ? a(...args) : a;
    };
  }
  return /** @type {any} */ (git); // it has every function of the real adapter, by name (test/ports.test.mjs checks that)
}

/**
 * A file system in memory. files: { "/repo/a.txt": "text" }; paths are resolved like the real one, so "a/../b" is "b".
 * @param {Record<string, string>} [files]
 * @returns {import("../types/index.js").FsPort & { files: Map<string, string> }}
 */
export function fakeFs(files = {}) {
  /** @param {string} p */
  const key = (p) => path.resolve(p);
  const data = new Map(Object.entries(files).map(([p, t]) => [key(p), String(t)]));
  const dirs = new Set();
  /** @param {string} p */
  const addDirs = (p) => { for (let d = path.dirname(key(p)); !dirs.has(d); d = path.dirname(d)) { dirs.add(d); if (path.dirname(d) === d) break; } };
  for (const p of data.keys()) addDirs(p);
  /** @param {string} p */
  const missing = (p) => Object.assign(new Error(`ENOENT: no such file or directory, open '${p}'`), { code: "ENOENT" });
  /** @type {import("../types/index.js").FsPort & { files: Map<string, string> }} */
  const fs = {
    files: data,
    exists: (p) => data.has(key(p)) || dirs.has(key(p)),
    readText: (p) => { if (!data.has(key(p))) throw missing(p); return /** @type {string} */ (data.get(key(p))); },
    writeText: (p, text) => { data.set(key(p), String(text)); addDirs(p); },
    mkdirp: (p) => { dirs.add(key(p)); addDirs(p); },
    realPath: (p) => { if (!fs.exists(p)) throw missing(p); return key(p); },
    readJson: (p) => {
      try { return JSON.parse(fs.readText(p)); } catch (e) { throw new Error(`Cannot read JSON ${p}: ${/** @type {Error} */ (e).message}`); }
    },
    writeJson: (p, value) => fs.writeText(p, JSON.stringify(value, null, 2) + "\n"),
  };
  return fs;
}

/**
 * The whole ports object, with the log collected in `logs` and the files in `fs.files`.
 * @param {{ git?: Record<string, unknown>, files?: Record<string, string>, env?: Partial<import("../types/index.js").Env>, hash?: (text: string) => string }} [options]
 * @returns {import("../types/index.js").Ports & { fs: { files: Map<string, string> }, logs: string[] }}
 */
export function fakePorts({ git = {}, files = {}, env = {}, hash } = {}) {
  /** @type {string[]} */
  const logs = [];
  const fs = fakeFs(files);
  const e = { cwd: "/", dir: "/.mapo", repo: "/", config: {}, featuresDir: "/.mapo/features", ...env };
  for (const n of FS_METHODS) if (typeof fs[/** @type {keyof typeof fs} */ (n)] !== "function") throw new Error(`fakeFs lacks ${n}`);
  return { git: fakeGit(git), fs, hash: hash ?? ((/** @type {string} */ t) => `h${String(t).length}`), env: e, featurePaths: (/** @type {string} */ id) => ({ dir: `${e.featuresDir}/${id}`, feature: `${e.featuresDir}/${id}/feature.json`, derived: `${e.featuresDir}/${id}/derived.json` }), log: (/** @type {unknown[]} */ ...a) => void logs.push(a.join(" ")), logs };
}

/**
 * A test gives the code under test only what it reads. This says so: the value is taken as the type it is given to, whatever else it lacks.
 * @template T
 * @param {unknown} value
 * @returns {T}
 */
export function partial(value) {
  return /** @type {any} */ (value); // the one place a test says "this is enough of a T"
}

/**
 * A value a test expects to find: it fails the test, naming what was missing, when there is none.
 * @template T
 * @param {T | null | undefined} value
 * @param {string} [what]
 * @returns {T}
 */
export function defined(value, what = "a value") {
  if (value === undefined || value === null) throw new assert.AssertionError({ message: `expected ${what} to exist` });
  return value;
}
