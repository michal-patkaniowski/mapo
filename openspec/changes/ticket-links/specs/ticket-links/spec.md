## ADDED Requirements

### Requirement: Ticket and pull request symbols in text are links
The page SHALL turn a Jira key, a GitHub or GitLab number and a GitLab merge request in the text of specs, notes, Claude's answers and commits into a link that opens in a new tab with `rel="noopener noreferrer"`, built from a configured or derived address. It SHALL NOT do so inside code, inside a link or in a tooltip.

#### Scenario: A pull request on GitHub
- **WHEN** `origin` is `https://github.com/acme/shop.git` and a spec says `fixed in #55`
- **THEN** `#55` is a link to `https://github.com/acme/shop/pull/55` that opens in a new tab

#### Scenario: A merge request and an issue on GitLab
- **WHEN** `origin` is on GitLab and a note says `see !12 and #7`
- **THEN** `!12` links to `<repo>/-/merge_requests/12` and `#7` to `<repo>/-/issues/7`

#### Scenario: A Jira key
- **WHEN** `links.tickets.jira` is `https://acme.atlassian.net` and a commit subject says `PROJ-123: fix`
- **THEN** `PROJ-123` is a link to `https://acme.atlassian.net/browse/PROJ-123`

#### Scenario: Another repository
- **WHEN** the GitHub address is set and a spec says `acme/billing#9`
- **THEN** it links to `https://github.com/acme/billing/pull/9`

#### Scenario: Code and links are left alone
- **WHEN** `` `#55` `` is inline code, or `[see #55](https://example.com)` is a link
- **THEN** no new link is made in them

### Requirement: What is not a ticket stays text
A Jira key SHALL be linked only when a Jira address is configured, and then not when its prefix is a well-known standard (`UTF`, `SHA`, `ISO`, `RFC`, `CVE`, ...) unless `keys` names it, and with `keys` only for those project keys. A `#` number SHALL NOT be linked when it follows a word character, `&`, `/` or `#`, or is followed by a letter, digit or `-`.

#### Scenario: No Jira address
- **WHEN** no Jira address is configured and a spec says `UTF-8` and `PROJ-123`
- **THEN** neither is a link

#### Scenario: A colour and an entity
- **WHEN** text says `#fff`, `a#5` or `&#39;`
- **THEN** none is a link

### Requirement: The addresses come from the repository's own configuration
The build SHALL take the GitHub or GitLab address from `origin` unless `links.tickets` names one, SHALL use only `http` and `https` addresses, SHALL warn about another value and ignore it, and SHALL link nothing when `links.tickets` is `false`. The page SHALL make no request for a link before it is clicked.

#### Scenario: An address that is not http
- **WHEN** `links.tickets.jira` is `javascript:alert(1)`
- **THEN** the build warns and no Jira link is made

#### Scenario: Turned off
- **WHEN** `links.tickets` is `false`
- **THEN** no symbol is a link
