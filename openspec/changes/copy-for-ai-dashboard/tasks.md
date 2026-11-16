## 1. Backend

- [x] 1.1 `buildForAiParts` in `copy.ts` (`buildForAi` is its `forAi`); the copy route answers `parts`; OpenAPI summary and `docs/api.md`
- [x] 1.2 Unit tests (forAi unchanged, parts split, no sample, no hidden column) and integration tests (keys, viewer, filters in `parts.filters`, hidden column gives none)

## 2. Frontend

- [x] 2.1 `writeClipboard` (promise-valued `ClipboardItem`, `writeText` fallback) in `useCopy`
- [x] 2.2 `dashboardText` and `failureClass` (`screens/dashboard-copy.ts`); the canvas shares the chosen filters through a ref; the header item sends them
- [x] 2.3 Tests: title, opening and request once, filters line, "No filters applied", failed widget note, all failed, `ClipboardItem` path (write starts before the answers), fallback, menu stays open, viewer

## 3. Docs

- [x] 3.1 `docs/ui.md`, `docs/api.md`, CHANGELOG; `docs/security.md` unchanged (no data rule changed)
