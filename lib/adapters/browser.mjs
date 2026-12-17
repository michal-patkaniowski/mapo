// Finds a browser on the machine and runs it headless: what `mapo image` uses to make the picture of a map with the page's own code.
// A browser is never a dependency of Mapo; whichever Chrome, Edge or Chromium is installed is used, and the choice is printed.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

/** Names a person may give instead of a path (`MAPO_BROWSER=edge`), and the programs they stand for. */
const NAMES = {
  chrome: ["google-chrome", "google-chrome-stable", "chrome"],
  chromium: ["chromium", "chromium-browser"],
  edge: ["microsoft-edge", "microsoft-edge-stable", "msedge"],
};
/** The file names (lower case, without .exe) of each of them where a browser is installed in a folder of its own, as on Windows and macOS. */
const FILES = { chrome: ["chrome", "google chrome"], chromium: ["chromium"], edge: ["msedge", "microsoft edge"] };

/**
 * Where Chrome, Edge and Chromium usually are, in the order they are tried.
 * @param {string} platform  process.platform
 * @param {Record<string, string | undefined>} env
 * @returns {string[]}
 */
export function candidates(platform, env) {
  if (platform === "win32") {
    const bases = [env.PROGRAMFILES, env["PROGRAMFILES(X86)"], env.LOCALAPPDATA].filter((b) => !!b);
    return bases.flatMap((b) => ["Google/Chrome/Application/chrome.exe", "Microsoft/Edge/Application/msedge.exe", "Chromium/Application/chrome.exe"].map((x) => path.win32.join(/** @type {string} */ (b), x)));
  }
  if (platform === "darwin") {
    return ["Google Chrome.app/Contents/MacOS/Google Chrome", "Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "Chromium.app/Contents/MacOS/Chromium"].map((x) => `/Applications/${x}`);
  }
  return [...NAMES.chrome, ...NAMES.chromium, ...NAMES.edge].map((n) => `/usr/bin/${n}`).concat(["/snap/bin/chromium", "/opt/google/chrome/chrome"]);
}

/**
 * A program name looked up on the PATH.
 * @param {string} name
 * @param {{ env: Record<string, string | undefined>, platform: string, exists: (p: string) => boolean }} where
 * @returns {string | null}
 */
function onPath(name, { env, platform, exists }) {
  const win = platform === "win32";
  const dirs = String(env.PATH ?? env.Path ?? "").split(win ? ";" : ":").filter(Boolean);
  const exts = win ? ["", ".exe"] : [""];
  for (const d of dirs) for (const e of exts) { const p = (win ? path.win32 : path.posix).join(d, name + e); if (exists(p)) return p; }
  return null;
}

/**
 * Which browser to use: what the person said (`--browser`, then MAPO_BROWSER, then `browser` in config.json) or else the first usual one found.
 * What the person said is never replaced by another: a path that is not there is an error.
 * @param {{ flag?: string, config?: string, platform?: string, env?: Record<string, string | undefined>, exists?: (p: string) => boolean }} [options]
 * @returns {{ path: string, source: string } | null}  null when nothing was said and nothing usual is installed
 */
export function find({ flag, config, platform = process.platform, env = process.env, exists = fs.existsSync } = {}) {
  const where = { env, platform, exists };
  /** @type {[string, string | undefined][]} */
  const said = [["--browser", flag], ["MAPO_BROWSER", env.MAPO_BROWSER], ["browser in config.json", config]];
  for (const [source, value] of said) {
    if (!value) continue;
    const kind = /** @type {keyof typeof NAMES | undefined} */ (Object.keys(NAMES).find((k) => k === value.toLowerCase() || NAMES[/** @type {keyof typeof NAMES} */ (k)].includes(value.toLowerCase())));
    if (kind) {
      const base = (/** @type {string} */ c) => path.basename(c).toLowerCase().replace(/\.exe$/, "");
      const hit = NAMES[kind].map((n) => onPath(n, where)).find(Boolean) || candidates(platform, env).find((c) => exists(c) && FILES[kind].includes(base(c)));
      if (hit) return { path: hit, source };
      throw new Error(`${source} says "${value}", but no such browser was found`);
    }
    if (exists(value)) return { path: value, source };
    const named = onPath(value, where);
    if (named) return { path: named, source };
    throw new Error(`${source} says "${value}", which is not a file or a program on the PATH`);
  }
  const usual = candidates(platform, env).find(exists) ?? [...NAMES.chrome, ...NAMES.chromium, ...NAMES.edge].map((n) => onPath(n, where)).find(Boolean);
  return usual ? { path: usual, source: "found on this machine" } : null;
}

/**
 * Runs the browser with these arguments and a profile of its own, made new for the run and removed after it (with the reader's profile, a Chrome that is
 * already open takes the request over and the headless one exits with nothing). Returns what it printed.
 * @param {string} browser
 * @param {string[]} args
 * @param {{ timeoutMs?: number }} [options]
 * @returns {{ status: number | null, stdout: string, stderr: string, timedOut: boolean, error: string | null }}
 */
export function run(browser, args, { timeoutMs = 120000 } = {}) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "mapo-browser-"));
  const extra = String(process.env.MAPO_BROWSER_ARGS ?? "").split(/\s+/).filter(Boolean);
  const root = typeof process.getuid === "function" && process.getuid() === 0;      // as in some CI containers, where the sandbox cannot start
  try {
    const r = spawnSync(browser, [...args, `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", ...(root ? ["--no-sandbox"] : []), ...extra], {
      encoding: "utf8", maxBuffer: 512 * 1024 * 1024, timeout: timeoutMs, windowsHide: true,
    });
    const timedOut = /** @type {NodeJS.ErrnoException | undefined} */ (r.error)?.code === "ETIMEDOUT";
    return { status: r.status, stdout: r.stdout || "", stderr: r.stderr || "", timedOut, error: r.error && !timedOut ? r.error.message : null };
  } finally {
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }); } catch (_) { /* the browser still holds a file: the system's temp folder clears it */ }
  }
}

/**
 * The program and arguments that open a file (or an http address) for the reader to look at: the browser they named with the file's address, else the system's own way
 * (rundll32 on Windows, which takes the path as it is; open on macOS; xdg-open elsewhere).
 * @param {string} platform  process.platform
 * @param {string} file
 * @param {string} [browser]  a path to a browser
 * @returns {{ command: string, args: string[] }}
 */
export function openCommand(platform, file, browser) {
  const address = /^https?:\/\//.test(file) ? file : null; // a page served on this machine (mapo serve) is opened at its address
  if (browser) return { command: browser, args: [address ?? pathToFileURL(file).href] };
  if (platform === "win32") return { command: "rundll32", args: ["url.dll,FileProtocolHandler", file] };
  return { command: platform === "darwin" ? "open" : "xdg-open", args: [file] };
}

/**
 * Opens a file in the reader's browser and lets go of it: the browser outlives this run. A program that cannot be started is reported to `onError`.
 * @param {string} file
 * @param {{ browser?: string, onError?: (message: string) => void }} [options]
 * @returns {{ command: string }}
 */
export function open(file, { browser, onError } = {}) {
  const { command, args } = openCommand(process.platform, file, browser);
  const child = spawn(command, args, { detached: true, stdio: "ignore", windowsHide: true });
  child.once("error", (e) => onError?.(`could not start ${command}: ${e.message}`));
  child.unref();
  return { command };
}
