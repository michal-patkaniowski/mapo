// What only the Node side has: the commands, and the ports the services receive (the adapters behind them).
import type { Env, FeaturePaths } from "./data.js";

// ── the commands ─────────────────────────────────────────────────────────────
/** What the command line said: --strict, --dir <path>, ... (parseArgs). */
export interface Flags {
  strict?: boolean; help?: boolean; private?: boolean; "dry-run"?: boolean;
  dir?: string; repo?: string; out?: string;
  [flag: string]: string | boolean | undefined;
}
/** What a command is run with. */
export interface CommandContext { env: Env; ports: Ports; flags: Flags; id?: string }
/** The context of a command that runs once per feature: it always has the id. */
export interface FeatureContext extends CommandContext { id: string }
/** A command; `false` from run means it failed (a perFeature command's failure sets the exit code after all features ran). */
export interface Command {
  perFeature?: boolean;
  run(ctx: CommandContext): boolean | void; // a perFeature command takes a FeatureContext (method syntax: the parameter may be the narrower type)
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
}
export interface Ports {
  git: GitPort;
  fs: FsPort;
  hash(text: string): string;
  env: Env;
  featurePaths(id: string): FeaturePaths;
  log(...parts: unknown[]): void;
}
