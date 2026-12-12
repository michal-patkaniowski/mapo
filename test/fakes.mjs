// Stand-ins for the ports a service receives (lib/adapters/ports.mjs), so a service can be tested without git or a disk.
// test/ports.test.mjs checks that a fake has exactly the functions of the real adapter and that the file fake behaves like the real one.
import path from "node:path";
import { GIT_METHODS, FS_METHODS } from "../lib/adapters/ports.mjs";

/**
 * A git that answers only what the test says. answers: { resolveSha: (repo, ref) => "abc..." , remoteUrl: null, ... }
 * (a function is called with the arguments, anything else is returned as it is). Everything else throws, naming the function,
 * so a service that asks for something the test did not expect fails loudly. Every call is kept in `calls`.
 */
export function fakeGit(answers = {}) {
  const calls = [];
  const git = { calls };
  for (const name of GIT_METHODS) {
    git[name] = (...args) => {
      calls.push([name, ...args]);
      if (!(name in answers)) throw new Error(`git.${name} is not faked (called with ${JSON.stringify(args)})`);
      const a = answers[name];
      return typeof a === "function" ? a(...args) : a;
    };
  }
  return git;
}

/** A file system in memory. files: { "/repo/a.txt": "text" }; paths are resolved like the real one, so "a/../b" is "b". */
export function fakeFs(files = {}) {
  const key = (p) => path.resolve(p);
  const data = new Map(Object.entries(files).map(([p, t]) => [key(p), String(t)]));
  const dirs = new Set();
  const addDirs = (p) => { for (let d = path.dirname(key(p)); !dirs.has(d); d = path.dirname(d)) { dirs.add(d); if (path.dirname(d) === d) break; } };
  for (const p of data.keys()) addDirs(p);
  const missing = (p) => Object.assign(new Error(`ENOENT: no such file or directory, open '${p}'`), { code: "ENOENT" });
  const fs = {
    files: data,
    exists: (p) => data.has(key(p)) || dirs.has(key(p)),
    readText: (p) => { if (!data.has(key(p))) throw missing(p); return data.get(key(p)); },
    writeText: (p, text) => { data.set(key(p), String(text)); addDirs(p); },
    mkdirp: (p) => { dirs.add(key(p)); addDirs(p); },
    realPath: (p) => { if (!fs.exists(p)) throw missing(p); return key(p); },
    readJson: (p) => {
      try { return JSON.parse(fs.readText(p)); } catch (e) { throw new Error(`Cannot read JSON ${p}: ${e.message}`); }
    },
    writeJson: (p, value) => fs.writeText(p, JSON.stringify(value, null, 2) + "\n"),
  };
  return fs;
}

/** The whole ports object, with the log collected in `logs`. */
export function fakePorts({ git = {}, files = {}, env = {}, hash } = {}) {
  const logs = [];
  const fs = fakeFs(files);
  const e = { cwd: "/", dir: "/.mapo", repo: "/", config: {}, featuresDir: "/.mapo/features", ...env };
  for (const n of FS_METHODS) if (typeof fs[n] !== "function") throw new Error(`fakeFs lacks ${n}`);
  return { git: fakeGit(git), fs, hash: hash ?? ((t) => `h${String(t).length}`), env: e, featurePaths: (id) => ({ dir: `${e.featuresDir}/${id}`, feature: `${e.featuresDir}/${id}/feature.json`, derived: `${e.featuresDir}/${id}/derived.json` }), log: (...a) => logs.push(a.join(" ")), logs };
}
