/**
 * The Notes list: the remarks the reader writes while walking the map, kept in the browser for this map. One box adds a note on what is
 * selected (or on the whole map); one button copies them all as a single text for an assistant (core/annotations.cjs), which changes the
 * map's file and rebuilds the page; the reader reloads and sees it, and clears the notes that were handled.
 * Reads the page's context (viewer/app.js) and draws into the list the rail opens (viewer/views/tabs.js).
 */
(() => {
"use strict";
const A = window.MapoApp;
const { M, h, store, S, appState, comp, reqs, qs, rks, decs, flows, commitsBySha, stepComp, kindOf, edgesFor, trunc } = A;
const AN = window.MapoAnnotations;

const KEY = `mapo-notes:${M.feature.id || M.feature.title}`;
// the text cannot say where the map is without the build's answer; an older page has none, and the usual place is the best guess
const SOURCE = M.source || { id: M.feature.id, featureFile: `.mapo/features/${M.feature.id}/feature.json`, dirFlag: "" };

/** @type {import("../../core/annotations.cjs").Note[]} */
let notes = AN.parseStored(store.get(KEY));
let draft = "";
/** @type {string | null} the note being edited, if any */
let editing = null;
let message = "";
/** @type {string | null} the text, when the browser would not put it on the clipboard: it is shown selected, to copy by hand */
let manual = null;
let wantFocus = false;
/** @type {HTMLElement | null} */
let onLabel = null;

function save() { store.set(KEY, JSON.stringify(notes)); }
function redraw() { A.views.tabs.render(); }

/** @returns {import("../../core/annotations.cjs").Target | null} what a new note would be about: what is open, or nothing */
const currentTarget = () => (S.sel ? { type: S.sel.type, id: S.sel.id } : null);
/** @param {import("../../core/annotations.cjs").Target | null} t */
const targetName = (t) => (t ? A.views.trail.labelOf({ type: t.type, id: t.id }) : "the whole map");

/**
 * What the map holds about a piece, in a few lines, for the assistant to find it and check a note against it; null when it is not there.
 * @param {import("../../core/annotations.cjs").Target} t
 * @returns {string | null}
 */
function describe(t) {
  if (kindOf(t.id) !== t.type) return null;
  if (t.type === "component") {
    const c = /** @type {ModelComponent} */ (comp.get(t.id));
    const e = edgesFor(t.id);
    const name = (/** @type {string} */ id) => `${id} (${(comp.get(id) || { name: id }).name})`;
    return [`${c.name}${c.kind ? `, a ${c.kind}` : ""}`, c.path ? `path: ${c.path}${c.symbol ? ` (${c.symbol})` : ""}` : "", `planned: ${c.planned || "?"}; in git: ${c.derived.actual}`,
      c.role ? `role: ${c.role}` : "", e.out.length ? `uses: ${e.out.map((x) => `${name(x.to)} [${x.type}]`).join(", ")}` : "", e.in.length ? `used by: ${e.in.map((x) => `${name(x.from)} [${x.type}]`).join(", ")}` : ""].filter(Boolean).join("\n");
  }
  if (t.type === "question") { const q = /** @type {import("../../types/data.js").Question} */ (qs.get(t.id)); return `${q.status || "open"}: ${q.text}`; }
  if (t.type === "risk") { const r = /** @type {import("../../types/data.js").Risk} */ (rks.get(t.id)); return `${r.severity || "low"} risk, ${r.status || "open"}: ${r.text}${r.mitigation ? `\nmitigation: ${r.mitigation}` : ""}`; }
  if (t.type === "requirement") return /** @type {import("../../types/data.js").Requirement} */ (reqs.get(t.id)).text;
  if (t.type === "decision") { const d = /** @type {import("../../types/data.js").Decision} */ (decs.get(t.id)); return `${d.text}${d.rationale ? `\nwhy: ${d.rationale}` : ""}`; }
  if (t.type === "flow") { const f = /** @type {import("../../types/data.js").Flow} */ (flows.get(t.id)); return `${f.title}${f.summary ? `\n${f.summary}` : ""}\nsteps: ${f.steps.map((s) => (comp.get(s.component) || { name: s.component }).name).join(" -> ")}`; }
  if (t.type === "commit") { const k = /** @type {import("../../types/data.js").FeatureCommit} */ (commitsBySha.get(t.id)); return `${k.short} ${k.subject}`; }
  if (t.type === "step") return `a step of flow ${t.id.split(".")[0]}, on component ${stepComp.get(t.id)}`;
  return null;
}

/** @param {import("../../core/annotations.cjs").Note[]} list @returns {string} */
const textFor = (list) => AN.buildPrompt({ title: M.feature.title, source: SOURCE, notes: list, describe });

/** Adds the note in the box, or saves the edit. */
function commit() {
  const text = draft.trim();
  if (!text) return;
  if (editing) {
    const n = notes.find((x) => x.id === editing);
    if (n) { n.text = text; delete n.copiedAt; }
  } else {
    const target = currentTarget();
    notes.push({ id: AN.newId(), target, label: target ? targetName(target) : "", text, createdAt: new Date().toISOString() });
  }
  draft = ""; editing = null; message = ""; manual = null; wantFocus = true;
  save(); redraw();
}

/** Puts the text on the clipboard; where the browser refuses, selects it for the reader to copy by hand. @param {string} text @returns {Promise<boolean>} whether it is on the clipboard */
async function toClipboard(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (_) { /* a page opened from disk may not be allowed: try the older way */ }
  const t = h("textarea", { style: "position:fixed;opacity:0", "aria-hidden": "true" });
  t.value = text;
  document.body.append(t);
  t.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch (_) { ok = false; }
  t.remove();
  return ok;
}

/** @param {boolean} all every note, or only the ones not copied yet */
async function copy(all) {
  const list = all ? notes : notes.filter((n) => !n.copiedAt);
  if (!list.length) return;
  const text = textFor(list);
  if (text.length > AN.MAX_CHARS) {
    message = `That is ${text.length.toLocaleString("en")} characters, more than ${AN.MAX_CHARS.toLocaleString("en")}: clear the notes that were handled, or delete some, and copy again.`;
    manual = null; redraw(); return;
  }
  const ok = await toClipboard(text);
  const now = new Date().toISOString();
  for (const n of list) n.copiedAt = now;
  save();
  manual = ok ? null : text;
  message = ok ? `Copied ${list.length} note${list.length === 1 ? "" : "s"}. Paste them into Claude; when it says it has rebuilt the map, reload this page.` : "The browser would not copy: the text is selected below. Press Ctrl+C.";
  redraw();
}

/** @param {number} n @param {string} one @param {string} many */
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** The list the rail opens. @returns {HTMLElement[]} */
function panel() {
  const fresh = notes.filter((n) => !n.copiedAt), copied = notes.length - fresh.length;
  const target = currentTarget();
  onLabel = h("span", { class: "on", text: targetName(target) });
  const box = h("textarea", { id: "note-box", rows: "3", placeholder: "What do you think about this? Ctrl+Enter adds it.", "aria-label": "Write a note",
    oninput: (ev) => { draft = ev.target.value; }, onkeydown: (ev) => { if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); commit(); } } });
  box.value = draft;
  /** @type {HTMLElement[]} */
  const out = [
    h("div", { class: "note", text: "Write down what you notice as you read. Copy them all to Claude: it changes the map's file and rebuilds the page. Then reload." }),
    h("div", { class: "notebox" },
      h("div", { class: "row" }, editing ? h("span", { class: "tag warn", text: "editing" }) : "On: ", editing ? "" : onLabel),
      box,
      h("div", { class: "row" },
        h("button", { class: "btn primary", onclick: commit, text: editing ? "Save" : "Add note" }),
        editing ? h("button", { class: "btn", onclick: () => { draft = ""; editing = null; redraw(); }, text: "Cancel" }) : null)),
    h("div", { class: "noteacts" },
      h("button", { class: "btn primary", id: "note-copy", disabled: !fresh.length, onclick: () => void copy(false),
        text: fresh.length ? `Copy ${count(fresh.length, "note", "notes")} for Claude` : "Nothing new to copy" }),
      copied ? h("button", { class: "btn", onclick: () => void copy(true), text: "Copy all again" }) : null,
      copied ? h("button", { class: "btn", id: "note-clear", onclick: () => { notes = notes.filter((n) => !n.copiedAt); save(); message = ""; manual = null; redraw(); }, text: `Clear ${count(copied, "copied note", "copied notes")}` }) : null),
  ];
  if (message) out.push(h("div", { class: "note notemsg", role: "status", text: message }));
  if (manual) {
    const t = h("textarea", { class: "notemanual", readonly: true, rows: "6", "aria-label": "The text to copy" });
    t.value = manual;
    out.push(t);
    queueMicrotask(() => { t.focus(); t.select(); });
  }
  out.push(h("div", { class: "sect", text: `Notes (${notes.length})` }));
  if (!notes.length) out.push(h("div", { class: "empty", text: "No notes yet. Select something and write one." }));
  for (const n of [...notes].reverse()) {
    const t = n.target;
    const gone = !!t && kindOf(t.id) !== t.type;
    out.push(h("div", { class: "card notecard", "data-note": n.id },
      h("div", { class: "row" },
        h("div", { class: "chiprow notetags" },
          t && !gone ? h("button", { class: "tag goes", title: "Go to it", onclick: () => A.actions.select(t.type, t.id), text: trunc(targetName(t), 36) })
            : h("span", { class: "tag", text: t ? `${trunc(n.label || t.id, 30)} (not in the map now)` : "whole map" }),
          n.copiedAt ? h("span", { class: "tag ok", text: "copied" }) : null),
        h("button", { class: "icon-btn", "aria-label": "Edit this note", title: "Edit", onclick: () => { editing = n.id; draft = n.text; wantFocus = true; redraw(); }, text: "✎" }),
        h("button", { class: "icon-btn", "aria-label": "Delete this note", title: "Delete", onclick: () => { notes = notes.filter((x) => x.id !== n.id); if (editing === n.id) { editing = null; draft = ""; } save(); redraw(); }, text: "✕" })),
      h("div", { class: "txt notetext", text: n.text })));
  }
  if (wantFocus) { wantFocus = false; queueMicrotask(() => { box.focus(); box.setSelectionRange(box.value.length, box.value.length); }); }
  return out;
}

/** Opens the list with the cursor in the box (the details card's button and the n key). */
function open() {
  appState.set({ tab: "notes", flyout: true });
  wantFocus = true;
  redraw();
}

// what the next note would be about follows the selection, without drawing the box again (the reader may be in the middle of a sentence)
appState.subscribe((changed) => { if (changed.includes("sel") && onLabel && onLabel.isConnected) onLabel.textContent = targetName(currentTarget()); });

A.views.notes = { panel, open, count: () => notes.length };
})();
