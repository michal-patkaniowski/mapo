## 1. The files
- [ ] 1.1 `core/annotations.cjs`: a message read from a private file carries `private: true` (never written); `mapo validate` and the build know `*.private.json`
- [ ] 1.2 `lib/render/pipeline.mjs`: private files are checked but not embedded
- [ ] 1.3 `lib/services/sync.mjs`: the exclude line (once), private files never counted as "other changes"
## 2. The process
- [ ] 2.1 `lib/services/serve.mjs`: scope on save (and inherit from a private root), Claude's answers private, `POST /api/delete`, `POST /api/share`, `GET/POST /api/sync`
- [ ] 2.2 tests: scope rules, delete (own only, refused while running), share, sync state and sync, a private file never committed
## 3. The page
- [ ] 3.1 scope on send; "private" tag; Share and Delete with an inline confirmation; the dropdown names the scope
- [ ] 3.2 Sync button and its state
- [ ] 3.3 e2e: private by default, share, delete, sync
## 4. Close
- [ ] 4.1 README, `docs/team.md`; the maps refreshed
