import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const HL = require("../viewer/highlight.cjs");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const kinds = (tokens) => Object.fromEntries(tokens.filter(([t]) => t).map(([t, s]) => [s, t]));
const join = (tokens) => tokens.map(([, s]) => s).join("");
const tok = (line, lang, st = HL.createState()) => HL.tokenizeLine(line, lang, st);

test("langOf maps extensions and leaves unknown ones plain", () => {
  assert.equal(HL.langOf("src/a.ts"), "js");
  assert.equal(HL.langOf("src/Foo.PHP"), "php");
  assert.equal(HL.langOf("app/app.component.html"), "markup");
  assert.equal(HL.langOf("config/services.yaml"), "hash");
  assert.equal(HL.langOf("README.md"), null);
  assert.equal(HL.langOf("Makefile"), null);
  assert.equal(HL.langOf(""), null);
});

test("typescript: keywords, strings, numbers, calls, types, comments", () => {
  const k = kinds(tok("export async function load(id: string): Promise<User> { return fetch('/x', 42); } // done", "js"));
  assert.equal(k["export"], "k");
  assert.equal(k["async"], "k");
  assert.equal(k["function"], "k");
  assert.equal(k["load"], "f");
  assert.equal(k["Promise"], "t");
  assert.equal(k["User"], "t");
  assert.equal(k["'/x'"], "s");
  assert.equal(k["42"], "n");
  assert.equal(k["fetch"], "f");
  assert.equal(k["// done"], "c");
});

test("comment markers inside strings are not comments", () => {
  const k = kinds(tok('const u = "http://example.com/*x*/"; // real', "js"));
  assert.equal(k['"http://example.com/*x*/"'], "s");
  assert.equal(k["// real"], "c");
});

test("block comments and template literals carry across lines", () => {
  const st = HL.createState();
  assert.equal(tok("/* start", "js", st)[0][0], "c");
  assert.equal(tok("still comment", "js", st)[0][0], "c");
  const end = tok("end */ const x = 1;", "js", st);
  assert.deepEqual(end[0], ["c", "end */"]);
  assert.equal(kinds(end)["const"], "k");

  const st2 = HL.createState();
  tok("const s = `line one", "js", st2);
  assert.equal(tok("line two ${x}", "js", st2)[0][0], "s");
  const closed = tok("done` + 1", "js", st2);
  assert.equal(closed[0][0], "s");
  assert.equal(kinds(closed)["1"], "n");
});

test("php: variables, # comments but not #[attributes], tags", () => {
  const k = kinds(tok("<?php public function save(User $user): void { # note", "php"));
  assert.equal(k["<?php"], "k");
  assert.equal(k["public"], "k");
  assert.equal(k["save"], "f");
  assert.equal(k["User"], "t");
  assert.equal(k["$user"], "v");
  assert.equal(k["# note"], "c");
  const attr = tok("#[Route('/x')]", "php");
  assert.notEqual(attr[0][0], "c");
});

test("python: triple-quoted strings span lines", () => {
  const st = HL.createState();
  assert.equal(tok('"""docstring', "py", st)[0][0], "s");
  assert.equal(tok("more text", "py", st)[0][0], "s");
  const end = tok('end""" + 1', "py", st);
  assert.equal(end[0][0], "s");
  assert.equal(kinds(tok("def f(self): # c", "py"))["def"], "k");
});

test("json: keys are attributes, values strings/numbers/literals", () => {
  const k = kinds(tok('  "name": "mapo", "n": 3, "ok": true', "json"));
  assert.equal(k['"name"'], "a");
  assert.equal(k['"mapo"'], "s");
  assert.equal(k["3"], "n");
  assert.equal(k["true"], "k");
});

test("markup: tags, attributes, strings, comments, interpolation", () => {
  const st = HL.createState();
  const k = kinds(tok('<div class="a" *ngIf="ok">{{ name }}</div> <!-- c -->', "markup", st));
  assert.equal(k["<div"], "k");
  assert.equal(k["class"], "a");
  assert.equal(k['"a"'], "s");
  assert.equal(k["*ngIf"], "a");
  assert.equal(k["{{ name }}"], "v");
  assert.equal(k["</div"], "k");
  assert.equal(k["<!-- c -->"], "c");
  const st2 = HL.createState();
  assert.equal(tok("<!-- open", "markup", st2)[0][0], "c");
  assert.equal(tok("closes -->", "markup", st2)[0][0], "c");
  assert.equal(st2.comment, false);
});

test("css: properties, colours, at-rules, variables", () => {
  const k = kinds(tok("  color: #fff; margin: 0 12px; --accent: red;", "css"));
  assert.equal(k["color"], "a");
  assert.equal(k["#fff"], "n");
  assert.equal(k["12px"], "n");
  assert.equal(k["--accent"], "v");
  assert.equal(kinds(tok("@media (max-width: 720px) {", "css"))["@media"], "k");
});

test("unknown language and very long lines stay plain", () => {
  assert.deepEqual(tok("anything at all", "nope"), [["", "anything at all"]]);
  const long = "const a = 1; ".repeat(400);
  assert.deepEqual(tok(long, "js"), [["", long]]);
});

test("highlighting never changes the text: every tracked source file round-trips line by line", () => {
  const files = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === ".git" || e.name === "node_modules" || e.name === "dist") continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p); else if (HL.langOf(p)) files.push(p);
    }
  };
  walk(root);
  assert.ok(files.length >= 8, "found sample files");
  let lines = 0;
  for (const f of files) {
    const lang = HL.langOf(f);
    const text = fs.readFileSync(f, "utf8").split(/\r?\n/);
    const toks = HL.highlight(text, lang);
    text.forEach((l, i) => { assert.equal(join(toks[i]), l, `${path.relative(root, f)}:${i + 1}`); lines++; });
  }
  assert.ok(lines > 500);
});

test("viewer.html has the placeholders the build fills", () => {
  const html = fs.readFileSync(path.join(root, "viewer", "viewer.html"), "utf8");
  for (const p of ["/*__CSS__*/", "/*__HL__*/", "/*__MD__*/", "/*__LAYOUT__*/", "/*__NAV__*/", "/*__KEYS__*/", "/*__BADGES__*/", "/*__SCENE__*/", "/*__STYLE_RULES__*/", "/*__STYLES__*/", "/*__SPECTACULAR__*/", "/*__IMMERSIVE__*/", "/*__JS__*/", "/*__MODEL__*/null"]) assert.ok(html.includes(p), p);
});
