# Contributing

Thanks for looking. This is a small, opinionated tool and the maintainer decides what is merged, so a few notes
will save you time.

## Before you write code

- **Open an issue first** for anything bigger than a typo or an obvious bug fix. Say what problem you have, not only what you want built. A short discussion is cheaper than a rejected pull request.
- **Bigger changes start as a design.** This project is built design-first with [OpenSpec](https://github.com/Fission-AI/OpenSpec)-style change folders (see `openspec/changes/`): a `proposal.md`, a `design.md` with decisions and open questions, spec requirements with scenarios, and `tasks.md`. For a non-trivial feature, send the design as the first pull request (or the first commit of your pull request) and wait for a go-ahead. The project's own map in `.codematrix/` shows the result.
- There is **no promise that a pull request will be merged**, however good it is. Scope and direction are the maintainer's call. A "no" is not a judgement of you.

## What fits

Good fits: bug fixes, language support for the highlighter, more markdown or diff cases, better layouts for large graphs, adapters for other spec tools, documentation, tests.

Needs a strong reason: new runtime dependencies. The viewer is a single self-contained HTML file and the tool has no dependencies on purpose.

## Ground rules

1. **Tests.** `node --test test/` must pass (Node 18+). New behaviour needs a test; a bug fix needs a test that fails without the fix.
2. **No dependencies** in `package.json` without agreement in an issue.
3. **Safety invariants of the viewer** (these have tests; keep them):
   - Text from specs, commits or code is only ever inserted into the page with `textContent` / text nodes, never as HTML.
   - Highlighting and markdown rendering must never change the text they display.
   - Only `http(s)` and `mailto` links are clickable.
   - Nothing inlined into a `<script>` may contain the HTML comment opener.
4. **No private data.** Do not commit output built from a non-public repository. The built HTML and `derived.json` contain source code and commit messages.
5. **Docs.** If behaviour changes, update `README.md` (and `ROADMAP.md` if it is on it).

## Development

```bash
git clone <your fork> && cd codematrix
npm test                  # node --test test/
npm run example           # validate + refresh + build this project's own map
npm run codematrix -- list
```

Run `npm link` once if you want the `codematrix` command on your PATH while you work.

## Commits and pull requests

- Small, focused commits with a message that says what and why (`feat(viewer): ...`, `fix(refresh): ...`, `docs: ...`).
- Fill in the pull request template. Explain how you verified the change; for viewer changes, say which browser you looked at it in.
- CI must be green. A maintainer may ask for changes or close a pull request that is out of scope.

## Licence

By submitting a contribution you agree that it is licensed under the project's [MIT licence](LICENSE), the same as the rest of the code, and that you have the right to submit it. Do not submit code you did not write or that you may not share.

## Conduct and security

Be kind and specific. See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Report security problems privately as described in [SECURITY.md](SECURITY.md), not in a public issue.
