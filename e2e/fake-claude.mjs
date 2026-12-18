// A stand-in for the Claude Code command, for the tests of `mapo serve`: it reads the text on standard input, notes how it was called, and acts as
// FAKE_CLAUDE_MODE says. It prints what the real one prints in stream-json mode: text deltas, then a `result` line.
import fs from "node:fs";

// the mode comes from a file when a test changes it while the process that starts this command keeps running
const mode = process.env.FAKE_CLAUDE_CONTROL && fs.existsSync(process.env.FAKE_CLAUDE_CONTROL) ? fs.readFileSync(process.env.FAKE_CLAUDE_CONTROL, "utf8").trim() : process.env.FAKE_CLAUDE_MODE || "answer";
const args = process.argv.slice(2);
let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => (input += c));
process.stdin.on("end", () => {
  if (process.env.FAKE_CLAUDE_LOG) fs.appendFileSync(process.env.FAKE_CLAUDE_LOG, JSON.stringify({ args, cwd: process.cwd(), input }) + "\n");
  const out = (/** @type {unknown} */ o) => process.stdout.write(JSON.stringify(o) + "\n");
  const delta = (/** @type {string} */ text) => out({ type: "stream_event", event: { type: "content_block_delta", delta: { type: "text_delta", text } } });
  const result = (/** @type {object} */ extra) => out({ type: "result", subtype: "success", is_error: false, num_turns: 1, total_cost_usd: 0.001, ...extra });
  // the one file the run may edit, as the switches name it: Edit(<path>)
  const editable = args.map((a) => /^Edit\((.*)\)$/.exec(a)?.[1]).find(Boolean);
  out({ type: "assistant", message: { content: [{ type: "tool_use", name: "Read", input: { file_path: "lib/services/ask.mjs" } }] } });   // what the real one prints when it reads a file
  if (mode === "link") { delta("See `alpha` and "); delta("`nope`."); result({ result: "See `alpha` and `nope`." }); return; }
  if (mode === "stream") {   // words that come a little apart, as the real command's do
    const words = ["One ", "two ", "three."];
    let i = 0;
    const next = () => { if (i < words.length) { delta(words[i++]); setTimeout(next, 700); } else result({ result: words.join("") }); };
    next();
    return;
  }
  if (mode === "slow") { setInterval(() => {}, 1000); return; }
  if (mode === "nothing") { process.stderr.write("something went wrong\n"); process.exit(1); }
  if (mode === "budget") { out({ type: "system", subtype: "init" }); result({ subtype: "error_max_budget_usd", is_error: true, total_cost_usd: 0.0012, num_turns: 3 }); process.exit(1); }
  if (mode === "edit" && editable) { const j = JSON.parse(fs.readFileSync(editable, "utf8")); j.components[0].name = "Renamed by the fake"; j.components.push({ id: "added", name: "Added", kind: "module", group: "api", planned: "new" }); fs.writeFileSync(editable, JSON.stringify(j)); }
  if (mode === "bad-edit" && editable) fs.writeFileSync(editable, '{"broken": ');
  if (mode === "slow-edit" && editable) { fs.writeFileSync(editable, '{"half": true}'); setInterval(() => {}, 1000); return; }
  delta("Because ");
  delta("it **answers**.");
  result({ result: "Because it **answers**." });
});
