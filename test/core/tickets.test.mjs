// Tickets and pull requests as links (core/tickets.cjs): where the symbols point, and what in a text is one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { ticketAddresses, linker, hostOf } = require("../../core/tickets.cjs");

const GH = "https://github.com/acme/shop.git";
/** The links of a text as [label, href]. */
const linksIn = (text, remote, tickets) => {
  const say = linker(ticketAddresses(remote, tickets === undefined ? undefined : { tickets }).addresses);
  return say ? say(text).filter((p) => p.t === "a").map((p) => [p.v, p.href]) : [];
};

test("hostOf: github over https and ssh, a gitlab host, anything else nothing", () => {
  assert.deepEqual(hostOf("https://github.com/acme/shop.git"), { github: "https://github.com/acme/shop" });
  assert.deepEqual(hostOf("git@github.com:acme/shop.git"), { github: "https://github.com/acme/shop" });
  assert.deepEqual(hostOf("ssh://git@github.com/acme/shop"), { github: "https://github.com/acme/shop" });
  assert.deepEqual(hostOf("git@gitlab.com:acme/team/shop.git"), { gitlab: "https://gitlab.com/acme/team/shop" });
  assert.deepEqual(hostOf("https://gitlab.example.org/acme/shop.git"), { gitlab: "https://gitlab.example.org/acme/shop" });
  assert.deepEqual(hostOf("https://git.example.org/acme/shop.git"), {});
  assert.deepEqual(hostOf(null), {});
});

test("GitHub from origin: #55 is a pull request, owner/repo#9 another repository", () => {
  assert.deepEqual(linksIn("fixed in #55 and acme/billing#9", GH), [["#55", "https://github.com/acme/shop/pull/55"], ["acme/billing#9", "https://github.com/acme/billing/pull/9"]]);
});

test("GitLab: !12 is a merge request, #7 an issue", () => {
  assert.deepEqual(linksIn("see !12 and #7", "git@gitlab.com:acme/shop.git"),
    [["!12", "https://gitlab.com/acme/shop/-/merge_requests/12"], ["#7", "https://gitlab.com/acme/shop/-/issues/7"]]);
});

test("Jira only with an address, and not for standards", () => {
  assert.deepEqual(linksIn("PROJ-123 UTF-8 SHA-256 CVE-2024-1234", null, { jira: "https://acme.atlassian.net/" }), [["PROJ-123", "https://acme.atlassian.net/browse/PROJ-123"]]);
  assert.deepEqual(linksIn("PROJ-123 UTF-8", null), []);
  assert.deepEqual(linksIn("PROJ-1 OPS-2 UTF-8", null, { jira: { url: "https://j.example.com", keys: ["OPS", "UTF"] } }), [["OPS-2", "https://j.example.com/browse/OPS-2"], ["UTF-8", "https://j.example.com/browse/UTF-8"]]);
});

test("what is not a symbol stays text", () => {
  assert.deepEqual(linksIn("colour #fff, a#5, &#39;, #55abc, #12345678, x/#7, ##4, ok(#8).", GH), [["#8", "https://github.com/acme/shop/pull/8"]]);
  assert.deepEqual(linksIn("hi!12", "git@gitlab.com:a/b.git"), []);
});

test("the pieces rebuild the text", () => {
  const say = /** @type {(text: string) => { v: string }[]} */ (linker(ticketAddresses(GH, undefined).addresses));
  for (const t of ["", "plain", "#1", "a #1 b #2 c", "#1#2"]) assert.equal(say(t).map((p) => p.v).join(""), t);
});

test("an explicit address wins over origin, and false turns it all off", () => {
  assert.deepEqual(linksIn("#5", GH, { github: "https://ghe.example.com/team/app" }), [["#5", "https://ghe.example.com/team/app/pull/5"]]);
  assert.deepEqual(linksIn("#5 !6", GH, false), []);
  assert.equal(ticketAddresses(GH, { tickets: false }).addresses, null);
  assert.equal(linker(null), null);
});

test("a bad address is reported and left out; only http(s) is taken", () => {
  for (const bad of ["javascript:alert(1)", "ftp://x.example.com", "https://user:pw@x.example.com", "not a url", 5]) {
    const r = ticketAddresses(null, { tickets: { jira: bad } });
    assert.equal(r.addresses, null, String(bad));
    assert.equal(r.problems.length, 1, String(bad));
  }
  assert.equal(ticketAddresses(GH, { tickets: "yes" }).problems.length, 1);
  assert.equal(ticketAddresses(GH, { tickets: { jira: { url: "https://j.example.com", keys: ["ok", "OPS"] } } }).problems.length, 1);
  assert.equal(ticketAddresses(GH, undefined).problems.length, 0);
});
