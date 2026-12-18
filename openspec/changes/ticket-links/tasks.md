## 1. The addresses and the conversion
- [x] 1.1 `core/tickets.cjs`: `ticketAddresses(remote, config)` (origin, `links.tickets`, `false`, problems) and `linkify(text, addresses)`; pure, tested
- [x] 1.2 `lib/render/pipeline.mjs`: `model.tickets` when there is any; the problems as warnings (errors in strict) in `check` and `build`; `Config` and `Model` types
## 2. The page
- [x] 2.1 `viewer/manifest.json`, `viewer/app.js`: `window.MapoTickets`, `A.linkText(text)`; text nodes of markdown, a reader's note, a commit's subject and body
- [x] 2.2 e2e: a spec, a note and a commit show the links, in a new tab, none in code
## 3. Close
- [x] 3.1 README (the `links` row, a paragraph), ROADMAP (the first slice done, the key renamed), `docs/team.md` if it names links
- [x] 3.2 Mapo's own map refreshed (18 Dec 2026; the new file shows "path not found" until it is committed)
