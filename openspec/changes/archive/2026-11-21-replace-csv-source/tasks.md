## 1. Data package

- [x] 1.1 `previewCsv({ input, delimiter?, limits? })` in `packages/data/src/csv`, sharing the input reader of `loadCsv` (same limit, same stop at `maxBytes + 1`), no database; export it from `index.ts`
- [x] 1.2 `loadCsv`: keep a `tableName` that already matches `^[a-z][a-z0-9_]{0,62}$` and is not reserved
- [x] 1.3 Unit tests: `previewCsv` equals `loadCsv`'s columns and counts and raises the same codes, opens no connection; the kept table name (`shop_orders`, `a_`) and the old sanitising (`Sales Q1!`)

## 2. Backend

- [x] 2.1 Migration `0012_audit_replace.sql` (the `audit_kind_check` allows `replace`); fixture `store-0011-v2.sql` made by the code before it, its paragraph in `fixtures/upgrade/README.md`; `upgrade-0011.integration.test.ts`; add `12` to every test that lists the applied versions (`api`, `service`, `store` integration tests and `upgrade-0005` to `upgrade-0010`); `upgrade-fixture.test.ts` green
- [x] 2.2 `api/replace.ts`: `compareColumns(oldColumns, newColumns)` and `affectedWidgets(dashboards, key, table, newColumns)` (per widget `validateWidget`, codes `unknown_column` and `type_mismatch` only, the column from the issue's path, titles as `widgetTitle`); pure, no database
- [x] 2.3 The two routes in `csvRoute` (same plugin and content-type parser, plus `text/tab-separated-values`): `POST /sources/:id/csv/preview` and `PUT /sources/:id/csv`; checks in the order of the spec; `affected` parsing; `csvUploadError` reused; table name from `source.dataset.table`; the transaction (lock, same dataset, dashboards, `affected`, `UPDATE`, audit row), the drop after the commit, the cleanup of the new dataset on every failure; `source_not_csv`, `widgets_affected` (with `preview`), `source_changed`
- [x] 2.4 `PERMISSIONS`: `PUT /api/v1/sources/:id/csv` and `POST /api/v1/sources/:id/csv/preview` are `admin`; `roles.test.ts` list; `AuditEntry.kind` and `runs.ts` `KINDS` gain `replace`, with the new message "Must be generate, edit, run, delete, chat or replace." (update the test that reads the old text)
- [x] 2.5 OpenAPI (`operations`) for both routes with their codes; the test that compares document and routes
- [x] 2.6 Structured log line of a replacement (source id, counts, actor id; no name, no file name) and the `error` lines for an orphan old or new dataset
- [x] 2.7 Unit tests: the comparison (kept, retyped, added, removed; names by sanitised identifier), the affected widgets (missing column, retyped used column, retyped unused column, Filter widget, count that survives a type change, unreadable dashboard)
- [x] 2.8 Integration tests with Postgres and the sandbox (`source-replace.integration.test.ts`, in the style of `source-delete.integration.test.ts`): replace with the same columns (rows, schema, table name kept, dashboard version unchanged); columns removed lists the affected widgets in the preview and `409 widgets_affected` without or with a wrong `affected`, then `200` with the right one; failed load keeps old data and leaves no extra schema (201 columns, malformed row, empty body, over the limit, wrong content type); a failure in the transaction (a trigger on `audit`) keeps the old data and drops the new dataset; the old dataset is dropped after the commit (and an already dropped one is not an error); two replacements at once; a delete during a replacement; a widget run during a replacement; the audit row (text, no cell, no column name) and `GET /runs?kind=replace`; a PostgreSQL source `409 source_not_csv`; editor `403` before the body; `503` without the sandbox; the preview writes nothing; a TSV body with both content types; the canary test for the log and for a failing model provider

## 3. Frontend

- [x] 3.1 The Dialog in the types `upload` and `confirm` and `DialogFooter` (Close button, Cancel first, main action last): use the component of `dialog-notice` if it is built; otherwise add only these properties to the present `Dialog` in the form that change describes (see "Dependency"); the `Notice` tones `error` and `warning` likewise
- [x] 3.2 `api.ts`: `previewCsvReplacement(id, file, signal)` and `replaceCsv(id, file, affected, signal)`; `types.ts` for the preview body; the mock API of the tests
- [x] 3.3 `messages.ts`: the new `CSV_HINT`, `csvFileProblem` for `.csv` and `.tsv`, the "not a CSV or TSV" text, the `415` text, the malformed-row text without "commas"; a replace-specific failure mapping (`403` "Only an admin can replace a file.", `409` codes, `404`); `csv-messages.test.ts` extended
- [x] 3.4 `Sources.tsx`: the "Replace file" item (CSV sources, admin only, between "View data" and the divider); the flow component with the two dialogs; the lists with the 100 cap; the status line; focus return to the ⋯ button; the row's counts update
- [x] 3.5 Upload CSV: `accept`, the hint, the client check (`FileDrop` unchanged); the Storybook story and the design-system test that carry the old hint text
- [x] 3.6 Frontend tests (`replace-file.test.tsx`): the menu (CSV, PostgreSQL, editor), step 1 and its failures, the analysing state and its Cancel, the confirm text for 0, 1, 2 and 5 dashboards with the designer's sentence verbatim, the affected widgets named before the button, the `PUT` call (`affected`, headers, file), busy state (nothing closes), success (row, status, focus), `409 widgets_affected` with the new list, `409 source_changed`, `422` back to step 1, `404`, Cancel and Escape at both steps, the 100 cap
- [x] 3.7 Accessibility and layout: the `a11y` job covers both dialogs in both themes; the layout check at 360 and 1280 px with a long list; no new allowlist entry; reduced motion unchanged (the Dialog's own)

## 4. Docs and closing

- [x] 4.1 `docs/api.md`, `docs/security.md`, `docs/threat-model.md`, `docs/ui.md`, `docs/install.md`, `CHANGELOG.md` (the migration's brief lock on `audit` noted)
- [x] 4.2 `pnpm check`, `pnpm build`, `pnpm test:integration`, the `a11y` job and the layout check
- [x] 4.3 (Deferred by the owner on 2026-11-21, not a blocker for archiving; tracked as issue #532, on hold.) By hand: replace a file with the same columns, with a column removed that a widget uses, and with a failing file; keyboard-only pass through both dialogs; VoiceOver on the confirm dialog's description and lists
