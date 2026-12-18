/**
 * Tickets and pull requests in text, as links. Two pure steps, so the build and the page share them:
 *
 *   ticketAddresses(remote, links)  where the symbols point: the GitHub or GitLab repository from `origin`, and what `links.tickets` of config.json says
 *                                   (a Jira address, a repository address that overrides origin, or `false` for none), with what is wrong in it
 *   linker(addresses)               a function from a text to pieces: plain text and links, for the symbols the addresses can resolve
 *
 * The symbols are fixed, not patterns a team writes: Jira `PROJ-123`; GitHub `#55` and `owner/repo#55`; GitLab `#55` (an issue) and `!12` (a merge
 * request). What is added to an address is digits or `[A-Z][A-Z0-9]+-digits`, and an address is `http(s)` only, so a piece can only be a link to the
 * place the repository's own configuration names. Works in the browser (window.MapoTickets) and in node (require).
 */
"use strict";

/** @typedef {{ jira?: { url: string, keys?: string[] }, github?: string, gitlab?: string }} TicketAddresses what the page needs; each part is an address with no trailing slash */
/** @typedef {{ t: "text", v: string } | { t: "a", v: string, href: string }} Piece */

/** Prefixes of things that look like a Jira key and are not (`UTF-8`, `SHA-256`), left as text unless `keys` names the project. */
const NOT_KEYS = new Set(["UTF", "SHA", "ISO", "RFC", "CVE", "CWE", "MD", "HTTP", "TLS", "SSL", "AES", "RSA", "TCP", "UDP", "IPV", "UTC", "GPT", "PEP", "IEEE", "ECMA", "SO", "WIN", "ES"]);
const MAX_DIGITS = 7;

/**
 * An address with nothing after the path: http(s) only, no credentials, no query, no trailing slash.
 * @param {unknown} v
 * @returns {string | null}
 */
function baseOf(v) {
  if (typeof v !== "string") return null;
  let u;
  try { u = new URL(v.trim()); } catch (_) { return null; }
  if ((u.protocol !== "http:" && u.protocol !== "https:") || u.username || u.password) return null;
  return (u.origin + u.pathname).replace(/\/+$/, "").replace(/\.git$/, "");
}

/**
 * The repository of an `origin` remote (ssh or https) when it is on GitHub or on a GitLab (a host that starts with `gitlab.`).
 * @param {string | null | undefined} remote
 * @returns {{ github?: string, gitlab?: string }}
 */
function hostOf(remote) {
  const m = String(remote || "").trim().match(/^(?:[a-z+]+:\/\/)?(?:[^@/\s]+@)?([^/:\s]+)(?::\d+)?[:/](.+?)(?:\.git)?\/?$/i);
  if (!m) return {};
  const host = m[1].toLowerCase(), repoPath = m[2];
  if (host === "github.com") return /^[^/]+\/[^/]+$/.test(repoPath) ? { github: `https://github.com/${repoPath}` } : {};
  if (host.startsWith("gitlab.")) return { gitlab: `https://${host}/${repoPath}` };
  return {};
}

/**
 * Where the symbols point. `links` is the `links` of config.json; only `tickets` is read here.
 * @param {string | null | undefined} remote origin's address, if the repository has one
 * @param {{ tickets?: unknown } | undefined} links
 * @returns {{ addresses: TicketAddresses | null, problems: string[] }}
 */
function ticketAddresses(remote, links) {
  /** @type {string[]} */
  const problems = [];
  const cfg = links ? links.tickets : undefined;
  if (cfg === false) return { addresses: null, problems };
  /** @type {Record<string, unknown>} */
  let said = {};
  if (cfg && typeof cfg === "object" && !Array.isArray(cfg)) said = /** @type {Record<string, unknown>} */ (cfg);
  else if (cfg !== undefined && cfg !== null) problems.push('config.json: links.tickets must be false or an object like { "jira": "https://acme.atlassian.net", "github": "https://github.com/acme/shop" }; it is ignored');
  /** @type {TicketAddresses} */
  const out = { ...hostOf(remote) };
  for (const k of ["github", "gitlab"]) {
    if (!(k in said)) continue;
    const b = baseOf(said[k]);
    if (b) out[/** @type {"github" | "gitlab"} */ (k)] = b; else problems.push(`config.json: links.tickets.${k} must be an http(s) address; it is ignored`);
  }
  if ("jira" in said) {
    const j = said.jira;
    const jo = j && typeof j === "object" && !Array.isArray(j) ? /** @type {Record<string, unknown>} */ (j) : null;
    const url = baseOf(jo ? jo.url : j);
    const keys = jo && Array.isArray(jo.keys) ? jo.keys.filter((x) => typeof x === "string" && /^[A-Z][A-Z0-9]*$/.test(x)) : null;
    if (!url) problems.push('config.json: links.tickets.jira must be an http(s) address, or { "url": ..., "keys": [...] }; it is ignored');
    else {
      if (jo && "keys" in jo && (!Array.isArray(jo.keys) || /** @type {unknown[]} */ (jo.keys).length !== (keys || []).length)) problems.push("config.json: links.tickets.jira.keys must be a list of project keys in capitals; the others are ignored");
      out.jira = keys && keys.length ? { url, keys } : { url };
    }
  }
  return { addresses: out.jira || out.github || out.gitlab ? out : null, problems };
}

/**
 * The function that turns a text into pieces, or null when nothing can be resolved. A text with no symbol comes back as one text piece.
 * @param {TicketAddresses | null | undefined} a
 * @returns {((text: string) => Piece[]) | null}
 */
function linker(a) {
  if (!a || !(a.jira || a.github || a.gitlab)) return null;
  /** @param {string} name */
  const digits = (name) => `(?<${name}>\\d{1,${MAX_DIGITS}})(?![\\w-])`;
  const jiraKeys = a.jira && a.jira.keys ? new Set(a.jira.keys) : null;
  // one pass over the text; an alternative that cannot be resolved is left out, and the groups are named so that leaving it out moves nothing
  const alts = [
    a.github ? `(?<![\\w/.-])(?<repo>[A-Za-z0-9][A-Za-z0-9-]*/[\\w.-]+)#${digits("rn")}` : "(?!)",   // owner/repo#55
    a.github || a.gitlab ? `(?<![\\w&/#])#${digits("hn")}` : "(?!)",                                // #55
    a.gitlab ? `(?<![\\w!])!${digits("bn")}` : "(?!)",                                            // !12
    a.jira ? `(?<![\\w-])(?<key>[A-Z][A-Z0-9]{1,9})-${digits("kn")}` : "(?!)",                      // PROJ-123
  ];
  const re = new RegExp(alts.join("|"), "g");
  const githubOrigin = a.github ? new URL(a.github).origin : "";
  return (text) => {
    /** @type {Piece[]} */
    const out = [];
    let last = 0;
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) {
      /** @type {string | null} */
      let href = null;
      const g = /** @type {Record<string, string | undefined>} */ (m.groups);
      if (g.repo !== undefined) href = `${githubOrigin}/${g.repo}/pull/${g.rn}`;
      else if (g.hn !== undefined) href = a.github ? `${a.github}/pull/${g.hn}` : `${a.gitlab}/-/issues/${g.hn}`;
      else if (g.bn !== undefined) href = `${a.gitlab}/-/merge_requests/${g.bn}`;
      else if (g.key !== undefined && a.jira && (jiraKeys ? jiraKeys.has(g.key) : !NOT_KEYS.has(g.key))) href = `${a.jira.url}/browse/${g.key}-${g.kn}`;
      if (!href) continue;
      if (m.index > last) out.push({ t: "text", v: text.slice(last, m.index) });
      out.push({ t: "a", v: m[0], href });
      last = m.index + m[0].length;
    }
    if (last < text.length || !out.length) out.push({ t: "text", v: text.slice(last) });
    return out;
  };
}

module.exports = { ticketAddresses, linker, hostOf, baseOf };
