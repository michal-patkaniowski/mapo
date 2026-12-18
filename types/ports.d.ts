// What only the Node side has: the commands, and the ports the services receive (the adapters behind them).
import type { Env, FeaturePaths } from "./data.js";

// ── the commands ─────────────────────────────────────────────────────────────
/** What the command line said: --strict, --dir <path>, ... (parseArgs). */
export interface Flags {
  strict?: boolean; help?: boolean; private?: boolean; "dry-run"?: boolean;
  dir?: string; repo?: string; out?: string;
  transparent?: boolean; check?: boolean; "no-footer"?: boolean; "no-legend"?: boolean; "no-open"?: boolean;
  [flag: string]: string | boolean | undefined;
}
/** What a command is run with. */
export interface CommandContext { env: Env; ports: Ports; flags: Flags; id?: string }
/** The context of a command that runs once per feature: it always has the id. */
export interface FeatureContext extends CommandContext { id: string }
/** A command; `false` from run means it failed (a perFeature command's failure sets the exit code after all features ran). */
export interface Command {
  perFeature?: boolean;
  run(ctx: CommandContext): boolean | void | Promise<void>; // a perFeature command takes a FeatureContext (method syntax: the parameter may be the narrower type)
}

// ── the ports a service receives ─────────────────────────────────────────────
export type GitPort = typeof import("../lib/adapters/git.mjs");
export interface FsPort {
  exists(p: string): boolean;
  readText(p: string): string;
  writeText(p: string, text: string): void;
  mkdirp(p: string): void;
  realPath(p: string): string;
  readJson(p: string): any; // the content of a file somebody wrote: what is in it is checked where it is used
  writeJson(p: string, value: unknown): void;
  /** Written whole or not at all (to a neighbour, then renamed), the folders above made. */
  writeBytes(p: string, bytes: Uint8Array): void;
  /** The names in a folder, sorted; none when there is no such folder. */
  list(dir: string): string[];
  /** When the file was last written, in milliseconds; null when there is none. */
  mtimeMs(p: string): number | null;
}
/** A browser found on the machine, and what running it printed. */
export interface BrowserPort {
  find(options?: { flag?: string; config?: string }): { path: string; source: string } | null;
  run(browser: string, args: string[], options?: { timeoutMs?: number }): { status: number | null; stdout: string; stderr: string; timedOut: boolean; error: string | null };
  /** Opens a file for the reader in the browser they named, else the system's own, and lets go of it. */
  open(file: string, options?: { browser?: string; onError?: (message: string) => void }): { command: string };
}
export interface Ports {
  git: GitPort;
  fs: FsPort;
  browser: BrowserPort;
  hash(text: string): string;
  env: Env;
  featurePaths(id: string): FeaturePaths;
  log(...parts: unknown[]): void;
}

// ── mapo serve: what the rules (lib/services/serve.mjs) and the sockets (lib/adapters/server.mjs) pass each other ──
/** A request as plain data: header names are lower case. */
export interface ServeRequest { method: string; url: string; headers: Record<string, string | undefined>; body: string }
/** A response as plain data; `events` asks the sockets to keep the connection for server-sent events; `note` is a line for the terminal. */
export interface ServeResponse { status: number; type?: string; body?: string; headers?: Record<string, string>; events?: true; note?: string }
/** The rules of the process: what to answer a request, and a text that changes when a thread file does. */
export interface ServeApi { handle(req: ServeRequest, port: number): ServeResponse; snapshot(): string; subscribe(listener: (name: string, data: unknown) => void): () => void }

// ── mapo serve, Ask Claude: the reader's own assistant, as the rules in lib/services/ask.mjs see it ──
export interface AssistantPlan { model: string | null; effort: string | null; usd: number; minutes: number; tools: string[] }
export interface AssistantResult { ok: boolean; kind: "done" | "stopped" | "time" | "budget" | "failed" | "start"; text: string; error: string; cost: number; turns: number }
/** What a run is given by the rules, and what the command that starts the real assistant answers. */
export interface Assistant {
  available(): { ok: true; command: string } | { ok: false; why: string };
  plan(level: "answer" | "change"): AssistantPlan;
  start(run: { level: "answer" | "change"; text: string; featureFile: string; model?: string; effort?: string; onText: (delta: string) => void; onStep: (step: string) => void }): { stop(): void; done: Promise<AssistantResult> };
}
