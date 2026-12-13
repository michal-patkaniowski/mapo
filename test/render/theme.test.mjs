import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  isColor, isFontStack, scanCss, normalizeTheme, resolveTheme, renderTheme, contrastRatio, parseColor,
  COLOR_TOKENS, SYNTAX_TOKENS, DEFAULTS, SYNTAX_DEFAULTS, LIMITS, REPO_URL,
} from "../../lib/render/theme/index.mjs";
import { renderHtml, buildModel, loadVocabulary } from "../../lib/render/build.mjs";

import { createRequire } from "node:module";
const Rules = createRequire(import.meta.url)("../../core/style-rules.cjs");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "mapo-theme-"));
const vocab = loadVocabulary({ dir: tmp() });

/** A data folder with a config.json, optional files, and a feature folder. */
/** @param {{ theme?: Record<string, unknown>, files?: Record<string, string>, feature?: Partial<import("../../types/index.js").Feature>, featureFiles?: Record<string, string> }} [options] */
function setup({ theme, files = {}, feature = {}, featureFiles = {} } = {}) {
  const dir = tmp(), featureDir = path.join(dir, "features", "f");
  fs.mkdirSync(featureDir, { recursive: true });
  const put = (base, rel, content) => { fs.mkdirSync(path.dirname(path.join(base, rel)), { recursive: true }); fs.writeFileSync(path.join(base, rel), content); };
  for (const [rel, c] of Object.entries(files)) put(dir, rel, c);
  for (const [rel, c] of Object.entries(featureFiles)) put(featureDir, rel, c);
  return { env: { dir, config: theme ? { theme } : {} }, featureDir, feature: { id: "f", title: "Checkout flow", ...feature }, vocabulary: vocab };
}
const collect = () => { const issues = []; return { issues, add: (level, p, message) => issues.push({ level, path: p, message }) }; };
const norm = (raw, extra = {}) => { const c = collect(); const t = normalizeTheme(raw, { baseDir: tmp(), add: c.add, vocabIds: null, ...extra }); return { t, issues: c.issues }; };
const modelOf = (html) => { const i = html.indexOf("const MODEL = ") + 14; return html.slice(i, html.indexOf("</script>", i)); };

// ── value checks ─────────────────────────────────────────────────────

test("isColor accepts hex, rgb, rgba, hsl, hsla and nothing else", () => {
  for (const ok of ["#fff", "#ffff", "#ffffff", "#ffffff80", "rgb(1,2,3)", "rgb(1 2 3)", "rgba(1, 2, 3, .5)", "rgb(1 2 3 / 50%)", "hsl(210, 50%, 40%)", "hsla(210deg 50% 40% / 0.5)"]) assert.ok(isColor(ok), ok);
  for (const bad of ["red", "#ff", "#fffff", "rgb(1,2)", "rgb(a,b,c)", "var(--x)", "url(http://x)", "#fff;}", "#fff } </style>", "rgb(1,2,3);color:red", 5, null, "x".repeat(70)]) assert.ok(!isColor(bad), String(bad));
});

test("isFontStack accepts ordinary stacks and refuses anything that could end a declaration or a style block", () => {
  assert.ok(isFontStack('Inter, "Segoe UI", system-ui, sans-serif'));
  for (const bad of ["a;b", "a{b}", "a</style>", "a\\b", "'unbalanced", 'a "b', "url(x)", "", "x".repeat(201)]) assert.ok(!isFontStack(bad), bad);
});

// ── theme.css scan ───────────────────────────────────────────────────

test("scanCss: imports, remote urls, escapes, expression and html breakouts are refused, with line numbers", () => {
  /** @type {[string, RegExp][]} */
  const bad = [
    ["@import 'x.css';", /@import/], ["a{background:url(https://example.com/x.png)}", /data: URI/], ["a{background:url( 'http://x/y' )}", /data: URI/],
    ["a{b:image-set(\"x.png\" 1x)}", /image-set/], ["a{width:expression(1)}", /expression/], ["a{c:\\75rl(x)}", /backslash/],
    ["a{}\n</style><script>x</script>", /<\/style/], ["a{}<!-- x -->", /<!--/], ["a{-moz-binding:url(x)}", /binding|data: URI/],
  ];
  for (const [css, re] of bad) assert.ok(scanCss(css).some((p) => re.test(p.message)), css);
  assert.equal(scanCss("a{}\n\nb{background:url(https://x/y)}")[0].line, 3);
});

test("scanCss: ordinary css, data: urls and url-looking words in comments pass", () => {
  assert.deepEqual(scanCss("/* @import url(http://x) is only a comment */\nheader{border-radius:2px;background:url(data:image/png;base64,AAAA)}\n.a::after{content:'url(is text'}\n"), [
    // the quoted "url(is text" inside content is not a data: URI, so it is reported: it cannot be told apart from a real url() without a CSS parser, and refusing is the safe side
    { line: 3, message: "url() may only point to a data: URI (a map never fetches anything)" },
  ]);
  assert.deepEqual(scanCss("/* @import url(http://x) */\nheader{color:red;background:url(data:image/png;base64,AAAA)}"), []);
});

// ── normalising ──────────────────────────────────────────────────────

test("normalizeTheme keeps valid settings, drops and reports invalid ones, reports unknown names", () => {
  const { t, issues } = norm({
    mode: "dark", fonts: { ui: "Inter, sans-serif", mono: "a;b" },
    colors: { light: { accent: "#0b6bcb", bg: "red;} </style>", acent: "#000", dimensions: { control_flow: "#123456", "bad id": "#000" } }, dark: { deleted: "rgb(200 0 0)" } },
    syntax: { light: { keyword: "#b3261e" } },
    graph: { style: "modern", motion: "off", depth: 40, picker: false }, speed: 9,
  });
  assert.equal(t.mode, "dark");
  assert.deepEqual(t.fonts, { ui: "Inter, sans-serif" });
  assert.deepEqual(t.colors?.light, { accent: "#0b6bcb", dimensions: { control_flow: "#123456" } });
  assert.deepEqual(t.colors?.dark, { deleted: "rgb(200 0 0)" });
  assert.deepEqual(t.syntax?.light, { keyword: "#b3261e" });
  assert.deepEqual(t.graph, { style: "modern", motion: "off", depth: 40, picker: false });
  const msgs = issues.map((i) => `${i.level} ${i.path}`);
  for (const expected of ["error theme.fonts.mono", "error theme.colors.light.bg", "warn theme.colors.light.acent", "error theme.colors.light.dimensions.bad id", "warn theme.speed"]) assert.ok(msgs.includes(expected), expected + " in " + msgs.join(" | "));
});

test("normalizeTheme: enumerations, depth range and brand text are checked", () => {
  const { t, issues } = norm({ mode: "sepia", graph: { style: "neon", motion: "fast", depth: 101, picker: "yes" }, brand: { name: "", helpUrl: "javascript:alert(1)", helpLabel: "x".repeat(61) } });
  assert.deepEqual(t, {});
  assert.equal(issues.filter((i) => i.level === "error").length, 8);
  assert.ok(issues.some((i) => i.path === "theme.brand.helpUrl" && /http/.test(i.message)));
});

test("normalizeTheme: a vocabulary dimension that does not exist is reported", () => {
  const { issues } = norm({ colors: { light: { dimensions: { nope: "#000" } } } }, { vocabIds: new Set(["control_flow"]) });
  assert.ok(issues.some((i) => i.level === "warn" && /no edge dimension "nope"/.test(i.message)));
});

test("brand images: embedded as data URIs; wrong type, wrong content, too big and scripted svg are refused", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "logo.png"), PNG);
  fs.writeFileSync(path.join(dir, "fake.png"), "not a png");
  fs.writeFileSync(path.join(dir, "big.png"), Buffer.concat([PNG, Buffer.alloc(LIMITS.imageBytes)]));
  fs.writeFileSync(path.join(dir, "ok.svg"), '<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"><circle r="1"/></svg>');
  fs.writeFileSync(path.join(dir, "evil.svg"), '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  fs.writeFileSync(path.join(dir, "evil2.svg"), '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>');
  fs.writeFileSync(path.join(dir, "notes.txt"), "x");
  const run = (brand) => { const c = collect(); return { t: normalizeTheme({ brand }, { baseDir: dir, add: c.add, vocabIds: null }), issues: c.issues }; };
  assert.match(String(run({ logo: "logo.png" }).t.brand?.logo?.image), /^data:image\/png;base64,/);
  assert.match(String(run({ logo: "ok.svg", favicon: "logo.png" }).t.brand?.favicon), /^data:image\/png/);
  for (const bad of ["fake.png", "big.png", "evil.svg", "evil2.svg", "notes.txt", "missing.png"]) {
    const r = run({ logo: bad });
    assert.equal(r.t.brand, undefined, bad);
    assert.equal(r.issues.length, 1, bad);
  }
  assert.match(run({ logo: "big.png" }).issues[0].message, /KB, the limit is 128 KB/);
});

test("brand logo can be a short text glyph; long or markup-like text is refused", () => {
  assert.deepEqual(norm({ brand: { logo: "◈" } }).t.brand?.logo, { glyph: "◈" });
  assert.deepEqual(norm({ brand: { logo: "AB" } }).t.brand?.logo, { glyph: "AB" });
  for (const bad of ["LONGER", "<b>", "a/b", "a.b"]) assert.equal(norm({ brand: { logo: bad } }).t.brand, undefined, bad);
});

// ── contrast ─────────────────────────────────────────────────────────

test("contrastRatio: known values; hsl and rgb are understood; transparent colours are not judged", () => {
  assert.equal(contrastRatio("#000000", "#ffffff")?.toFixed(1), "21.0");
  assert.equal(contrastRatio("#777777", "#ffffff")?.toFixed(1), "4.5");
  assert.equal(contrastRatio("hsl(0, 0%, 0%)", "rgb(255 255 255)")?.toFixed(1), "21.0");
  assert.deepEqual(parseColor("#ff000080"), null);
  assert.deepEqual(parseColor("rgba(1,2,3,.5)"), null);
  assert.equal(contrastRatio("#ff000080", "#fff"), null);
});

test("resolveTheme warns about pale text, and only about what the theme touched", () => {
  const r = resolveTheme(setup({ theme: { colors: { light: { text: "#c8ccd2" }, dark: { accent: "#6b9bff" } } } }));
  const warns = r.issues.filter((i) => i.level === "warn");
  assert.ok(warns.some((w) => /text #c8ccd2 on bg/.test(w.message) && /below 4.5:1/.test(w.message)), JSON.stringify(warns));
  assert.ok(!warns.some((w) => /muted|untouched|unbuilt|modified/.test(w.message)), "untouched defaults are not reported: " + JSON.stringify(warns));
  assert.ok(!resolveTheme(setup({})).issues.length, "no theme, no findings");
});

test("resolveTheme: a status colour on the panel is checked at 3:1, and a transparent one is reported as not checked", () => {
  const r = resolveTheme(setup({ theme: { colors: { light: { deleted: "#f0b0b0", warn: "rgba(200,100,0,.5)" } } } }));
  assert.ok(r.issues.some((i) => i.level === "warn" && /deleted/.test(i.message) && /below 3:1/.test(i.message)));
  assert.ok(r.issues.some((i) => i.level === "warn" && /missing/.test(i.message)), "missing follows deleted");
  assert.ok(r.issues.some((i) => i.level === "info" && /warn on panel: contrast not checked/.test(i.message)));
});

// ── presets, layers, precedence ──────────────────────────────────────

test("presets: shipped light and dark pin the starting palette; the theme's own settings go on top", () => {
  const r = resolveTheme(setup({ theme: { preset: "dark", colors: { dark: { accent: "#88aaff" } } } }));
  assert.deepEqual(r.issues, []);
  assert.equal(r.merged.mode, "dark");
  assert.equal(r.merged.colors?.dark?.accent, "#88aaff");
  assert.deepEqual(r.presets, ["dark: shipped"]);
});

test("presets: a file in the data folder wins over a shipped one of the same name, and says where it came from", () => {
  const s = setup({ theme: { preset: "dark" }, files: { "themes/dark.json": JSON.stringify({ mode: "light", brand: { name: "House" } }) } });
  const r = resolveTheme(s);
  assert.equal(r.merged.mode, "light");
  assert.equal(r.merged.brand?.name, "House");
  assert.deepEqual(r.presets, ["dark: data folder"]);
});

test("presets: unknown, path-like and chained presets are errors", () => {
  assert.ok(resolveTheme(setup({ theme: { preset: "nope" } })).issues.some((i) => i.level === "error" && /no preset named "nope"/.test(i.message)));
  assert.ok(resolveTheme(setup({ theme: { preset: "../x" } })).issues.some((i) => i.level === "error" && i.path === "theme.preset"));
  const chained = resolveTheme(setup({ theme: { preset: "a" }, files: { "themes/a.json": JSON.stringify({ preset: "dark" }) } }));
  assert.ok(chained.issues.some((i) => /cannot name another preset/.test(i.message)));
});

test("precedence: a feature overrides the folder key by key; its css comes after the folder's", () => {
  const s = setup({
    theme: { colors: { light: { accent: "#111111", bg: "#fafafa" } }, brand: { name: "Folder" } },
    files: { "theme.css": "/* folder css */ header{outline:1px solid red}" },
    feature: { theme: { colors: { light: { accent: "#222222" } } } },
    featureFiles: { "theme.css": "/* feature css */ header{outline:2px solid blue}" },
  });
  const r = resolveTheme(s);
  assert.deepEqual(r.merged.colors?.light, { accent: "#222222", bg: "#fafafa" });
  assert.equal(r.merged.brand?.name, "Folder");
  const head = renderTheme(r, vocab).head;
  const at = (needle) => head.indexOf(needle);
  assert.ok(at("--accent:#111111") < at("folder css") && at("folder css") < at("--accent:#222222") && at("--accent:#222222") < at("feature css"), head);
});

test("a feature's logo replaces the folder's instead of mixing with it", () => {
  const dir = tmp();
  const s = setup({ theme: { brand: { logo: "logo.png" } }, feature: { theme: { brand: { logo: "★" } } } });
  fs.writeFileSync(path.join(s.env.dir, "logo.png"), PNG);
  const r = resolveTheme(s);
  assert.deepEqual(r.merged.brand?.logo, { glyph: "★" });
  void dir;
});

test("a theme.css that breaks the rules is reported with its line and not used at all", () => {
  const s = setup({ files: { "theme.css": "a{}\nb{background:url(https://x.example/y.png)}" } });
  const r = resolveTheme(s);
  assert.ok(r.issues.some((i) => i.level === "error" && /theme\.css:2$/.test(i.path) && /data: URI/.test(i.message)));
  assert.ok(!renderTheme(r, vocab).head.includes("x.example"));
});

// ── what ends up in the page ─────────────────────────────────────────

const model = () => buildModel({ feature: { id: "f", title: "Checkout flow", components: [{ id: "a", name: "A", planned: "new" }] }, vocabulary: vocab, derived: null });

test("the page never contains a hostile value, whatever the theme tries", () => {
  const hostile = "red;} </style><script>alert(1)</script>";
  const r = resolveTheme(setup({
    theme: { fonts: { ui: hostile }, colors: { light: { accent: hostile, dimensions: { control_flow: hostile } } }, brand: { name: "<img src=x onerror=alert(1)>", helpUrl: "javascript:alert(1)", helpLabel: hostile } },
  }));
  const html = renderHtml(model(), { theme: r });
  assert.ok(!html.includes("alert(1)</script>") && !html.includes("<script>alert"), "no injected script");
  assert.ok(!html.includes("javascript:alert"), "no javascript: link");
  assert.ok(html.includes("&lt;img src=x onerror=alert(1)&gt;"), "the brand name is shown as text");
  assert.ok(!/<img src=x/.test(html));
  assert.equal(r.issues.filter((i) => i.level === "error").length, 4); // font, accent, dimension colour, help URL; a help label and a brand name are only text, shown escaped
});

test("the embedded model is byte-identical whatever the theme", () => {
  const themes = [
    {},
    { preset: "dark", colors: { light: { accent: "#ff00aa" } }, brand: { name: "Acme", logo: "◈" }, graph: { style: "modern" } },
    { fonts: { ui: "Georgia, serif" }, colors: { dark: { bg: "#000000" } }, brand: { helpUrl: "https://wiki.example/mapo" } },
  ];
  const pages = themes.map((theme) => renderHtml(model(), { theme: resolveTheme(setup({ theme })) }));
  assert.equal(new Set(pages.map(modelOf)).size, 1);
  assert.ok(new Set(pages).size === 3, "but the pages themselves differ");
});

test("css written inside a theme.css cannot be mistaken for a template placeholder", () => {
  const s = setup({ files: { "theme.css": "/*__JS__*/ /*__MODEL__*/null header{color:red}" }, theme: { brand: { name: "/*__CSS__*/" } } });
  const html = renderHtml(model(), { theme: resolveTheme(s) });
  assert.equal(html.split("const MODEL = ").length, 2, "the model and the viewer script are inlined once");
  assert.ok(html.includes("/*__JS__*/ /*__MODEL__*/null header{color:red}"), "the comment is kept as written");
  assert.ok(html.includes('<div class="brandname">/*__CSS__*/</div>'));
});

test("every page says it is powered by Mapo, however it is branded", () => {
  const bare = renderHtml(model());
  const branded = renderHtml(model(), { theme: resolveTheme(setup({ theme: { brand: { name: "Acme", logo: "A", helpUrl: "https://wiki.example/mapo", helpLabel: "How we use maps" } } })) });
  for (const html of [bare, branded]) assert.ok(html.includes(`<a href="${REPO_URL}" target="_blank" rel="noopener">Powered by Mapo `), "powered-by link");
  assert.ok(branded.includes('<a href="https://wiki.example/mapo" target="_blank" rel="noopener noreferrer">How we use maps</a>'));
  assert.ok(!bare.includes("wiki.example"));
});

test("brand name, logo, favicon and tab title", () => {
  const s = setup({ theme: { brand: { name: "Acme maps", logo: "logo.png" } } });
  fs.writeFileSync(path.join(s.env.dir, "logo.png"), PNG);
  const html = renderHtml(model(), { theme: resolveTheme(s) });
  assert.match(html, /<title>Checkout flow · Acme maps<\/title>/);
  assert.match(html, /<img class="logo-img" src="data:image\/png;base64,/);
  assert.match(html, /<link rel="icon" href="data:image\/png;base64,/);
  assert.match(html, /<div class="brandname">Acme maps<\/div>/);
  const plain = renderHtml(model());
  assert.match(plain, /<title>Checkout flow<\/title>/);
  assert.match(plain, /<link rel="icon" href="data:image\/svg\+xml;base64,/);
  assert.match(plain, /<span class="logo" aria-hidden="true">◈<\/span>/);
});

test("html attributes carry the pinned palette, the style and the graph settings; an older style name means modern; a style this version cannot draw falls back to modern", () => {
  const attrs = (theme) => renderTheme(resolveTheme(setup({ theme })), vocab).attrs;
  assert.equal(attrs({}), 'data-graph="modern" data-motion="auto" data-picker="true" data-graph-config="{}"');
  assert.match(attrs({ preset: "dark" }), /^data-theme="dark" /);
  assert.match(attrs({ graph: { style: "modern", motion: "off", picker: false } }), /data-graph="modern" data-motion="off" data-picker="false"/);
  for (const old of ["flat", "spectacular"]) assert.match(attrs({ graph: { style: old } }), /data-graph="modern"/, old);
  // the settings are written as escaped JSON in one attribute, so a hostile value cannot leave it
  const cfg = /data-graph-config="([^"]*)"/.exec(attrs({ graph: { style: "modern", effects: { glow: true } } }))?.[1];
  assert.deepEqual(JSON.parse(String(cfg?.replace(/&quot;/g, '"'))), { style: "modern", effects: { glow: true } });
  const notYet = Rules.STYLES.find((s) => !Rules.IMPLEMENTED.includes(s));
  if (notYet) {
    assert.match(attrs({ graph: { style: notYet, depth: 40 } }), /data-graph="modern"/);
    assert.ok(resolveTheme(setup({ theme: { graph: { style: notYet } } })).issues.some((i) => /not available in this version/.test(i.message)));
  }
});

test("graph effects and the look are validated like every other setting", () => {
  const { t, issues } = norm({ graph: { style: "modern", look: "crisp", effects: { glow: true, lights: false, bogus: true, flow: "yes" } } });
  assert.deepEqual(t.graph?.effects, { glow: true, lights: false });
  assert.equal(t.graph?.look, "crisp");
  const found = issues.map((i) => `${i.level} ${i.path}`);
  for (const expected of ["warn theme.graph.effects.bogus", "error theme.graph.effects.flow"]) assert.ok(found.includes(expected), expected + " in " + found.join(" | "));
  assert.equal(norm({ graph: { effects: [] } }).issues[0].level, "error");
  for (const look of ["soft", "crisp", "bold", "band"]) assert.equal(norm({ graph: { look } }).t.graph?.look, look, look);
  const bad = norm({ graph: { look: "neon" } });
  assert.equal(bad.t.graph?.look, undefined);
  assert.ok(bad.issues.some((i) => i.level === "error" && i.path === "theme.graph.look" && /soft, crisp, bold, band/.test(i.message)));
});

test("the orbs are gone: a theme that names them still loads, they are not kept, and a warning says so; the floor effect says it is gone too", () => {
  const { t, issues } = norm({ graph: { style: "immersive", orbs: { look: "glossy" }, effects: { floor: true } } });
  assert.equal(t.graph?.style, "immersive", "the older name is kept: it means modern");
  assert.equal("orbs" in (t.graph || {}), false, "the options are not kept");
  assert.deepEqual(t.graph?.effects, undefined, "floor is not kept");
  assert.ok(issues.some((i) => i.level === "warn" && i.path === "theme.graph.orbs" && /gone/.test(i.message)));
  assert.ok(issues.some((i) => i.level === "warn" && i.path === "theme.graph.effects.floor" && /gone/.test(i.message)));
  assert.ok(!issues.some((i) => i.level === "error"));
  assert.match(renderTheme(resolveTheme(setup({ theme: { graph: { style: "immersive" } } })), vocab).attrs, /data-graph="modern"/);
});

test("settings that cannot apply are reported", () => {
  const warns = (graph) => resolveTheme(setup({ theme: { graph } })).issues.filter((i) => i.level === "warn").map((i) => i.path);
  assert.ok(warns({ style: "immersive" }).includes("theme.graph.style"), "the orbs' name says what it means now");
  assert.ok(warns({ style: "modern", orbs: { caption: "below" } }).includes("theme.graph.orbs"));
  assert.ok(warns({ style: "modern", depth: 30 }).includes("theme.graph.depth"), "depth belonged to the removed camera");
  assert.ok(warns({ style: "modern", effects: { parallax: true } }).includes("theme.graph.effects.parallax"), "so did parallax, fade and fly");
  assert.ok(warns({ style: "flat" }).includes("theme.graph.style"), "an older name says what it means now");
  assert.ok(warns({ style: "spectacular" }).includes("theme.graph.style"));
  assert.deepEqual(warns({ style: "modern", effects: { glow: true } }), []);
});

test("edge colours: the vocabulary's become --dim-<id> defaults and a theme overrides them per palette", () => {
  const css = renderTheme(resolveTheme(setup({ theme: { colors: { dark: { dimensions: { control_flow: "#112233" } } } } })), vocab).head;
  assert.match(css, /:root\{--dim-control_flow:#4f8cff;/);
  assert.match(css, /:root\[data-theme="dark"\]\{--dim-control_flow:#112233\}/);
  const evil = { ...vocab, dimensions: [{ id: "x", label: "x", color: "red;}</style>" }, { id: "bad id", label: "y", color: "#000" }] };
  assert.ok(!renderTheme(null, evil).head.includes("red;}"), "an invalid vocabulary colour is not written");
  assert.ok(!renderTheme(null, evil).head.includes("bad id"));
});

// ── the built-in look stays in step with the token table ─────────────

test("DEFAULTS in theme.mjs equal the palettes in viewer.css", () => {
  const css = fs.readFileSync(path.join(root, "viewer", "viewer.css"), "utf8");
  const block = (start) => { const i = css.indexOf(start); return css.slice(i, css.indexOf("}", i)); };
  const read = (text, table) => Object.fromEntries(Object.entries(table).map(([name, prop]) => [name, (new RegExp(`${prop.replace(/-/g, "\\-")}:\\s*([^;]+);`).exec(text) || [])[1]]));
  const colors = (m) => Object.fromEntries(Object.entries(COLOR_TOKENS).filter(([n]) => n !== "missing").map(([n, p]) => [n, read(m, { [n]: p })[n]]));
  assert.deepEqual(colors(block(":root {")), DEFAULTS.light);
  assert.deepEqual(colors(block(':root[data-theme="dark"]')), DEFAULTS.dark);
  assert.deepEqual(read(block(":root {"), SYNTAX_TOKENS), SYNTAX_DEFAULTS.light);
  assert.deepEqual(read(block(':root[data-theme="dark"]'), SYNTAX_TOKENS), SYNTAX_DEFAULTS.dark);
  assert.deepEqual(colors(block("@media (prefers-color-scheme: dark)").replace(/^[^{]*\{[^{]*\{/, "")), DEFAULTS.dark);
});

test("no colour is written in the viewer's scripts, and none in the css outside its palettes", () => {
  const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "viewer", "manifest.json"), "utf8"));
  for (const file of manifest.scripts.filter((f) => !/highlight|markdown/.test(f))) { // every script that draws, so a new view is covered without being listed here
    const js = strip(fs.readFileSync(path.join(root, file), "utf8"));
    assert.deepEqual(js.match(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/g) || [], [], `${file}: move colours to tokens (css custom properties)`);
  }
  const css = strip(fs.readFileSync(path.join(root, "viewer", "viewer.css"), "utf8"));
  const outside = css.replace(/:root\s*\{[^}]*\}/g, "").replace(/@media \(prefers-color-scheme: dark\)\s*\{[\s\S]*?\}\s*\}/, "").replace(/:root\[data-theme="dark"\]\s*\{[^}]*\}/g, "");
  const more = strip(fs.readFileSync(path.join(root, "viewer", "styles.css"), "utf8"));
  for (const [name, text] of [["viewer.css", outside], ["styles.css", more]]) {
    assert.deepEqual(text.match(/#[0-9a-fA-F]{3,8}\b|\bhsla?\(/g) || [], [], `${name}: move colours to tokens`);
    assert.deepEqual((text.match(/rgba?\([^)]*\)/g) || []).filter((m) => !/^rgba\(\s*(?:0|10|20)\b/.test(m)), [], `${name}: only shadows may use rgba`);
  }
});
