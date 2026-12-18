# Change: Tickets and pull requests in the text become links

## Why

Specs, notes, commit messages and Claude's answers already quote tickets and pull requests (`PROJ-123`, `#55`, `!12`), but on the page they are
plain text, so a reader copies the number into another tab. The roadmap's larger idea (a Work tab with titles, status and dependencies, fed by
`gh` and Jira) needs adapters, tokens and a place to store snapshots. The first step needs none of that: a symbol and a base address are enough to
make a link, and it is what readers do by hand today.

## What Changes

- **The page turns the symbols into links** that open in a new tab (`target="_blank" rel="noopener noreferrer"`), in the text of specs, notes
  (a reader's and Claude's), commit subjects and bodies. Never inside code, inside an existing link, or in a tooltip.
- **A few fixed symbols for each system**, not patterns written by the team:
  - Jira: `PROJ-123` becomes `<base>/browse/PROJ-123`; only when a Jira address is configured.
  - GitHub: `#55` becomes `<repo>/pull/55` (GitHub sends it on to the issue when it is one); `owner/repo#55` becomes that repository's `pull/55`.
  - GitLab: `!12` becomes `<repo>/-/merge_requests/12`, and `#55` becomes `<repo>/-/issues/55`.
- **Where the addresses come from**: the GitHub or GitLab repository from `origin`, with nothing to write (as `links.blob` and `links.commit` are today),
  and `links.tickets` in `config.json` for the rest or to override: `{ "jira": "https://acme.atlassian.net", "github": "https://github.com/acme/shop", "gitlab": "..." }`.
  Jira also takes `{ "url", "keys": ["PROJ"] }` to link only those project keys. `"tickets": false` turns all of it off.
- The build puts the resolved addresses in the page (`model.tickets`); the conversion is done by the page, so a built page needs no network and no token.

## Impact

- Affected specs: `ticket-links` (new capability).
- Affected code: `core/tickets.cjs` (new, pure: the addresses and the conversion), `lib/render/pipeline.mjs` (resolves, warns about a bad address),
  `viewer/app.js` and `viewer/views/{detail,annotations}.js` (the text), `viewer/manifest.json`, `types/`, `schema` is unchanged (config has none),
  tests, README, ROADMAP, Mapo's own map.
- **A change in what a built page shows** for every repository whose `origin` is on GitHub or GitLab: `#55` in a spec is now a link. No data is
  added beyond the base address, and no request is made until the reader clicks.

## Not in this change

Titles, status, owners and dependencies of tickets (the Work tab, `gh` and Jira adapters, tokens); a Bitbucket, Linear or Azure DevOps symbol
(the shape allows another kind later); user-written patterns; links in tooltips, in the map's own labels or in exported pictures; Jira keys
with no configured address; cross-repository GitLab symbols.
