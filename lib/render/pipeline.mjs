// The two use cases of the build side: check a feature (its structure and its theme), and write its page. They return what happened;
// the commands print it.
import fs from "node:fs";
import path from "node:path";
import { readJson } from "../adapters/fs.mjs";
import { featurePaths } from "../adapters/env.mjs";
import { validateFeature } from "../../core/validate.cjs";
import { loadVocabulary, renderHtml, buildModel } from "./build.mjs";
import { resolveTheme } from "./theme/index.mjs";
import { resolveLayout } from "../../core/lane-order.cjs";
import { toPosix } from "../../core/text.cjs";
import { resolveAuthor } from "../adapters/author.mjs";
import { checkFile, parseFile, combine, orphans, slug } from "../../core/annotations.cjs";
import { ticketAddresses } from "../../core/tickets.cjs";

/**
 * The layout of one map (config.json's `layout`, then the map's own), and what is wrong with it, as lines for the user.
 * @param {import("../../types/index.js").Env} env
 * @param {import("../../types/index.js").Feature} feature
 * @returns {{ layout: import("../../types/index.js").Layout, warnings: string[] }}
 */
function layoutOf(env, feature) {
  /** @type {string[]} */
  const warnings = [];
  const layout = resolveLayout(env.config.layout, feature.layout, (_level, p, message) => void warnings.push(`${p}: ${message}`));
  return { layout, warnings };
}

/**
 * Where the map's data is, as the page's notes tell an assistant: the feature file from where mapo ran, and the flag that finds the data folder.
 * @param {import("../../types/index.js").Env} env
 * @param {string} id
 * @param {string} featureFile
 * @param {string} threadsDir
 * @returns {{ id: string, featureFile: string, dirFlag: string, threadsDir: string }}
 */
export function sourceOf(env, id, featureFile, threadsDir) {
  const rel = (/** @type {string} */ p) => toPosix(path.relative(env.cwd, p));
  const dir = rel(env.dir);
  return { id, featureFile: rel(featureFile), dirFlag: dir === ".mapo" ? "" : `--dir ${dir || "."}`, threadsDir: rel(threadsDir) };
}

/**
 * The thread files of a feature (`threads/*.json`, one for each author), read: what is in each, and what the files say that is wrong. A file
 * that is not JSON is an error that stops the build (as a feature.json that is not); a wrong shape is told by `mapo validate` and the
 * messages that have the shape of one are used.
 * @param {string} dir the feature's threads folder
 * @returns {{ name: string, private: boolean, author: string, messages: import("../../core/annotations.cjs").Message[], errors: string[], warnings: string[] }[]}
 */
function readThreadFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort().map((name) => {
    const data = readJson(path.join(dir, name)); // not JSON: stops here, naming the file
    const shown = `threads/${name}`;
    const { errors, warnings } = checkFile(data, shown);
    const { author, messages } = parseFile(data);
    const isPrivate = name.endsWith(".private.json");   // the reader's own: git ignores it, sync never commits it, and a page never embeds it
    if (author && slug(author) !== name.replace(/(\.private)?\.json$/, "")) warnings.push(`${shown}: the author "${author}" would be written to ${slug(author)}${isPrivate ? ".private" : ""}.json; the page and the assistant look for that name`);
    return { name, private: isPrivate, author, messages, errors, warnings };
  });
}

/**
 * What config.json must not say: the assistant's command, its agent definitions and its models are the reader's own (a flag, the environment, their own
 * folder), never a committed file, because a colleague's commit would act on the next pull. `mapo serve` ignores them; this says so.
 * @param {import("../../types/index.js").Config} config
 * @returns {string[]}
 */
export function forbiddenInConfig(config) {
  /** @type {Record<string, unknown>} */
  const c = /** @type {any} */ (config) ?? {};
  const t = /** @type {Record<string, unknown>} */ (c.threads && typeof c.threads === "object" ? c.threads : {});
  /** @type {string[]} */
  const found = [];
  for (const k of ["claude", "agents", "model", "models", "tools", "permissions"]) if (k in c) found.push(k);
  for (const k of ["claude", "command", "agents", "model", "models", "tools", "permissions", "addDirs"]) if (k in t) found.push(`threads.${k}`);
  return found.map((k) => `config.json: "${k}" is ignored: the assistant's command, agents, models and tools are never read from a committed file (use --claude, MAPO_CLAUDE, MAPO_CLAUDE_MODEL, or your own ~/.mapo/agents); only threads.limits can lower the limits`);
}

/**
 * `origin` as the last refresh saw it (the page's links to tickets and pull requests are made from it), or null before one.
 * @param {string} derivedFile
 * @returns {string | null}
 */
function remoteOf(derivedFile) {
  try { return readJson(derivedFile).repo?.remote ?? null; } catch (_) { return null; }
}

/**
 * Structure, ids, edge ends, vocabulary and the theme. Returns { errors, warnings, notes, presets }.
 * @param {import("../../types/index.js").Env} env
 * @param {string} id
 * @param {{ strict?: boolean }} [options]
 * @returns {{ errors: string[], warnings: string[], notes: string[], presets: string[] }}
 */
export function checkFeature(env, id, { strict = false } = {}) {
  const p = featurePaths(env, id);
  const feature = readJson(p.feature);
  const vocabulary = loadVocabulary(env);
  const { errors, warnings } = validateFeature(feature, vocabulary, { strict });
  for (const w of forbiddenInConfig(env.config)) (strict ? errors : warnings).push(w);
  for (const w of ticketAddresses(remoteOf(p.derived), env.config.links).problems) (strict ? errors : warnings).push(w);
  /** @type {ReturnType<typeof readThreadFiles>} */
  let files = [];
  try { files = readThreadFiles(p.threads); } catch (e) { errors.push(/** @type {Error} */ (e).message); }
  for (const f of files) { errors.push(...f.errors); for (const w of f.warnings) (strict ? errors : warnings).push(w); }
  for (const t of orphans(combine(files))) (strict ? errors : warnings).push(`threads: the conversation ${t} has no first message in any file`);
  /** @type {string[]} */
  const notes = [];
  const theme = resolveTheme({ env, feature, featureDir: p.dir, vocabulary });
  for (const w of layoutOf(env, feature).warnings) (strict ? errors : warnings).push(w);
  for (const i of theme.issues) {
    const text = `theme: ${i.path ? `${i.path}: ` : ""}${i.message}`;
    if (i.level === "error") errors.push(text); else if (i.level === "warn") (strict ? errors : warnings).push(text); else notes.push(text);
  }
  return { errors, warnings, notes, presets: theme.presets };
}

/**
 * Writes the page. Returns { file, bytes, noDerived, themeWarnings }.
 * @param {import("../../types/index.js").Env} env
 * @param {string} id
 * @param {{ out?: string }} [options]
 * @returns {{ file: string, bytes: number, noDerived: boolean, themeWarnings: string[] }}
 */
export function buildPage(env, id, { out } = {}) {
  const p = featurePaths(env, id);
  const feature = readJson(p.feature);
  const derived = fs.existsSync(p.derived) ? readJson(p.derived) : null;
  const vocabulary = loadVocabulary(env);
  const { layout, warnings: layoutWarnings } = layoutOf(env, feature);
  const model = buildModel({ feature, vocabulary, derived, layout });
  model.source = sourceOf(env, id, p.feature, p.threads);
  model.threads = env.config.threads?.embed === false ? [] : combine(readThreadFiles(p.threads).filter((f) => !f.private));
  model.author = resolveAuthor(env);
  const tickets = ticketAddresses(derived?.repo?.remote, env.config.links);
  if (tickets.addresses) model.tickets = tickets.addresses;
  const theme = resolveTheme({ env, feature, featureDir: p.dir, vocabulary });
  const themeWarnings = [...layoutWarnings, ...tickets.problems, ...theme.issues.filter((i) => i.level !== "info").map((i) => `theme: ${i.path ? `${i.path}: ` : ""}${i.message}`)];
  const file = out ? path.resolve(out) : path.join(env.dir, "dist", `${id}.html`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, renderHtml(model, { theme }), "utf8");
  return { file, bytes: fs.statSync(file).size, noDerived: !derived, themeWarnings };
}
