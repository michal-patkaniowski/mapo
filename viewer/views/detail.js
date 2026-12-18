/**
 * The details panel: what a reader sees about the thing selected - a component (overview, code, history), a commit, a question, a risk,
 * a requirement, a decision, a flow or a flow step - and the page's introduction when nothing is selected. Reads the page's context
 * (viewer/app.js) and draws; when it needs the page to move (select something, remember a step in the trail) it calls an action by name.
 */
(() => {
"use strict";
const A = window.MapoApp;
const { M, MDP, HL, BG, linkText, $, h, s, markIcon, markTag, fill, fmtDate, S, setState, comp, reqs, qs, rks, decs, flows, commitsBySha, kindOf, edgesFor, isBuilt, testState, affecting, coverage, kindGlyph, links, headSha, STATUS_LABEL, statusVar, dimCss } = A;
// the page moves through these; they are set by viewer/events.js after this file has run
/** @type {Actions["select"]} */
const select = (...a) => A.actions.select(...a);
/** @type {Actions["jump"]} */
const jump = (...a) => A.actions.jump(...a);
/** @type {Actions["record"]} */
const record = (...a) => A.actions.record(...a);
/** @type {Actions["detailHead"]} */
const detailHead = (...a) => A.actions.detailHead(...a);
/** @type {Actions["wrapNote"]} */
const wrapNote = (...a) => A.actions.wrapNote(...a);

/**
 * @param {string} id
 * @param {string} [cls]
 * @returns {HTMLButtonElement}
 */
function chip(id, cls) {
  const t = kindOf(id);
  const label = t === "step" ? id : id;
  return h("button", { class: `link ${cls || (t === "question" ? "q" : t === "risk" ? "r" : "")}`, title: t || "unknown", onclick: () => jump(id) }, label);
}
/**
 * @param {string[] | undefined} ids
 * @param {string} [cls]
 * @returns {HTMLElement}
 */
function chips(ids, cls) { return ids && ids.length ? h("div", { class: "chiprow" }, ids.map((i) => chip(i, cls))) : h("div", { class: "note", text: "none" }); }

// ───────────────────────── spec excerpts: markdown and code ─────────────────────────
/** @type {((code: string) => Kid | null) | null} what to draw for a piece of inline code instead of code, while a markdown text is built (see markdown) */
let codeHook = null;

/**
 * @param {import("../markdown.cjs").Inline[]} nodes
 * @param {boolean} [inLink] inside a link, where a ticket symbol is not made a second one
 * @returns {Kid[]}
 */
function inlineNodes(nodes, inLink) {
  return nodes.flatMap((n) => {
    if (n.t === "text") return inLink ? [n.v] : linkText(n.v);
    if (n.t === "code") return (codeHook && codeHook(n.v)) || h("code", { class: "md-ic", text: n.v });
    if (n.t === "b") return h("strong", {}, ...inlineNodes(n.c, inLink));
    if (n.t === "i") return h("em", {}, ...inlineNodes(n.c, inLink));
    if (n.t === "del") return h("del", {}, ...inlineNodes(n.c, inLink));
    if (n.t === "a") {
      const href = MDP.safeHref(n.href);
      return href ? h("a", { href, target: "_blank", rel: "noopener noreferrer" }, ...inlineNodes(n.c, true))
        : h("span", { class: "md-dead", title: `link not followed: ${n.href}` }, ...inlineNodes(n.c, true));
    }
    return null;
  });
}

/**
 * @param {string} text
 * @param {string} lang
 * @returns {HTMLElement}
 */
function codeBlock(text, lang) {
  const id = HL && lang ? HL.langOf("x." + lang) : null;
  const lines = text.split("\n");
  const toks = id ? HL.highlight(lines, id) : null;
  return h("pre", { class: "md-code" }, ...lines.flatMap((l, i) => [...(toks && toks[i].length ? spans(toks[i]) : [l]), i < lines.length - 1 ? "\n" : ""]));
}

/**
 * @param {import("../markdown.cjs").Block[]} blocks
 * @returns {Kid[]}
 */
function blockNodes(blocks) {
  return blocks.map((b) => {
    switch (b.t) {
      case "h": return h("div", { class: `md-h md-h${b.level}`, role: "heading", "aria-level": String(Math.min(6, b.level + 2)) }, ...inlineNodes(b.c));
      case "p": return h("p", {}, ...inlineNodes(b.c));
      case "code": return codeBlock(b.text, b.lang);
      case "hr": return h("hr");
      case "quote": return h("blockquote", {}, ...blockNodes(b.c));
      case "ul": case "ol":
        return h(b.t, {}, ...b.items.map((it) => h("li", { class: it.checked === null ? null : "task" },
          it.checked === null ? null : h("input", { type: "checkbox", disabled: true, checked: it.checked, "aria-label": it.checked ? "done" : "open" }), ...blockNodes(it.c))));
      case "table": return h("table", { class: "md-table" }, h("thead", {}, h("tr", {}, ...b.head.map((c) => h("th", {}, ...inlineNodes(c))))),
        h("tbody", {}, ...b.rows.map((r) => h("tr", {}, ...r.map((c) => h("td", {}, ...inlineNodes(c)))))));
      default: return null;
    }
  });
}

/**
 * A spec excerpt: markdown files are formatted, source files highlighted, anything else shown as it is.
 * @param {import("../../types/data.js").RefResolution} r
 * @returns {HTMLElement[]}
 */
function excerptContent(r) {
  const ext = ((r.file || r.doc || "").match(/\.([A-Za-z0-9]+)$/) || [])[1] || "";
  const tail = r.truncated ? [h("div", { class: "note", text: "…" })] : [];
  if (MDP && /^(md|markdown|mdx)$/i.test(ext)) return [h("div", { class: "md" }, ...blockNodes(MDP.parse(r.excerpt))), ...tail];
  if (HL && HL.langOf(r.file || r.doc)) return [codeBlock(r.excerpt || "", ext), ...tail];
  return [h("pre", { class: "md-raw", text: r.excerpt }), ...tail];
}

/**
 * @param {import("../../types/data.js").RefResolution} r
 * @returns {HTMLElement}
 */
function excerptView(r) {
  const body = h("div", { class: `excerpt rendered${r.stale ? " stale" : ""}` });
  let raw = false;
  const show = () => body.replaceChildren(...(raw ? [h("pre", { class: "md-raw", text: r.excerpt + (r.truncated ? "\n…" : "") })] : excerptContent(r)));
  const btn = h("button", { class: "link md-toggle", title: "Switch between formatted and raw text", onclick: () => { raw = !raw; btn.textContent = raw ? "formatted" : "raw"; show(); } }, "raw");
  show();
  return h("div", {}, h("div", { class: "md-bar" }, btn), body);
}

/**
 * @param {string} ownerKey
 * @param {import("../../types/data.js").Ref[] | undefined} refs
 * @param {boolean} openFirst
 * @returns {HTMLElement[] | null}
 */
function refBlocks(ownerKey, refs, openFirst) {
  if (!refs || !refs.length) return null;
  return refs.map((_, i) => {
    const r = (M.derived.refs || {})[`${ownerKey}#${i}`];
    if (!r) return h("div", { class: "note", text: `${refs[i].doc} — run "mapo refresh" to resolve` });
    const loc = r.line ? `${r.file}:${r.line}` : r.file;
    const url = !r.external && links.blob && headSha ? fill(links.blob, { sha: headSha, path: r.file, line: r.line || 1 }) : null;
    const tags = [r.stale && h("span", { class: "tag warn", text: "changed since pinned" }), r.status === "fallback" && h("span", { class: "tag warn", text: `matched by ${r.how}` }), r.status === "broken" && h("span", { class: "tag bad", text: r.reason || "broken" })];
    return h("details", { open: openFirst && i === 0 }, h("summary", {}, r.label || r.doc, " ", tags),
      h("div", { class: "note" }, url ? h("a", { href: url, target: "_blank", rel: "noopener", text: loc }) : loc),
      r.excerpt ? excerptView(r) : null);
  });
}

// the chips under a component's name: what git shows against what the design said, how much of it the feature wrote, whether it has a test
/** @type {Record<string, string>} */
const TONE_COLOR = { q: "var(--q)", warn: "var(--warn)", risk: "var(--risk)", muted: "var(--muted)" };
/**
 * @param {ModelComponent} c
 * @returns {HTMLElement}
 */
function statusChip(c) {
  const st = BG.statusLine({ planned: c.planned, actual: c.derived.actual, drift: c.drift, deferred: c.deferred });
  const color = st.tone === "plan" ? statusVar(c.derived.actual) : TONE_COLOR[st.tone];
  return h("span", { class: "tag status", style: `color:${color};border-color:${color}`, title: st.detail }, BG.driftMark(c.drift || "") ? markIcon(c.drift || "", 12) : null, st.text);
}
/**
 * @param {ModelComponent} c
 * @returns {HTMLElement | null}
 */
function sizeChip(c) {
  if (!isBuilt(c)) return null;
  const size = BG.sizeOf(BG.changeLines(c.derived));
  if (!size.level) return null;
  return h("span", { class: "tag size", title: `The feature wrote about ${size.lines} line${size.lines === 1 ? "" : "s"} here` },
    h("span", { class: "dots", "aria-hidden": "true", text: "●".repeat(size.level) + "○".repeat(3 - size.level) }), ` ${size.word} change`);
}
/**
 * @param {ModelComponent} c
 * @returns {HTMLElement | null}
 */
function testChip(c) {
  const t = testState.get(c.id);
  if (!t) return null;
  return t.state === "covered"
    ? h("span", { class: "tag ok", title: `Linked tests for ${t.covered.join(", ")}` }, markIcon("tested", 12), "has a linked test")
    : h("span", { class: "tag warn", title: `No linked test for ${t.uncovered.join(", ")}` }, markIcon("untested", 12), "no linked test");
}

/**

 * Makes a chip in the card's header go where it says: to the one thing it counts when it counts one (a single open question opens that question), else to the
 * part of the card that lists them (the Overview tab, scrolled to the section, which is lit for a moment).
 * @param {HTMLElement} chipEl
 * @param {string} sectionId
 * @param {string} label what it goes to, for the reader of a screen
 * @param {{ type: string, id: string } | null} [only] the one thing the chip counts, when it counts one
 * @returns {HTMLElement}
 */
function goesTo(chipEl, sectionId, label, only = null) {
  const go = () => {
    if (only) { select(only.type, only.id); return; }
    if (S.dtab !== "overview") { setState({ dtab: "overview" }); record(); renderDetail(); }
    const el = document.getElementById(sectionId);
    if (!el) return;
    el.scrollIntoView({ block: "start", behavior: "smooth" });
    for (const x of [el, el.nextElementSibling]) if (x) { x.classList.remove("flash"); void /** @type {HTMLElement} */ (x).offsetWidth; x.classList.add("flash"); }
  };
  chipEl.classList.add("goes");
  chipEl.setAttribute("role", "button");
  chipEl.tabIndex = 0;
  chipEl.title = `${chipEl.title ? chipEl.title + "\n" : ""}Go to ${label}`;
  chipEl.addEventListener("click", go);
  chipEl.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); ev.stopPropagation(); go(); } });
  return chipEl;
}

/**
 * What is said about the shape of the map at this component: one chip for each piece of advice (merge, split, move), with its reason in the title.
 * @param {ModelComponent} c
 * @returns {HTMLElement[]}
 */
function adviceChips(c) {
  return (c.structure || []).filter((a) => a.action !== "keep").map((a) => goesTo(h("span", { class: "tag warn", title: a.why }, markIcon(a.action, 12), (BG.markOf(a.action) || { label: a.action }).label), "sec-shape", "the shape of the map"));
}

/**
 * The advice on the shape, in words: what should change, with which tiles, why, and whether the author said so or mapo found it from the edges.
 * @param {ModelComponent} c
 * @returns {Kid[]}
 */
function adviceBlock(c) {
  const list = c.structure || [];
  if (!list.length) return [];
  return [h("h3", { id: "sec-shape", text: "Shape of the map" }), ...list.map((a) => h("div", { class: "advice" },
    h("div", { class: "chiprow" }, markTag(a.action === "keep" ? "resolved" : a.action, "warn", a.action === "keep" ? "kept as it is, on purpose" : (BG.markOf(a.action) || { label: a.action }).label), ...a.with.map((i) => chip(i)),
      a.to ? h("span", { class: "tag", text: `to lane ${(M.groups.find((g) => g.id === a.to) || { label: a.to }).label}` }) : null),
    h("p", { class: "note", text: `${a.why || "No reason given."} (${a.source === "derived" ? "found by mapo from the edges" : "said by the author of the map"})` })))];
}

/**
 * The header of a component's card, drawn like its box on the chart: the status stripe, the name and the line under it ("kind · status"),
 * a larger description, and the marks (status against the design, size, tests, what is open on it).
 * @param {ModelComponent} c
 * @param {number} openQuestions
 * @param {number} openRisks
 * @returns {HTMLElement}
 */
function compHeader(c, openQuestions, openRisks) {
  const actual = c.derived.actual;
  return h("header", { class: "chead", style: `--stripe:${statusVar(actual)}` },
    h("div", { class: "ctitle" }, h("span", { class: "kglyph", title: c.kind || "component", "aria-hidden": "true", text: kindGlyph.get(c.kind) || "•" }), h("h2", { text: c.name })),
    h("div", { class: "csub", text: `${c.kind || "component"} · ${STATUS_LABEL[actual] || actual}` }),
    c.role ? h("p", { class: "lede", text: c.role }) : null,
    h("div", { class: "chiprow" }, statusChip(c), sizeChip(c), testChip(c), ...adviceChips(c),
      openQuestions ? goesTo(markTag("question", "open", `${openQuestions} open question${openQuestions === 1 ? "" : "s"}`), "sec-open", openQuestions === 1 ? "this question" : "the open questions and risks", openQuestions === 1 ? { type: "question", id: A.openQ(c.id)[0].id } : null) : null,
      openRisks ? goesTo(markTag("risk", "high", `${openRisks} open risk${openRisks === 1 ? "" : "s"}`), "sec-open", openRisks === 1 ? "this risk" : "the open questions and risks", openRisks === 1 ? { type: "risk", id: A.openR(c.id)[0].id } : null) : null),
    c.path ? null : h("p", { class: "note", text: "No code yet: this is a planned component." }),
    c.note ? h("p", { class: "note", text: c.note }) : null);
}

/**
 * Where a component is in the code, and how much the feature touched: the line above the code and above the history, with the link to the
 * file at the commit the page was made from.
 * @param {ModelComponent} c
 * @returns {HTMLElement}
 */
function locBlock(c) {
  const d = c.derived;
  const codeUrl = c.path && links.blob && headSha ? fill(links.blob, { sha: headSha, path: c.path, line: (d.region && d.region.start) || 1 }) : null;
  const loc = `${c.path}${d.region ? `:${d.region.start}-${d.region.end}` : ""}`;
  return h("div", { class: "loc" },
    h("div", { class: "path" }, h("span", { class: "kindword", text: `${c.kind || "component"} · ` }), codeUrl ? h("a", { href: codeUrl, target: "_blank", rel: "noopener", text: loc }) : loc),
    d.add != null && d.exists ? h("dl", { class: "kv" }, h("dt", { text: "In feature" }), h("dd", { text: `+${d.add} / −${d.del} lines (file), ${(d.featureCommits || []).length} commit(s)` })) :
      (d.featureCommits ? h("dl", { class: "kv" }, h("dt", { text: "In feature" }), h("dd", { text: `${d.featureCommits.length} commit(s) touching this ${d.region ? "region" : "file"}` })) : null));
}

/**
 * @param {ModelComponent} c
 * @returns {{ head: Kid[], body: Kid[] }}
 */
function componentOverview(c) {
  const d = c.derived;
  const e = edgesFor(c.id);
  /** @param {import("../../types/data.js").ModelEdge[]} list @param {"out" | "in"} dir */
  const edgeLines = (list, dir) => list.filter((x) => comp.has(dir === "out" ? x.to : x.from)).map((x) => {
    const other = dir === "out" ? x.to : x.from;
    return h("div", { class: "edgeline" }, dir === "in" ? chip(other) : null,
      h("span", { class: "edgetype", style: `background:${dimCss(x.dimension)}`, text: `${dir === "in" ? "→ " : ""}${x.type}${dir === "out" ? " →" : ""}` }),
      dir === "out" ? chip(other) : null, x.note ? h("span", { class: "note", text: x.note }) : null);
  });
  const reqSat = M.requirements.filter((r) => (r.satisfiedBy || []).includes(c.id)).map((r) => r.id);
  const reqVer = M.requirements.filter((r) => (r.verifiedBy || []).includes(c.id)).map((r) => r.id);
  const inFlows = M.flows.filter((f) => f.steps.some((st) => st.component === c.id)).map((f) => f.id);
  const qsHere = affecting(M.questions, c.id), rsHere = affecting(M.risks, c.id);
  const mitigates = M.risks.filter((r) => (r.mitigatedBy || []).includes(c.id)).map((r) => r.id);

  // the header is the chart's box made large: its stripe, its name, the line under it, then what it is for and its marks
  const head = [compHeader(c, A.openQ(c.id).length, A.openR(c.id).length)];
  const body = [
    adviceBlock(c),
    h("h3", { text: "Spec" }), refBlocks(c.id, c.refs, true) || h("div", { class: "note", text: "No spec reference." }),
    h("h3", { text: "Requirements" }),
    h("dl", { class: "kv" }, h("dt", { text: "implements" }), h("dd", {}, chips(reqSat)), h("dt", { text: "verifies" }), h("dd", {}, chips(reqVer))),
    h("h3", { id: "sec-open", text: `Open questions & risks (${qsHere.length + rsHere.length})` }),
    h("div", { class: "chiprow" }, qsHere.map((q) => chip(q.id, "q")), [...new Set([...rsHere.map((r) => r.id), ...mitigates])].map((r) => chip(r, "r"))),
    inFlows.length ? [h("h3", { text: "Appears in flows" }), chips(inFlows)] : null,
    h("h3", { text: "Relationships" }),
    h("div", {}, edgeLines(e.out, "out"), edgeLines(e.in, "in"), (!e.out.length && !e.in.length) ? h("div", { class: "note", text: "none recorded" }) : null),
  ];
  return { head, body };
}

/**
 * @param {ModelComponent} c
 * @returns {Kid[]}
 */
function detailComponent(c) {
  const { head, body } = componentOverview(c);
  if (!c.path) return [...head, ...body];
  const d = c.derived;
  const bar = h("div", { class: "dtabs", role: "tablist" }, [["overview", "Overview"], ["code", "Code"], ["history", `History (${d.historyTotal ?? 0})`]].map(([id, label]) =>
    h("button", { role: "tab", "aria-selected": String(S.dtab === id), onclick: () => { setState({ dtab: id }); record(); renderDetail(); } }, label)));
  return [...head, bar, ...(S.dtab === "code" ? [locBlock(c), ...codeView(c)] : S.dtab === "history" ? [locBlock(c), ...historyView(c)] : body)];
}

// ───────────────────────── diffs, code, commits ─────────────────────────
/**
 * @param {boolean | null | undefined} pushed
 * @returns {HTMLElement | null}
 */
const localTag = (pushed) => (pushed === false ? h("span", { class: "tag warn", title: "Not reachable from any remote-tracking branch", text: "local only" }) : null);

/**
 * Token arrays -> span nodes (plain text stays a text node).
 * @param {import("../highlight.cjs").Token[]} tokens
 * @returns {Kid[]}
 */
const spans = (tokens) => tokens.map(([t, s]) => (t ? h("span", { class: `tk-${t}`, text: s }) : s));

/**
 * Unified diff text, coloured by line kind. With a path of a known language the code part of each line is
 * also syntax highlighted; old and new side keep separate tokenizer state so a removed line cannot
 * leave the added lines inside a comment.
 * @param {string | undefined} text
 * @param {number | undefined} omitted
 * @param {string | undefined} path
 * @returns {HTMLElement}
 */
function diffView(text, omitted, path) {
  if (!text) return h("div", { class: "note", text: "No diff available." });
  const box = h("div", { class: "diff", role: "region", "aria-label": "diff" });
  const lang = HL && path ? HL.langOf(path) : null;
  let stOld = HL.createState(), stNew = HL.createState(); // used only when the language is known

  for (const line of text.split("\n")) {
    const kind = line.startsWith("@@") ? "hunk" : line.startsWith("+") ? "add" : line.startsWith("-") ? "del" : "ctx";
    if (kind === "hunk") { if (lang) { stOld = HL.createState(); stNew = HL.createState(); } box.append(h("div", { class: "dl hunk", text: line })); continue; }
    if (!lang || line.startsWith("\\")) { box.append(h("div", { class: `dl ${kind}`, text: line || " " })); continue; }
    const code = line.slice(1);
    /** @type {import("../highlight.cjs").Token[]} */
    let toks;
    if (kind === "add") toks = HL.tokenizeLine(code, lang, stNew);
    else if (kind === "del") toks = HL.tokenizeLine(code, lang, stOld);
    else { toks = HL.tokenizeLine(code, lang, stNew); HL.tokenizeLine(code, lang, stOld); }
    box.append(h("div", { class: `dl ${kind}` }, line.slice(0, 1) || " ", ...spans(toks)));
  }
  if (omitted) box.append(h("div", { class: "dl more", text: `… ${omitted} more line(s) not embedded (raise maxDiffLinesPerFile / maxHistoryDiffLines in config.json)` }));
  return box;
}

/**
 * @param {string | undefined} p
 * @returns {boolean}
 */
const isMarkdownPath = (p) => /\.(md|markdown|mdx)$/i.test(p || "");

/**
 * A markdown file as a document; blocks containing lines last changed by the feature get the accent bar (opens the newest such commit).
 * @param {ModelComponent} c
 * @param {import("../../types/data.js").DerivedSource} src
 * @returns {HTMLElement}
 */
function markdownCode(c, src) {
  const blame = src.blame || [];
  const wrap = h("div", { class: "md mdview", role: "region", "aria-label": "formatted document" });
  for (const b of MDP.parse(src.lines.join("\n"))) {
    /** @type {import("../../types/data.js").ShaInfo | null} */
    let newest = null;
    for (let i = b.line ?? 0; i < (b.end ?? 0); i++) {
      const sh = blame.length ? src.shas[blame[i]] : null;
      if (sh && sh.inFeature && (!newest || sh.date > newest.date)) newest = sh;
    }
    const mark = newest
      ? h("button", { class: "mark feat", title: `${newest.short} ${newest.subject}\n${fmtDate(newest.date)} · ${newest.author}`, "aria-label": `Changed by ${newest.short}: ${newest.subject}`, onclick: () => select("commit", newest.sha, { comp: c.id }) })
      : h("span", { class: "mark" });
    wrap.append(h("div", { class: `mdb${newest ? " feat" : ""}` }, mark, h("div", { class: "mdb-body" }, ...blockNodes([b]))));
  }
  return wrap;
}

/**
 * @param {ModelComponent} c
 * @returns {Kid[]}
 */
function codeView(c) {
  const src = c.derived.source;
  if (!src) return [h("div", { class: "note", text: c.path ? "No source embedded — run \"mapo refresh\"." : "No code yet — this is a planned component." })];
  const canFormat = !!MDP && isMarkdownPath(c.path);
  if (canFormat && !S.mdSource) {
    const toggle = h("button", { class: "link md-toggle", title: "Switch between the formatted document and the line-by-line source", onclick: () => { setState({ mdSource: true }); renderDetail(); } }, "source");
    return [
      h("div", { class: "note", text: `${c.path} · lines ${src.start}–${src.shown}${src.truncated ? ` of ${src.start + src.total - 1} (cut: maxSourceLines)` : ""} · at ${(headSha || "").slice(0, 8)}` }),
      (src.blame || []).length ? h("div", { class: "note" }, h("span", { class: "legend-mark" }), " blocks changed by this feature's commits (click to open the commit)") : null,
      h("div", { class: "md-bar" }, toggle),
      markdownCode(c, src),
    ];
  }
  const blame = src.blame || [];
  const wrap = h("div", { class: "code", role: "region", "aria-label": "source" });
  const lang = HL ? HL.langOf(c.path) : null;
  const toks = lang ? HL.highlight(src.lines, lang) : null;
  src.lines.forEach((text, i) => {
    const sh = blame.length ? src.shas[blame[i]] : null;
    const feat = !!(sh && sh.inFeature);
    const mark = feat
      ? h("button", { class: "mark feat", title: `${sh.short} ${sh.subject}\n${fmtDate(sh.date)} · ${sh.author}`, "aria-label": `Changed by ${sh.short}: ${sh.subject}`, onclick: () => select("commit", sh.sha, { comp: c.id }) })
      : h("span", { class: "mark", title: sh ? `${sh.short} ${sh.subject}\n${fmtDate(sh.date)} · ${sh.author}` : "" });
    wrap.append(h("div", { class: `cl${feat ? " feat" : ""}` }, h("span", { class: "ln", text: String(src.start + i) }), mark, h("span", { class: "tx" }, ...(toks && toks[i].length ? spans(toks[i]) : [text || " "]))));
  });

  /** @type {Map<number, number>} */
  const counts = new Map();
  blame.forEach((i) => counts.set(i, (counts.get(i) || 0) + 1));
  const rows = [...counts.entries()].sort((a, b) => (Number(src.shas[b[0]].inFeature) - Number(src.shas[a[0]].inFeature)) || b[1] - a[1]).slice(0, 8).map(([i, n]) => {
    const sh = src.shas[i];
    return h("div", { class: "edgeline" },
      h("button", { class: "link", onclick: () => (commitsBySha.has(sh.sha) ? select("commit", sh.sha, { comp: c.id }) : null), disabled: !commitsBySha.has(sh.sha) }, sh.short),
      h("span", { text: `${n} line(s) · ${sh.subject}` }), sh.inFeature ? h("span", { class: "tag ok", text: "this feature" }) : null, localTag(sh.pushed));
  });
  return [
    h("div", { class: "note", text: `${c.path} · lines ${src.start}–${src.shown}${src.truncated ? ` of ${src.start + src.total - 1} (cut: maxSourceLines)` : ""} · at ${(headSha || "").slice(0, 8)}` }),
    blame.length ? h("div", { class: "note" }, h("span", { class: "legend-mark" }), " lines last changed by this feature's commits (click to open the commit)") : null,
    canFormat ? h("div", { class: "md-bar" }, h("button", { class: "link md-toggle", title: "Switch between the formatted document and the line-by-line source", onclick: () => { setState({ mdSource: false }); renderDetail(); } }, "formatted")) : null,
    wrap,
    rows.length ? [h("h3", { text: "Who last changed these lines" }), ...rows] : null,
  ];
}

/**
 * @param {ModelComponent} c
 * @returns {Kid[]}
 */
function historyView(c) {
  const hist = c.derived.history || [];
  if (!hist.length) return [h("div", { class: "note", text: c.path ? "No history found." : "No code yet." })];
  const scope = c.derived.region ? `the diff shows only lines ${c.derived.region.start}–${c.derived.region.end} as they are at head` : "the diff shows this file only";
  const items = hist.map((k) => {
    const known = commitsBySha.get(k.sha);
    const note = known && known.note;
    return h("details", { class: `hist${k.inFeature ? "" : " other"}` },
      h("summary", {}, h("span", { class: "sha", text: k.short }), " ", k.subject, " ", k.inFeature ? h("span", { class: "tag ok", text: "this feature" }) : null, " ", localTag(k.pushed)),
      h("div", { class: "note", text: `${fmtDate(k.date)} · ${k.author}${note ? ` · ${note}` : ""}` }),
      commitsBySha.has(k.sha) ? h("button", { class: "link", onclick: () => select("commit", k.sha, { comp: c.id }) }, "open the whole commit") : null,
      diffView(k.diff, k.diffOmitted, c.path));
  });
  const total = c.derived.historyTotal ?? 0;
  const more = total > hist.length ? h("div", { class: "note", text: `…and ${total - hist.length} older commit(s) not embedded` }) : null;
  return [h("div", { class: "note", text: `Newest first; ${scope}.` }), ...items, more];
}

/**
 * @param {string} sha
 * @returns {Kid[]}
 */
function detailCommit(sha) {
  const k = commitsBySha.get(sha);
  if (!k) return [h("div", { class: "note", text: "Commit not embedded." })];
  const url = links.commit ? fill(links.commit, { sha: k.sha }) : null;
  const touched = M.components.filter((c) => (c.derived.featureCommits || []).includes(sha)).map((c) => c.id);
  const files = (k.patch || []).map((f) => h("details", { class: "hist", open: (k.patch || []).length <= 3 },
    h("summary", {}, h("span", { class: `tag ${f.status === "A" ? "ok" : f.status === "D" ? "bad" : ""}`, text: f.status }), " ", h("span", { class: "mono", text: f.path }), " ", h("span", { class: "note", text: `+${f.add} −${f.del}` })),
    f.ignored ? h("div", { class: "note", text: "Diff left out: path matches the ignore list in config.json." }) : diffView(f.diff, f.omitted, f.path),
    chipsRow(M.components.filter((c) => c.path === f.path).map((c) => c.id))));
  return [
    h("h2", {}, ...linkText(k.subject)),
    h("div", { class: "chiprow" }, h("span", { class: "tag", text: k.short }), h("span", { class: "tag", text: fmtDate(k.date) }), h("span", { class: "tag", text: k.author }),
      h("span", { class: "tag ok", text: "this feature" }), localTag(k.pushed), k.pushed === true ? h("span", { class: "tag", text: "pushed" }) : null),
    url ? h("p", { class: "note" }, h("a", { href: url, target: "_blank", rel: "noopener", text: "open on the hosting service" })) : null,
    k.note ? h("p", { class: "lede", text: k.note }) : null,
    k.body ? h("div", { class: "excerpt" }, ...linkText(k.body)) : null,
    h("h3", { text: `Files (${(k.patch || []).length})` }), ...files,
    h("h3", { text: "Components touched" }), chipsRow(touched),
  ];
}
/**
 * @param {string[]} ids
 * @returns {HTMLElement}
 */
function chipsRow(ids) { return ids.length ? h("div", { class: "chiprow" }, ids.map((i) => chip(i))) : h("div", { class: "note", text: "none mapped" }); }

/**
 * @param {string} title
 * @param {Kid} tags
 * @param {string | undefined} text
 * @returns {Kid[]}
 */
function entityHead(title, tags, text, tone = "var(--muted)") {
  return [h("header", { class: "chead", style: `--stripe:${tone}` }, h("div", { class: "ctitle" }, h("h2", { text: title })), h("p", { class: "lede", text }), h("div", { class: "chiprow" }, tags))];
}

/**
 * @param {import("../../types/data.js").Question} q
 * @returns {Kid[]}
 */
function detailQuestion(q) {
  const dec = q.resolvedBy && decs.get(q.resolvedBy);
  return [
    ...entityHead(q.id, [markTag("question", "question", "question"), markTag(q.status === "resolved" ? "resolved" : q.status === "deferred" ? "deferred" : "question", q.status || "open", q.status || "open"), q.owner && h("span", { class: "tag", text: `owner: ${q.owner}` })], q.text, "var(--q)"),
    h("h3", { text: "Concerns" }), chips(q.affects),
    dec ? [h("h3", { text: "Resolved by" }), chips([dec.id]), h("p", { class: "note", text: dec.rationale || "" })] : null,
    h("h3", { text: "Spec" }), refBlocks(q.id, q.refs, true) || h("div", { class: "note", text: "No spec reference." }),
  ];
}
/**
 * @param {import("../../types/data.js").Risk} r
 * @returns {Kid[]}
 */
function detailRisk(r) {
  return [
    ...entityHead(r.id, [markTag("risk", r.severity || "low", r.severity || "low"), h("span", { class: `tag ${r.status || "open"}`, text: r.status || "open" })], r.text, "var(--risk)"),
    r.mitigation ? [h("h3", { text: "Mitigation" }), h("p", { text: r.mitigation })] : null,
    h("h3", { text: "Concerns" }), chips(r.affects),
    (r.mitigatedBy || []).length ? [h("h3", { text: "Mitigated by" }), chips(r.mitigatedBy)] : null,
    h("h3", { text: "Spec" }), refBlocks(r.id, r.refs, true) || h("div", { class: "note", text: "No spec reference." }),
  ];
}
/**
 * @param {import("../../types/data.js").Requirement} r
 * @returns {Kid[]}
 */
function detailRequirement(r) {
  const cv = coverage(r);
  return [
    ...entityHead(r.id, [h("span", { class: `tag ${cv.cls}`, text: cv.label })], r.text),
    h("h3", { text: "Implemented by" }), chips(r.satisfiedBy), h("h3", { text: "Verified by" }), chips(r.verifiedBy),
    h("h3", { text: "Spec text" }), refBlocks(r.id, r.refs, true) || h("div", { class: "note", text: "No spec reference." }),
  ];
}
/**
 * @param {import("../../types/data.js").Decision} d
 * @returns {Kid[]}
 */
function detailDecision(d) {
  return [
    ...entityHead(d.id, [h("span", { class: "tag", text: "decision" }), d.date && h("span", { class: "tag", text: d.date })], d.text),
    h("h3", { text: "Why" }), h("p", { text: d.rationale || "—" }),
    (d.resolves || []).length ? [h("h3", { text: "Settles" }), chips(d.resolves)] : null,
    h("h3", { text: "Source" }), refBlocks(d.id, d.refs, true) || h("div", { class: "note", text: "No reference." }),
  ];
}
/**
 * @param {import("../../types/data.js").Flow} f
 * @param {number} stepIdx
 * @returns {Kid[]}
 */
function detailFlow(f, stepIdx) {
  return [h("h2", { text: f.title }), f.summary ? h("p", { class: "lede", text: f.summary }) : null, ...flowSteps(f, stepIdx)];
}
/**
 * The steps of a flow as a list, the one the walk is at marked.
 * @param {import("../../types/data.js").Flow} f
 * @param {number} stepIdx  -1 when the walk has not begun
 * @returns {Kid[]}
 */
function flowSteps(f, stepIdx) {
  /** @type {Kid[]} */
  const out = [h("h3", { text: "Steps" })];
  f.steps.forEach((st, i) => {
    const key = `${f.id}.${st.id}`;
    out.push(h("button", { class: "card", "aria-current": String(i === stepIdx), onclick: () => select("step", key) },
      h("div", { class: "row" }, h("span", { class: "id", text: `${i + 1}. ${comp.get(st.component)?.name || st.component}` }), st.data && h("span", { class: "tag", text: st.data })),
      h("div", { class: "txt", text: st.label })));
  });
  return out;
}

function renderDetail() {
  const el = $("#detail");
  const cur = S.sel;
  /** @type {Kid[]} */
  let kids = [];
  if (!cur) { setState({ menu: false }); el.replaceChildren(); return; }      // nothing selected: no card (How to read this is the help dialog)
  else if (cur.type === "component") kids = detailComponent(/** @type {ModelComponent} */ (comp.get(cur.id))); // the selection names something that is in the model
  else if (cur.type === "question") kids = detailQuestion(/** @type {import("../../types/data.js").Question} */ (qs.get(cur.id)));
  else if (cur.type === "risk") kids = detailRisk(/** @type {import("../../types/data.js").Risk} */ (rks.get(cur.id)));
  else if (cur.type === "requirement") kids = detailRequirement(/** @type {import("../../types/data.js").Requirement} */ (reqs.get(cur.id)));
  else if (cur.type === "decision") kids = detailDecision(/** @type {import("../../types/data.js").Decision} */ (decs.get(cur.id)));
  else if (cur.type === "flow") kids = detailFlow(/** @type {import("../../types/data.js").Flow} */ (flows.get(cur.id)), -1);
  else if (cur.type === "commit") kids = detailCommit(cur.id);
  else if (cur.type === "step") {
    const f = /** @type {import("../../types/data.js").Flow} */ (flows.get(/** @type {string} */ (S.flow))), st = f.steps[S.step];
    kids = [...flowSteps(f, S.step),
      ...(st.refs && st.refs.length ? [h("h3", { text: "Spec" }), refBlocks(`${f.id}.${st.id}`, st.refs, true)] : []), h("hr"), ...detailComponent(/** @type {ModelComponent} */ (comp.get(st.component)))];
  }
  setState({ menu: false });
  const head = detailHead();
  const walk = cur.type === "flow" || cur.type === "step" ? A.views.flowbar.bar() : null;      // the controls of a flow are in the card's header, above its steps
  if (walk) head.append(walk);
  kids.unshift(head);
  el.classList.toggle("wrap", S.wrap);
  el.replaceChildren(.../** @type {(Node | string)[]} */ (kids.flat(2).filter(Boolean)));
  el.scrollTop = 0;
  const here = el.querySelector('.card[aria-current="true"]');
  if (here) here.scrollIntoView({ block: "nearest" });                     // a long flow: the step the walk is at is in view
  wrapNote();
}

function intro() {
  const by = M.counts.byActual;
  const before = A.views.graph.direction === "vertical" ? "to the left of" : "above";       // where a caller stands: a lane is a row, or a column
  const unplanned = (M.counts.byDrift.unplanned || 0) + (M.counts.byDrift["unplanned-change"] || 0);
  /** @param {Kid} mark @param {number | null} n @param {string} text */
  const row = (mark, n, text) => h("li", {}, mark, h("b", { text: n == null ? "" : n }), " ", text);
  /** @param {string} color */
  const dot = (color) => h("span", { class: "dot", style: `background:${color}` });
  /** @param {number} w @param {number} h2 @param {...Kid} kids */
  const svgIn = (w, h2, ...kids) => { const el = s("svg", { width: w, height: h2, viewBox: `0 0 ${w} ${h2}`, "aria-hidden": "true" }); el.append(.../** @type {Node[]} */ (kids)); return el; };
  const dots = svgIn(30, 10, ...[0, 1, 2].map((i) => s("g", { class: "sz" }, s("circle", { class: i < 2 ? "on" : "", cx: 4 + i * 9, cy: 5, r: 2.8 }))));
  const mismatched = (M.counts.byDrift["status-mismatch"] || 0) + (M.counts.byDrift["not-changed"] || 0);
  return h("div", { class: "hint" },
    h("h2", { text: "How to read this" }),
    h("p", { text: M.feature.summary || "" }),
    h("p", { class: "note", text: `${M.counts.components} components in ${new Set(M.components.map((c) => c.group)).size} lanes. What the colours and marks mean, with how many of each:` }),
    h("ul", { class: "glance" },
      row(dot(statusVar("new")), by.new || 0, "new: the feature's commits created it (green stripe)."),
      row(dot(statusVar("modified")), by.modified || 0, "modified: it existed and the feature's commits changed it (amber)."),
      row(dot(statusVar("untouched")), by.untouched || 0, "unchanged: context (grey)."),
      row(dot(statusVar("unbuilt")), by.unbuilt || 0, "not built: planned, but no code in the feature's commits yet (dashed box)."),
      row(markIcon("unplanned", 16), unplanned, "not in the design: built, but the design did not plan it."),
      row(markIcon("status-mismatch", 16), mismatched, "differs from the plan: the design said one thing, git shows another."),
      row(markIcon("path-missing", 16), M.counts.byDrift["path-missing"] || 0, "path not found: the component names a file that is not there."),
      row(markIcon("deferred", 16), M.counts.byDrift.deferred || 0, "postponed on purpose: not built, and the map says so."),
      row(markIcon("question", 16), M.counts.questionsOpen, "open questions, with a count on the components they concern."),
      row(markIcon("risk", 16), M.counts.risksOpen, "open risks, with a count on the components they concern.")),
    h("p", { class: "note", text: "On each component:" }),
    h("ul", { class: "glance" },
      row(dots, null, "how much of it the feature wrote: small, medium or large (about 20 and 100 lines are the steps)."),
      row(markIcon("tested", 16), null, "a requirement it serves has a linked test."),
      row(markIcon("untested", 16), null, "a requirement it serves has no linked test yet."),
      row(markIcon("merge", 16), M.structure.advice.merge || 0, "should be one tile with others (advice on the shape of the map; the Structure list gives the reasons)."),
      row(markIcon("split", 16), M.structure.advice.split || 0, "does too much: should be split."),
      row(markIcon("move", 16), M.structure.advice.move || 0, "belongs in another lane."),
      M.structure.lanes.some((l) => l.crowded) ? row(markIcon("merge", 16), M.structure.lanes.filter((l) => l.crowded).length, `lane${M.structure.lanes.filter((l) => l.crowded).length === 1 ? "" : "s"} with more than ${M.structure.laneMax} tiles: the number at the top right of a lane turns amber.`) : null),
    // the order is the author's switch (layout.orderByFlow); when it is off the boxes are in the order the map was written and there is nothing to explain
    M.layout.orderByFlow ? h("p", { class: "note", text: `In each lane the callers stand ${before} what they call (and what needs something ${before} what it needs); a component with no such link comes last, in the order it was written. A line runs from the one that uses to the one that is used.` }) : null,
    h("p", { text: "Click a component to see its spec text, questions, risks, relationships and commit history. Open Questions or Risks in the bar on the left and click one to light up the components it concerns. Open Flows to step through how data moves. Press N to write a note on what is open; Notes, in the same bar, copies them all for Claude to act on." }),
    h("p", { class: "note", text: "Drift = the design (planned) compared with git (actual). Status comes from the feature's commit list, not from tests." }));
}

/**
 * Markdown as page nodes, built with text nodes only (the notes draw an assistant's answers with it).
 * @param {string} text
 * @param {(code: string) => Kid | null} [onCode] draws a piece of inline code as something else (a link to the map), or returns null to leave it code
 * @returns {Kid[]}
 */
function markdown(text, onCode) {
  codeHook = onCode || null;
  try { return blockNodes(MDP.parse(text)); } finally { codeHook = null; }
}

A.views.detail = { render: renderDetail, chip, statusChip, localTag, intro, markdown };
})();
