import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const MD = require("../../viewer/markdown.cjs");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** The blocks of a document. The tests look at the nodes by their shape, so each is taken as any node.
 * @param {string} src
 * @returns {any[]} */
const blocks = (src) => MD.parse(src);

/** Plain text of an inline tree. */
const text = (nodes) => nodes.map((n) => (n.t === "text" || n.t === "code" ? n.v : text(n.c || []))).join("");

test("headings, paragraphs (soft line breaks join), rules", () => {
  const b = blocks("## Title ##\n\nfirst line\nsecond line\n\n---\n\n#### Scenario: x");
  assert.deepEqual(b.map((x) => x.t), ["h", "p", "hr", "h"]);
  assert.equal(b[0].level, 2);
  assert.equal(text(b[0].c), "Title");
  assert.equal(text(b[1].c), "first line second line");
  assert.equal(b[3].level, 4);
});

test("inline: bold, italic, strike, code, snake_case is not emphasis", () => {
  const n = MD.inline("**WHEN** a *b* ~~c~~ `d_e` and snake_case_name and __x__");
  const kinds = n.filter((x) => x.t !== "text").map((x) => x.t);
  assert.deepEqual(kinds, ["b", "i", "del", "code", "b"]);
  assert.equal(text(n), "WHEN a b c d_e and snake_case_name and x");
});

test("inline: backslash escapes and code spans protect markup characters", () => {
  assert.equal(text(MD.inline("\\*not italic\\* and `**not bold**`")), "*not italic* and **not bold**");
});

test("lists: bullets, ordered, nesting, task items, lazy continuation", () => {
  const b = blocks(["- [x] done item", "- [ ] open item", "  continues here", "- parent", "  - child one", "  - child two", "", "1. first", "2. second"].join("\n"));
  assert.equal(b.length, 2);
  const ul = b[0];
  assert.equal(ul.t, "ul");
  assert.deepEqual(ul.items.map((i) => i.checked), [true, false, null]);
  assert.equal(text(ul.items[1].c[0].c), "open item continues here");
  const nested = ul.items[2].c.find((x) => x.t === "ul");
  assert.equal(nested?.items.length, 2);
  assert.equal(b[1].t, "ol");
  assert.equal(b[1].items.length, 2);
});

test("fenced code keeps its text and language; quotes and tables parse", () => {
  const b = blocks(["```js", "const a = '**x**';", "```", "", "> quoted *text*", "", "| a | b |", "|---|:-:|", "| 1 | `2` |"].join("\n"));
  assert.deepEqual(b.map((x) => x.t), ["code", "quote", "table"]);
  assert.equal(b[0].lang, "js");
  assert.equal(b[0].text, "const a = '**x**';");
  assert.equal(text(b[1].c[0].c), "quoted text");
  assert.equal(b[2].head.length, 2);
  assert.equal(text(b[2].rows[0][1]), "2");
});

test("HTML comments are dropped, raw HTML stays text", () => {
  const b = blocks("<!-- hidden\nacross lines -->\n\nvisible <script>alert(1)</script> text");
  assert.equal(b.length, 1);
  assert.match(text(b[0].c), /<script>alert\(1\)<\/script>/);
});

test("links: markdown, autolink and bare URL become links; safeHref only allows http(s) and mailto", () => {
  const n = MD.inline("[docs](https://example.com/a) <https://b.example> https://c.example/x. end");
  assert.deepEqual(n.filter((x) => x.t === "a").map((x) => x.href), ["https://example.com/a", "https://b.example", "https://c.example/x"]);
  assert.equal(MD.safeHref("https://x.y"), "https://x.y");
  assert.equal(MD.safeHref("mailto:a@b.c"), "mailto:a@b.c");
  assert.equal(MD.safeHref("javascript:alert(1)"), null);
  assert.equal(MD.safeHref("  JaVaScRiPt:alert(1)"), null);
  assert.equal(MD.safeHref("data:text/html,x"), null);
  assert.equal(MD.safeHref("../relative.md"), null);
});

test("images and unsupported syntax degrade to text, never to markup", () => {
  const n = MD.inline("![alt](http://x/y.png) and <img src=x onerror=alert(1)>");
  assert.ok(n.every((x) => ["text", "a"].includes(x.t)));
  assert.match(text(n), /<img src=x onerror=alert\(1\)>/);
});

test("top-level blocks record the source lines they came from", () => {
  const src = ["# Title", "", "para one", "para two", "", "```js", "const a = 1;", "", "const b = 2;", "```", "", "- item", "  more", "- item 2", "", "| a | b |", "|---|---|", "| 1 | 2 |", "", "<!-- hidden", "-->", "", "last"].join("\n");
  const spans = blocks(src).map((b) => [b.t, b.line, b.end]);
  assert.deepEqual(spans, [["h", 0, 1], ["p", 2, 4], ["code", 5, 10], ["ul", 11, 14], ["table", 15, 18], ["p", 22, 23]]);
});

test("an unclosed fence runs to the end and trailing blank lines are not part of a block", () => {
  const b = blocks("intro\n\n```\ncut here\n\n");
  assert.deepEqual(b.map((x) => [x.t, x.line, x.end]), [["p", 0, 1], ["code", 2, 4]]);
});

test("nested blocks carry no line information", () => {
  const [q] = blocks("> inner\n> text");
  assert.equal(q.t, "quote");
  assert.equal(q.c[0].line, undefined);
});

test("every markdown file in the repository parses and keeps its words", () => {
  const files = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if ([".git", "node_modules", "dist", "examples-private"].includes(e.name)) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p); else if (p.endsWith(".md")) files.push(p);
    }
  };
  walk(root);
  assert.ok(files.length >= 6);
  for (const f of files) {
    const src = fs.readFileSync(f, "utf8");
    const blocks = MD.parse(src);
    assert.ok(blocks.length > 0, f);
    // spot check: every word of at least 5 letters in the first heading survives somewhere in the tree
    const flat = JSON.stringify(blocks);
    const first = (src.match(/^#{1,6}\s+(.+)$/m) || [])[1];
    if (first) for (const w of first.replace(/[`*_[\]()]/g, "").split(/\s+/).filter((x) => /^[A-Za-z]{5,}$/.test(x))) assert.ok(flat.includes(w), `${path.relative(root, f)}: ${w}`);
  }
});
