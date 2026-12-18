import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { listFeatures } from "../adapters/env.mjs";
import { resolveAuthor } from "../adapters/author.mjs";
import { listen } from "../adapters/server.mjs";
import * as claude from "../adapters/claude.mjs";
import { buildPage, checkFeature, sourceOf } from "../render/pipeline.mjs";
import { createServe, MAX_BODY } from "../services/serve.mjs";
import { openPage } from "../services/open.mjs";

/** What the page may offer for each level, in words the page shows before a run is sent. */
const TOOLS = { answer: ["Read", "Grep", "Glob"], change: ["Read", "Grep", "Glob", "Edit (the map's file only)"] };

/**
 * The reader's own assistant as the rules see it: found at the time of each call (it may be installed while this runs), run with the switches of a level.
 * The command, the agents and the models come from flags, the environment and the reader's own folders, never from config.json.
 * @param {import("../../types/index.js").CommandContext} ctx
 * @param {string} feature
 * @returns {import("../../types/index.js").Assistant}
 */
function assistantFor({ env, flags }, feature) {
  const flag = /** @type {string | undefined} */ (flags.claude);
  const modelFlag = /** @type {string | undefined} */ (flags.model);
  const mapsDir = env.dir;
  /** @param {"answer" | "change"} level */
  const modelOf = (level) => claude.modelFor(level, { flag: modelFlag, dotenv: claude.dotenvOf(env.cwd) });
  /** @param {"answer" | "change"} level */
  const effortOf = (level) => claude.effortFor(level, { dotenv: claude.dotenvOf(env.cwd) });
  return {
    available() {
      try {
        const found = claude.find({ flag });
        return found ? { ok: true, command: found.path } : { ok: false, why: "Ask Claude needs the Claude Code command (claude); none was found on the PATH. Install it, or start mapo serve with --claude <path>, or set MAPO_CLAUDE." };
      } catch (e) { return { ok: false, why: /** @type {Error} */ (e).message }; }
    },
    plan(level) {
      const limits = claude.limitsFor(level, env.config);
      return { model: modelOf(level) ?? null, effort: effortOf(level) ?? null, usd: limits.usd, minutes: limits.minutes, tools: TOOLS[level] };
    },
    start({ level, text, featureFile, model, effort, onText, onStep }) {
      const found = claude.find({ flag });
      if (!found) return { stop() {}, done: Promise.resolve({ ok: false, kind: "start", text: "", error: "no assistant command was found", cost: 0, turns: 0 }) };
      const limits = claude.limitsFor(level, env.config);
      const temp = fs.mkdtempSync(path.join(os.tmpdir(), "mapo-ask-"));
      const agentsFile = claude.writeAgentsFile(claude.loadAgents(), temp);
      // a run is in the code repository, with the maps folder added
      const cwd = env.repo;
      const args = claude.buildArgs({ level, agentsFile, model: model ?? modelOf(level), effort: effort ?? effortOf(level), usd: limits.usd, mapsDir, featureFile: path.resolve(featureFile) });
      const started = claude.run({ command: found.path, args, input: text, cwd, timeoutMs: limits.minutes * 60000, onText, onStep });
      void started.done.finally(() => fs.rmSync(temp, { recursive: true, force: true }));
      return started;
    },
  };
}

/**
 * mapo serve [id] [--port n] [--author name] [--claude path] [--model m] [--no-open]: the page from a process on this machine (127.0.0.1 only, behind a secret
 * in its address), which saves the reader's messages into their own thread file, tells the page when a thread file changes, and runs the reader's own
 * assistant on a thread when the reader clicks Ask Claude.
 * @param {import("../../types/index.js").CommandContext} ctx
 * @returns {Promise<void>}
 */
async function run(ctx) {
  const { env, ports, id, flags } = ctx;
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
  const p = ports.featurePaths(feature);
  // an assistant is told the map's file by its full path: it runs in the code repository, not where mapo was started
  const source = { ...sourceOf(env, feature, p.feature, p.threads), featureFile: path.resolve(p.feature).replace(/\\/g, "/") };
  const assistant = assistantFor(ctx, feature);
  const title = String(JSON.parse(fs.readFileSync(p.feature, "utf8")).title ?? "");
  const api = createServe({ ...ports, log: (...a) => console.log(`  ${new Date().toLocaleTimeString()}  ${a.join(" ")}`) }, { id: feature, author, token, page, assistant, source, title, check: () => { try { return checkFeature(env, feature).errors; } catch (e) { return [/** @type {Error} */ (e).message]; } } });
  page(); // a map that does not build is told now, not at the first request
  const server = await listen(api, { port: wanted, maxBody: MAX_BODY, log: (line) => console.log(`  ${new Date().toLocaleTimeString()}  ${line}`) });
  const address = `http://127.0.0.1:${server.port}/?t=${token}`;
  const found = assistant.available();
  console.log(`mapo serve: ${feature}, as ${author}\n  ${address}\n  Messages you write are saved to your own thread file. This address holds a secret: it works only on this machine, for as long as this runs. Ctrl+C stops it.`);
  console.log(found.ok ? `  Ask Claude: ${found.command}` : `  Ask Claude is off: ${found.why}`);
  if (!flags["no-open"]) {
    const opened = openPage(ports, { file: address, browser: /** @type {string | undefined} */ (flags.browser), onError: (m) => console.error(`  ${m}`) });
    console.log(`  opened with ${opened.via}`);
  }
  await new Promise((resolve) => { process.once("SIGINT", resolve); process.once("SIGTERM", resolve); });
  await server.close();
}

export default { run };
