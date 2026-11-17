## 1. Tests first

- [x] 1.1 `packages/model/test/hidden-columns.test.ts`: the audit's scripted answer (a DataTable over hidden `email` and `ssn`, `limit` 10000) through `generateDashboard`, `editWidget` and `chatTurn`; it passed on `main` (status `ok`) and fails there now; the same answer with no flag is accepted; the prompt of every kind has no hidden name; `sourceSchemaOf` leaves them out
- [x] 1.2 `packages/data/test/compile.test.ts`: `column_hidden` for a dimension, a measure and a filter with the field path; visible columns compile; `toSourceSchema` view
- [x] 1.3 `packages/backend/test/hidden-columns.integration.test.ts`: generate, edit, chat and hand save refused; the prompts hold no hidden name; a stored widget over a column hidden later is refused at the run and runs again when shown
- [x] 1.4 Existing prompt tests updated: a redacted column is absent from the block (it had no samples, values or count before)

## 2. Code

- [x] 2.1 `introspect`: flag every hidden column always
- [x] 2.2 `toSourceSchema`, `sourceSchemaOf`, `buildPrompt`: leave hidden columns out
- [x] 2.3 `compile`: `column_hidden` (new `DataError` code)
- [x] 2.4 Backend: run, Copy and save routes introspect with the Settings list

## 3. Docs and closing

- [x] 3.1 `docs/security.md`, `docs/architecture.md`, `docs/data-sources.md`, `docs/threat-model.md`, `docs/api.md`, `CHANGELOG.md`
- [x] 3.2 `pnpm check`, `pnpm build`, the integration suites
