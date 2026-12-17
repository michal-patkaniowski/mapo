import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PACKAGE_AGENTS = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "agents");

/**
 * mapo agents install [--to folder]: copies the three agent definitions Mapo ships (mapo-quick, mapo-answer, mapo-change) to your own Claude Code agent folder
 * (default ~/.claude/agents), so the same personas work by hand: `claude --agent mapo-answer`, with the text the page copies pasted in. Never over a file that is
 * there. `mapo serve` does not need this: it passes the definitions to the command itself.
 * @param {import("../../types/index.js").CommandContext} ctx
 */
function run({ id, flags }) {
  if (id !== "install") throw new Error("mapo agents install [--to <folder>]: copies the agent definitions to your own Claude Code agents folder");
  const to = typeof flags.to === "string" ? path.resolve(flags.to) : path.join(os.homedir(), ".claude", "agents");
  fs.mkdirSync(to, { recursive: true });
  for (const name of fs.readdirSync(PACKAGE_AGENTS).filter((n) => n.endsWith(".md")).sort()) {
    const target = path.join(to, name);
    if (fs.existsSync(target)) { console.log(`kept     ${target} (already there; remove it to have Mapo's again)`); continue; }
    fs.copyFileSync(path.join(PACKAGE_AGENTS, name), target);
    console.log(`wrote    ${target}`);
  }
}

export default { run };
