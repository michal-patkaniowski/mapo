## 1. The files
- [x] 1.1 `core/annotations.cjs`: a message read from a private file carries `private: true` (never written); `mapo validate` and the build know `*.private.json`
- [x] 1.2 `lib/render/pipeline.mjs`: private files are checked but not embedded
- [x] 1.3 `lib/services/sync.mjs`: the exclude line (once), private files never counted as "other changes"
## 2. The process
- [x] 2.1 `lib/services/serve.mjs`: scope on save (and inherit from a private root), Claude's answers private, `POST /api/delete`, `POST /api/share`, `GET/POST /api/sync`
- [x] 2.2 tests: scope rules, delete (own only, refused while running), share, sync state and sync, a private file never committed
## 3. The page
- [x] 3.1 scope on send; "private" tag; Share and Delete with an inline confirmation; the dropdown names the scope
- [x] 3.2 Sync button and its state
- [x] 3.3 e2e: private by default, share, delete, sync
## 4. Close
- [x] 4.1 README, `docs/team.md`
- [ ] 4.2 The maps (`mapo`, `team`) refreshed: not done in this session
