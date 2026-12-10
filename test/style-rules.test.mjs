import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const R = require("../viewer/style-rules.cjs");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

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
  assert.deepEqual(R.normalizeChoice({ style: "modern", motion: "off", depth: 40, effects: { cards: false, glow: true, nonsense: true, floor: "yes" }, orbs: { caption: "below", look: "weird", orbit: false, extra: 1 } }),
    { style: "modern", motion: "off", depth: 40, effects: { cards: false, glow: true }, orbs: { caption: "below", orbit: false } });
  for (const bad of [null, undefined, 5, "modern", [], [{ style: "modern" }], { style: "neon", motion: "fast", depth: 101, effects: [], orbs: 3 }]) assert.deepEqual(R.normalizeChoice(bad), {}, JSON.stringify(bad));
  assert.deepEqual(R.normalizeChoice({ depth: -1 }), {});
  assert.deepEqual(R.normalizeChoice({ depth: "40" }), {});
});

test("resolveGraph: nothing set gives the flat style with nothing on", () => {
  const r = R.resolveGraph({}, null, { components: 10 });
  assert.equal(r.style, "flat");
  assert.deepEqual(effectsOn(r), []);
  assert.equal(r.picker, true);
  assert.equal(r.depth, 0);
});

test("resolveGraph: a style brings its own effects; the theme and the reader switch each one", () => {
  const modern = R.resolveGraph({ style: "modern" }, null);
  assert.deepEqual(effectsOn(modern), ["cards", "panels"]);
  const themed = R.resolveGraph({ style: "modern", effects: { cards: false, glow: true } }, null);
  assert.deepEqual(effectsOn(themed), ["glow", "panels"]);
  const chosen = R.resolveGraph({ style: "modern", effects: { cards: false } }, { effects: { cards: true, panels: false } });
  assert.deepEqual(effectsOn(chosen), ["cards"]);
});

test("resolveGraph: the reader's choice wins over the theme, per setting", () => {
  const r = R.resolveGraph({ style: "flat", motion: "auto" }, { style: "modern", motion: "off" });
  assert.equal(r.style, "modern");
  assert.equal(r.motion, "off");
  assert.equal(R.resolveGraph({ style: "modern" }, { motion: "off" }).style, "modern");   // a choice that does not mention the style leaves it alone
});

test("resolveGraph: with the picker off a stored choice is ignored", () => {
  const r = R.resolveGraph({ style: "flat", picker: false }, { style: "modern" });
  assert.equal(r.style, "flat");
  assert.equal(r.picker, false);
});

test("resolveGraph: a stored value that is not valid, or not drawable here, falls back to the theme", () => {
  assert.equal(R.resolveGraph({ style: "modern" }, { style: "neon" }).style, "modern");
  assert.equal(R.resolveGraph({ style: "modern" }, "not even an object").style, "modern");
  // a style that exists but is not implemented in this version is not used
  const notYet = R.STYLES.find((s) => !R.IMPLEMENTED.includes(s));
  if (notYet) assert.equal(R.resolveGraph({ style: notYet }, null).style, "flat");
});

test("resolveGraph: without motion, movement and animation effects are off and the others stay", () => {
  const r = R.resolveGraph({ style: "modern", effects: { parallax: true, flow: true, glow: true } }, null, { reducedMotion: true });
  assert.equal(r.moving, false);
  assert.ok(!r.effects.parallax && !r.effects.flow && !r.effects.entrance && !r.effects.fly && !r.effects.lights);
  assert.ok(r.effects.glow && r.effects.cards && r.effects.panels);
  assert.equal(r.orbs.orbit, false);
});

test("resolveGraph: a large map turns motion off on auto but not when the theme says nothing else and the map is small", () => {
  assert.equal(R.resolveGraph({ style: "modern" }, null, { components: 200 }).moving, false);
  assert.equal(R.resolveGraph({ style: "modern" }, null, { components: 40 }).moving, true);
});

test("resolveGraph: orb options merge the theme and the choice and ignore bad values", () => {
  const r = R.resolveGraph({ orbs: { caption: "below", look: "bogus" } }, { orbs: { size: "connections" } });
  assert.deepEqual({ caption: r.orbs.caption, look: r.orbs.look, size: r.orbs.size }, { caption: "below", look: "glossy", size: "connections" });
});

test("effects and settings the style does not use are never switched on for the flat style", () => {
  const r = R.resolveGraph({ style: "flat", effects: { cards: true }, depth: 50 }, null);
  assert.deepEqual(effectsOn(r), []);
  assert.equal(r.depth, 0);
});

test("spectacular: every effect on, depth 90 unless the theme or the reader says otherwise", () => {
  const r = R.resolveGraph({ style: "spectacular" }, null, { components: 30 });
  assert.equal(r.style, "spectacular");
  assert.deepEqual(effectsOn(r), [...R.EFFECTS].sort());
  assert.equal(r.depth, 90);
  assert.equal(R.resolveGraph({ style: "spectacular", depth: 40 }, null).depth, 40);
  assert.equal(R.resolveGraph({ style: "spectacular", depth: 40 }, { depth: 10 }).depth, 10);
  assert.equal(R.resolveGraph({ style: "spectacular", depth: 40 }, { depth: 500 }).depth, 40, "an out-of-range stored depth is ignored");
  assert.equal(R.resolveGraph({ style: "spectacular", depth: 0 }, null).depth, 0);
});

test("spectacular without motion keeps the static effects and drops camera and animation", () => {
  const r = R.resolveGraph({ style: "spectacular", motion: "off" }, null, { components: 30 });
  assert.deepEqual(effectsOn(r), ["cards", "fade", "floor", "glow", "panels"]);
  assert.equal(r.depth, 90);          // the resting tilt stays; only movement stops
});

test("a reader can leave out one effect of spectacular and keep the rest", () => {
  const r = R.resolveGraph({ style: "spectacular" }, { effects: { floor: false } });
  assert.ok(!r.effects.floor && r.effects.glow && r.effects.parallax && r.effects.lights);
});

test("the rules file knows nothing about the page: no document, window, storage or colours", () => {
  const src = fs.readFileSync(path.join(root, "viewer", "style-rules.cjs"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(src, /document\.|window\.|localStorage|sessionStorage|#[0-9a-fA-F]{3,8}\b|rgb\(|var\(--/);
});
