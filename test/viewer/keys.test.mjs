import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const K = require("../../viewer/keys.cjs");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

const press = (key, mods = {}) => ({ key, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, ...mods });

test("every row that has an action resolves to it, in the context it names", () => {
  for (const row of K.TABLE.filter((r) => r.action)) {
    const ev = press(row.match?.key, { shiftKey: !!row.match?.shift, altKey: !!row.match?.alt });
    const ctx = { flow: row.when && row.when.flow, overlay: row.when && row.when.overlay };
    assert.equal(K.resolve(ev, ctx), row.action, `${row.keys.join("+")} -> ${row.action}`);
  }
});

test("every action is handled by the viewer", () => {
  const src = fs.readFileSync(path.join(root, "viewer", "events.js"), "utf8");
  for (const a of K.ACTIONS) assert.ok(new RegExp(`\\b${a}\\s*[:(]`).test(src), `events.js has no handler for ${a}`);
});

test("every row has what the legend needs", () => {
  for (const row of K.TABLE) {
    assert.ok(Array.isArray(row.keys) && row.keys.length, "keys");
    assert.ok(row.label && row.where, "label and where");
    assert.ok([row.action, row.native, row.local].filter(Boolean).length === 1, "exactly one of action, native, local");
  }
});

test("the arrows mean flow steps while a flow is open and the trail otherwise", () => {
  assert.equal(K.resolve(press("ArrowRight"), { flow: true }), "stepNext");
  assert.equal(K.resolve(press("ArrowLeft"), { flow: true }), "stepPrev");
  assert.equal(K.resolve(press("ArrowRight"), { flow: false }), "forward");
  assert.equal(K.resolve(press("ArrowLeft"), {}), "back");
});

test("Backspace goes back, Shift+Backspace forward, and holding the key does not walk the trail", () => {
  assert.equal(K.resolve(press("Backspace"), {}), "back");
  assert.equal(K.resolve(press("Backspace", { shiftKey: true }), {}), "forward");
  assert.equal(K.resolve({ ...press("Backspace"), repeat: true }, {}), null);
});

test("Esc closes an open list or dialog first, and only then clears the selection", () => {
  assert.equal(K.resolve(press("Escape"), { overlay: true }), "closeOverlay");
  assert.equal(K.resolve(press("Escape"), { overlay: false }), "deselect");
  assert.equal(K.resolve(press("Escape"), {}), "deselect");
});

test("typing in a box or a dialog: nothing is taken, except Esc closing the overlay", () => {
  for (const key of ["Backspace", "ArrowLeft", "ArrowRight", "w", "/", "?", "Escape"]) assert.equal(K.resolve(press(key), { typing: true, flow: true }), null, key);
  assert.equal(K.resolve(press("Escape"), { typing: true, overlay: true }), "closeOverlay");
});

test("a focused splitter keeps its arrows (they no longer step the flow), but other keys still work", () => {
  assert.equal(K.resolve(press("ArrowRight"), { splitter: true, flow: true }), null);
  assert.equal(K.resolve(press("ArrowLeft"), { splitter: true }), null);
  assert.equal(K.resolve(press("w"), { splitter: true }), "wrap");
  assert.equal(K.resolve(press("Backspace"), { splitter: true }), "back");
});

test("letters: W in either case, / and ? ; not with Ctrl, Meta or Alt, and not when already handled", () => {
  assert.equal(K.resolve(press("w"), {}), "wrap");
  assert.equal(K.resolve(press("W", { shiftKey: true }), {}), "wrap");
  assert.equal(K.resolve(press("/"), {}), "search");
  assert.equal(K.resolve(press("?", { shiftKey: true }), {}), "help");
  assert.equal(K.resolve(press("w", { ctrlKey: true }), {}), null);
  assert.equal(K.resolve(press("w", { metaKey: true }), {}), null);
  assert.equal(K.resolve(press("w", { altKey: true }), {}), null);
  assert.equal(K.resolve({ ...press("w"), defaultPrevented: true }, {}), null);
});

test("Alt+arrows are the browser's: the page does not take them", () => {
  assert.equal(K.resolve(press("ArrowLeft", { altKey: true }), {}), null);
  assert.equal(K.resolve(press("ArrowRight", { altKey: true }), { flow: true }), null);
});

test("shifted arrows and unlisted keys do nothing", () => {
  assert.equal(K.resolve(press("ArrowRight", { shiftKey: true }), { flow: true }), null);
  assert.equal(K.resolve(press("x"), {}), null);
  assert.equal(K.resolve(press("Enter"), {}), null);
});

test("keys.cjs contains nothing that could break an inlined script", () => {
  const src = fs.readFileSync(path.join(root, "viewer", "keys.cjs"), "utf8");
  assert.ok(!/<\/script/i.test(src));
  assert.ok(!/<!--/.test(src));
});
