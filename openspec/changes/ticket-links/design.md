## Decisions

**Fixed kinds, the team gives only addresses.** The first sketch had a `match` regular expression and a `url` template for each system. A fixed set is
easier to write (one address each), cannot carry a pattern that is slow on long text in every reader's browser, and cannot turn text into a link to
anywhere: the address is `http(s)` from the repository's own config, and what is appended is digits or `[A-Z][A-Z0-9]+-digits`.

**The key is `links.tickets`.** `links` already holds the address templates for source and commits; the tickets belong beside them. It is a map by system
because that is what a team thinks in, and a system added later is one more key.

**GitHub and GitLab come from `origin` unasked.** The hosting service is already read for `links.blob`; asking the team to write it again would make the
common case need configuration. Jira cannot be found from anything in the repository, so it is the one that must be written. A key with no address is not
linked, which also keeps `UTF-8`, `SHA-256` and `CVE-2024-1234` as text. With no `keys`, a short list of well-known prefixes (`UTF`, `SHA`, `ISO`, `RFC`, `CVE`, ...) is left alone.

**The conversion is in the page, on text nodes only.** The markdown parser already gives a tree of text, code and link nodes, so the pass runs on `text`
nodes and cannot enter code or a link. Notes and commit text that are not markdown go through the same function. The build embeds the addresses, not the links.

**`#55` is a pull request on GitHub.** GitHub redirects `/pull/55` to `/issues/55` for an issue, so one link serves both and no list of numbers is kept.
GitLab does not, so `#55` is an issue and `!12` a merge request, as GitLab itself writes them.

**Where a symbol is not one.** `#` must not follow a word character, `&`, `/` or `#` and must not be followed by a letter, digit or `-` (so `#fff`, `a#b`, `#55abc`
and an HTML entity stay text); a number has at most seven digits. `!12` must stand alone the same way.

## Risks

- A false positive in prose (`#1` meaning "number one") becomes a link. It costs nothing but a link, and `"tickets": false` removes it.
- `origin` pointing at a fork links to the fork. The remedy is the explicit address.
