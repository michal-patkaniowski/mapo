import crypto from "node:crypto";
import fs from "node:fs";
import { listFeatures } from "../adapters/env.mjs";
import { resolveAuthor } from "../adapters/author.mjs";
import { listen } from "../adapters/server.mjs";
import { buildPage } from "../render/pipeline.mjs";
import { createServe, MAX_BODY } from "../services/serve.mjs";
import { openPage } from "../services/open.mjs";

/**
 * mapo serve [id] [--port n] [--author name] [--no-open]: the page from a process on this machine (127.0.0.1 only), which saves the reader's
 * messages into their own thread file and tells the page when a thread file changes. The address carries a secret token; open the page at it.
 * @param {import("../../types/index.js").CommandContext} ctx
 * @returns {Promise<void>}
 */
async function run({ env, ports, id, flags }) {
  const all = listFeatures(env);
  if (!id && all.length > 1) throw new Error(`There is more than one feature (${all.join(", ")}): mapo serve <id>`);
  const feature = id ?? all[0];
  if (!feature) throw new Error(`No features in ${env.featuresDir}`);
  if (!all.includes(feature)) throw new Error(`No feature "${feature}" in ${env.featuresDir} (found: ${all.join(", ") || "none"})`);
  const author = typeof flags.author === "string" && flags.author.trim() ? flags.author.trim() : resolveAuthor(env);
  const wanted = flags.port === undefined ? 0 : Number(flags.port);
  if (!Number.isInteger(wanted) || wanted < 0 || wanted > 65535) throw new Error(`--port needs a number from 0 to 65535, not "${flags.port}"`);
  const token = crypto.randomBytes(24).toString("base64url");
  const page = () => fs.readFileSync(buildPage(env, feature).file, "utf8");
  const api = createServe(ports, { id: feature, author, token, page });
  page(); // a map that does not build is told now, not at the first request
  const server = await listen(api, { port: wanted, maxBody: MAX_BODY, log: (line) => console.log(`  ${new Date().toLocaleTimeString()}  ${line}`) });
  const address = `http://127.0.0.1:${server.port}/?t=${token}`;
  console.log(`mapo serve: ${feature}, as ${author}\n  ${address}\n  Messages you write are saved to your own thread file. This address holds a secret: it works only on this machine, for as long as this runs. Ctrl+C stops it.`);
  if (!flags["no-open"]) {
    const opened = openPage(ports, { file: address, browser: /** @type {string | undefined} */ (flags.browser), onError: (m) => console.error(`  ${m}`) });
    console.log(`  opened with ${opened.via}`);
  }
  await new Promise((resolve) => { process.once("SIGINT", resolve); process.once("SIGTERM", resolve); });
  await server.close();
}

export default { run };
