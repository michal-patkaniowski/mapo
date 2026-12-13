import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const R = require("../../core/style-rules.cjs");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

const effectsOn = (r) => Object.entries(r.effects).filter(([, on]) => on).map(([k]) => k).sort();

test("motionAllowed: reduced motion, print and 'off' always stop it; a large map stops it only on auto", () => {
  assert.equal(R.motionAllowed({ components: 30 }), true);
  assert.equal(R.motionAllowed({ reducedMotion: true }), false);
  assert.equal(R.motionAllowed({ print: true }), false);
  assert.equal(R.motionAllowed({ motion: "off" }), false);
  assert.equal(R.motionAllowed({ components: R.LIMITS.motionComponents }), true);
  assert.equal(R.motionAllowed({ components: R.LIMITS.motionComponents + 1 }), false);
  assert.equal(R.motionAllowed({ motion: "off", components: 3 }), false);
});

test("normalizeChoice keeps what is valid and drops everything else, including garbage", () => {
  assert.deepEqual(R.normalizeChoice({ style: "modern", look: "crisp", motion: "off", effects: { cards: false, glow: true, nonsense: true, floor: "yes" }, orbs: { caption: "below" } }),
    { style: "modern", look: "crisp", motion: "off", effects: { cards: false, glow: true } }, "the orbs' options are gone");
  for (const bad of [null, undefined, 5, "modern", [], [{ style: "modern" }], { style: "neon", look: "neon", motion: "fast", depth: 101, effects: [], orbs: 3 }]) assert.deepEqual(R.normalizeChoice(bad), {}, JSON.stringify(bad));
  assert.deepEqual(R.normalizeChoice({ depth: 40, effects: { parallax: true, fade: true, fly: true } }), {}, "the removed camera's settings are dropped");
  assert.deepEqual(R.normalizeChoice({ style: "flat" }), { style: "flat" }, "an older name is kept: it still means something");
  assert.deepEqual(R.normalizeChoice({ style: "immersive" }), { style: "immersive" }, "so is the orbs' name: it means modern now");
});

test("resolveGraph: nothing set gives the modern style, the soft look and the effects on", () => {
  const r = R.resolveGraph({}, null, { components: 10 });
  assert.equal(r.style, "modern");
  assert.equal(r.look, "soft");
  assert.deepEqual(effectsOn(r), ["cards", "entrance", "flow", "glow", "lights", "panels"]);
  assert.equal(r.picker, true);
  assert.ok(!("depth" in r), "there is no depth any more");
  assert.ok(!("orbs" in r), "and no orbs");
});

test("looks: the theme names one, the reader's choice wins, a name that is not a look is ignored", () => {
  assert.deepEqual(R.LOOKS, ["soft", "crisp", "bold", "band"]);
  assert.equal(R.DEFAULT_LOOK, "soft");
  for (const look of R.LOOKS) assert.equal(R.resolveGraph({ look }, null).look, look);
  assert.equal(R.resolveGraph({ look: "crisp" }, { look: "bold" }).look, "bold");
  assert.equal(R.resolveGraph({ look: "crisp" }, { motion: "off" }).look, "crisp", "a choice that does not mention the look leaves it alone");
  assert.equal(R.resolveGraph({ look: "crisp", picker: false }, { look: "bold" }).look, "crisp", "with the picker off a stored choice is ignored");
  assert.equal(R.resolveGraph({ look: "crisp" }, { look: "neon" }).look, "crisp");
  assert.equal(R.resolveGraph({ look: "neon" }, null).look, "soft");
});

test("a look changes no effect: the same effects are on in each", () => {
  const base = effectsOn(R.resolveGraph({}, null));
  for (const look of R.LOOKS) assert.deepEqual(effectsOn(R.resolveGraph({ look }, null)), base, look);
});

test("resolveGraph: the theme and the reader switch each effect", () => {
  const themed = R.resolveGraph({ style: "modern", effects: { cards: false, lights: false } }, null);
  assert.deepEqual(effectsOn(themed), ["entrance", "flow", "glow", "panels"]);
  const chosen = R.resolveGraph({ style: "modern", effects: { cards: false } }, { effects: { cards: true, panels: false } });
  assert.deepEqual(effectsOn(chosen), ["cards", "entrance", "flow", "glow", "lights"]);
});

test("resolveGraph: flat, spectacular and immersive are older names for modern; flat starts with every effect off, and the reader can switch one on", () => {
  assert.equal(R.resolveGraph({ style: "spectacular" }, null).style, "modern");
  assert.deepEqual(effectsOn(R.resolveGraph({ style: "spectacular" }, null)), ["cards", "entrance", "flow", "glow", "lights", "panels"]);
  const orbs = R.resolveGraph({ style: "immersive" }, null);
  assert.equal(orbs.style, "modern", "the orbs are gone: the name draws the cards");
  assert.deepEqual(effectsOn(orbs), ["cards", "entrance", "flow", "glow", "lights", "panels"]);
  assert.equal(R.resolveGraph({ style: "modern" }, { style: "immersive" }, { components: 500 }).style, "modern", "a stored choice of the orbs is read as modern");
  const flat = R.resolveGraph({ style: "flat" }, null);
  assert.equal(flat.style, "modern");
  assert.deepEqual(effectsOn(flat), []);
  assert.deepEqual(effectsOn(R.resolveGraph({ style: "flat" }, { effects: { cards: true } })), ["cards"]);
  assert.equal(R.resolveGraph({ style: "flat" }, { style: "modern" }).effects.cards, true, "a reader who picks modern gets modern's effects");
  assert.equal(R.resolveGraph({ style: "modern" }, { style: "flat" }).effects.cards, false, "and one whose stored choice is flat keeps it plain");
});

test("resolveGraph: the reader's choice wins over the theme, per setting", () => {
  const r = R.resolveGraph({ style: "flat", motion: "auto" }, { style: "modern", motion: "off" });
  assert.equal(r.style, "modern");
  assert.equal(r.motion, "off");
  assert.equal(R.resolveGraph({ style: "modern" }, { motion: "off" }).style, "modern");   // a choice that does not mention the style leaves it alone
});

test("resolveGraph: with the picker off a stored choice is ignored", () => {
  const r = R.resolveGraph({ style: "flat", picker: false }, { style: "modern" });
  assert.deepEqual(effectsOn(r), []);
  assert.equal(r.picker, false);
});

test("resolveGraph: a stored value that is not valid, or not drawable here, falls back to the theme", () => {
  assert.equal(R.resolveGraph({ style: "modern" }, { style: "neon" }).style, "modern");
  assert.equal(R.resolveGraph({ style: "modern" }, "not even an object").style, "modern");
  // a style that exists but is not implemented in this version is not used
  const notYet = R.STYLES.find((s) => !R.IMPLEMENTED.includes(s));
  if (notYet) assert.equal(R.resolveGraph({ style: notYet }, null).style, "modern");
});

test("resolveGraph: without motion, movement and animation effects are off and the others stay", () => {
  const r = R.resolveGraph({ style: "modern", effects: { flow: true, glow: true } }, null, { reducedMotion: true });
  assert.equal(r.moving, false);
  assert.ok(!r.effects.flow && !r.effects.entrance && !r.effects.lights);
  assert.ok(r.effects.glow && r.effects.cards && r.effects.panels);
});

test("resolveGraph: a large map turns motion off on auto but not when the map is small", () => {
  assert.equal(R.resolveGraph({ style: "modern" }, null, { components: 200 }).moving, false);
  assert.equal(R.resolveGraph({ style: "modern" }, null, { components: 40 }).moving, true);
});

test("the effects of the removed camera are not effects any more", () => {
  for (const gone of ["parallax", "fade", "fly", "floor"]) assert.ok(!R.EFFECTS.includes(gone), gone);
  const r = R.resolveGraph({ style: "modern", effects: { parallax: true, fly: true } }, null);
  assert.ok(!("parallax" in r.effects) && !("fly" in r.effects));
});

test("every look is drawn: styles.css has the properties of the cards and a block for each look other than soft", () => {
  const css = fs.readFileSync(path.join(root, "viewer", "styles.css"), "utf8");
  const props = ["--lane-r", "--lane-fill", "--lane-op", "--lane-line", "--lane-track", "--card-r", "--card-line", "--card-sw", "--card-shadow", "--stripe-x", "--stripe-y", "--stripe-w", "--stripe-h", "--stripe-r", "--edge-w", "--edge-hl-w"];
  // the blocks are in :where(), so they weigh nothing and a theme.css rule on `body` wins over every look
  const block = (sel) => { const m = css.match(new RegExp(`:where\\(${sel.replace(/\./g, "\\.")}\\)\\s*\\{([^}]*(?:\\([^)]*\\)[^}]*)*)\\}`)); assert.ok(m, sel); return m[1]; };
  const soft = block("body.fx-cards");
  for (const p of props) assert.match(soft, new RegExp(`${p}:`), `soft sets ${p}`);
  for (const look of R.LOOKS.filter((l) => l !== R.DEFAULT_LOOK)) {
    const b = block(`body.fx-cards.l-${look}`);
    for (const p of props.filter((x) => x !== "--card-sw")) assert.match(b, new RegExp(`${p}:`), `${look} sets ${p}`);
  }
});

test("the rules file knows nothing about the page: no document, window, storage or colours", () => {
  const src = fs.readFileSync(path.join(root, "core", "style-rules.cjs"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(src, /document\.|window\.|localStorage|sessionStorage|#[0-9a-fA-F]{3,8}\b|rgb\(|var\(--/);
});
