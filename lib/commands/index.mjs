import { resolveEnv, listFeatures } from "../adapters/env.mjs";
import { createPorts } from "../adapters/ports.mjs";
import { HELP, parseArgs } from "./args.mjs";
import init from "./init.mjs";
import list from "./list.mjs";
import validate from "./validate.mjs";
import refresh from "./refresh.mjs";
import pin from "./pin.mjs";
import build from "./build.mjs";
import image from "./image.mjs";
import all from "./all.mjs";
import open from "./open.mjs";
import sync from "./sync.mjs";
import serve from "./serve.mjs";
import agents from "./agents.mjs";

/** Each command is { run(ctx), perFeature? }; a perFeature command runs once for the feature named, or for every feature. */
/** @type {Record<string, import("../../types/index.js").Command>} */
export const COMMANDS = { init, list, validate, refresh, pin, build, image, all, open, sync, serve, agents };

/**
 * @param {import("../../types/index.js").Env} env
 * @param {string | undefined} id
 * @returns {string[]}
 */
function pickFeatures(env, id) {
  const all = listFeatures(env);
  if (id) {
    if (!all.includes(id)) throw new Error(`No feature "${id}" in ${env.featuresDir} (found: ${all.join(", ") || "none"})`);
    return [id];
  }
  if (!all.length) throw new Error(`No features in ${env.featuresDir}`);
  return all;
}

/**
 * Reads the arguments, finds the data folder and the repository, runs the command. Sets process.exitCode when a command says it failed.
 * @param {string[]} argv
 * @returns {void}
 */
export function main(argv) {
  const { flags, pos } = parseArgs(argv);
  const [cmd, id] = pos;
  if (!cmd || flags.help || cmd === "help") return void console.log(HELP);
  const command = Object.hasOwn(COMMANDS, cmd) ? COMMANDS[cmd] : null;
  if (!command) throw new Error(`Unknown command "${cmd}"\n\n${HELP}`);
  if (flags.trace) process.env.MAPO_TRACE = "1"; // the git adapter reads it at each call
  const env = resolveEnv(flags);
  const ports = createPorts({ env });
  if (!command.perFeature) {
    const done = command.run({ env, ports, flags, id });
    // a command that waits (serve) answers with a promise: what it throws is told the way a thrown error is
    if (done instanceof Promise) done.catch((e) => { console.error(/** @type {Error} */ (e).message); process.exitCode = 1; });
    return;
  }
  let ok = true;
  for (const fid of pickFeatures(env, id)) if (command.run({ env, ports, flags, id: fid }) === false) ok = false;
  if (!ok) process.exitCode = 1;
}
