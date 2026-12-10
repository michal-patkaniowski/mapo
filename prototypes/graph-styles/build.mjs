// Build prototype pages: the real, already built maps with the prototype styles and scripts layered on top.
//   node bin/mapo.mjs build            (builds .mapo/dist/<id>.html)
//   node prototypes/graph-styles/build.mjs [feature-id ...]   (writes .mapo/dist/proto/<id>-proto.html)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "..");
const dist = path.join(root, ".mapo", "dist");
const read = (f) => fs.readFileSync(path.join(here, f), "utf8");
const css = read("proto.css") + "\n" + read("extra.css");
const js = [read("proto.js"), read("panels.js"), read("orbs.js")].join("\n");   // order matters: orbs.js uses what proto.js exposes
const ids = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(dist).filter((f) => f.endsWith(".html")).map((f) => f.slice(0, -5));
fs.mkdirSync(path.join(dist, "proto"), { recursive: true });
for (const id of ids) {
  const html = fs.readFileSync(path.join(dist, `${id}.html`), "utf8");
  const head = html.replace("</head>", () => `<style>\n${css}\n</style>\n</head>`);
  const at = head.lastIndexOf("</body>");
  const out = head.slice(0, at) + `<script>\n${js}\n</script>\n` + head.slice(at);
  const file = path.join(dist, "proto", `${id}-proto.html`);
  fs.writeFileSync(file, out);
  console.log(`${id}: ${file}`);
}
