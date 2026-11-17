## Why

A CSV source is immutable today. The sandbox dataset is made once at upload, and `PATCH /sources/{id}` changes only the currency. When the data changes (a new export of the same orders), the only ways are to upload a new source and rebuild every dashboard, or to delete the source, which deletes its dashboards. The designer drew a dialog for this ("Replace the file of “paneloom_shop_orders”?", Figma `PTD-Components`, Dialog `383:4235`, type `confirm` `383:4080`) with the sentence "Widgets keep working if the columns they use have the same names."

The owner decided (the owner's decision of 2026-11-17, relayed by the lead):

> 4. Replace the file of a CSV source: build it now. Add PUT /sources/:id/csv: load the new dataset, compare the columns, swap in one transaction, then drop the old one. On failure the old data stays. Columns may change. Use her copy as the rule ('Widgets keep working if the columns they use have the same names.'). The confirm dialog (type confirm) lists the dashboards on the source. When used columns are missing in the new file, it names the affected widgets before confirm. Those widgets then show their normal error state; don't auto-fix them. Audit it with kind replace (migration). It needs a source-row ⋯ item 'Replace file', for CSV sources only. 5. CSV hint: use her words, 'comma, semicolon or tab separated'. Accept .csv and .tsv.

The rest of this change decides what that needs. Read first: `design.md`.

## What Changes

- **Backend: replace.** `PUT /api/v1/sources/{id}/csv?affected=<N>` (admin, raw `text/csv` body like the upload) loads the file into a new dataset under the **old table name**, compares columns by name, and in one transaction points the source at the new dataset and writes an audit row; the old dataset is dropped after the commit. Any failure before the commit leaves the source, its old dataset and its rows untouched and drops the new dataset. Columns may change. The answer is `200 { source, changes }`.
- **Backend: preview.** `POST /api/v1/sources/{id}/csv/preview` (admin, same body) analyses the file **without loading it** (a new `previewCsv` in `@paneloom/data`, no database) and answers the comparison and the dashboards of the source with, for each, the widgets that would break (a used column missing, or a used column with another type), by widget title. This is how the confirm dialog names the affected widgets **before** the person confirms. The `PUT` carries the number of affected widgets the person was shown (`affected=N`), as `DELETE` carries `dashboards=N`; a different number, or none when widgets are affected, answers `409 widgets_affected` with the fresh preview.
- **The rule.** A widget keeps working when the columns it uses keep their names (the sanitised identifier) and, where it matters, their type. The affected widgets are found with the existing `validateWidget` of `@paneloom/catalog` against the new columns, so the rule is the one the validator already applies to a saved dashboard. Nothing is auto-fixed: no dashboard is touched, no version is written. An affected widget shows its normal error state (`422 query_rejected`, `E_QUERY_REJECTED`).
- **Audit.** New kind `replace` (migration `0012_audit_replace.sql` widens the `audit.kind` check; fixture `store-0011-v2.sql` and an upgrade test; the lists of migration versions in tests gain `12`). One row for the source, "Replaced the file of <name> (<counts>)", never data or column names.
- **UI.** The source-row ⋯ menu of a CSV source gets "Replace file" (admin only). It opens a dialog of type `upload` (choose the file; analysing), then a dialog of type `confirm` with the designer's strings: title `Replace the file of “<name>”?`, her sentence, the dashboards of the source, and the affected widgets by title, then "Cancel" and "Replace file".
- **CSV hint and extensions (decision 5), for the upload and the replacement.** The hint becomes "Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns." The client accepts `.csv` and `.tsv` (and `text/csv`, `text/tab-separated-values`); the server accepts both content types on all CSV routes. The malformed-row message no longer says "separated by commas". The loader is unchanged: it already detects comma, semicolon, tab and pipe.
- **Docs.** `docs/api.md`, `docs/security.md`, `docs/threat-model.md`, `docs/ui.md`, `docs/install.md`, `CHANGELOG.md`, OpenAPI.

## Capabilities

### New Capabilities

- `source-replace`: the comparison, the preview and replace routes, atomicity and failure, concurrency, "nothing is fixed", the audit kind and its migration, and what a replacement may touch.

### Modified Capabilities

- `sources-api`: the upload also accepts `text/tab-separated-values`.
- `roles`: the two new routes are `admin`.
- `csv-loader`: `previewCsv`; a `tableName` that is already an identifier is kept.
- `source-screens`: the upload hint and extensions; the replace flow and its dialogs.
- `source-delete-cascade`: the source row menu has "Replace file" (CSV only) before the divider.
- `form-components`: the upload zone's `accept`, hint, client check and messages.

## Impact

- `packages/data` (`previewCsv`, `tableName` rule), `packages/backend` (`api/sources.ts` routes, a small `api/replace.ts` for the comparison, `auth/roles.ts`, `api/openapi.ts`, `api/runs.ts` kinds, `api/access.ts` audit kind type, migration `0012`, fixture and tests), `packages/frontend` (`Sources.tsx`, `api.ts`, `messages.ts`, `ui`), `packages/storybook` and `packages/design-system` tests that carry the old hint text, docs.
- `GET /api/v1/runs?kind=replace` becomes valid.

## Out of scope

- Fixing affected widgets for the person (rename mapping, "use this column instead"), or an AI repair. They show their error and can be edited as today.
- Undo or keeping the old file. The old dataset is dropped; the audit row says that it happened, not what was in it.
- Replacing a PostgreSQL source's connection, a delimiter override, a "no header row" option, `.txt` files, pipe in the hint (the loader detects it; the hint promises only what the designer wrote).
- The Dialog component and its types, and the `Notice` tones: they belong to the Dialog and Notice change (`dialog-notice`). See "Dependency" in `design.md`.
- Appending rows or merging files.
