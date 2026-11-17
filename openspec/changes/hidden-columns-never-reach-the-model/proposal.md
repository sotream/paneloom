## Why

Security audit finding M2 (confirmed): hidden and sensitive columns can still be queried through model output, and their names go to the model.

> **M2. Hidden and sensitive columns can still be queried through model output; their names go to the model.** The validator's schema includes every column and ignores `redacted` (`packages/model/src/source-schema.ts`); every column's name and type goes into `<schema>` (`prompt.ts`); the runner reads hidden columns too, only `run-extras.ts` and `filter-run.ts` skip them. Exploit: someone who can write one value into a low-cardinality text column plants an instruction; category values go to the model by default; an editor makes a harmless request; the model adds a DataTable over `email` and `ssn` with `limit: 10000`; the strict validator accepts it (a scripted model answer returned `ok`), it is saved through generate, edit or chat and shown to every viewer. `docs/architecture.md` says hidden columns are left out of what the model sees; the code contradicts it, so a sensitive column name such as `hiv_status` reaches a remote model.

The owner's decision of 2026-11-17, relayed by the lead: drop redacted columns from both the `<schema>` block and `sourceSchemaOf`, so the validator rejects a query on a hidden column as an unknown column, and have the compiler/run route refuse a hidden column as a second layer.

A second cause found while tracing it: `introspect` only set `redacted` when samples or category values were read, so the introspections of the run, copy and save paths (and of an edit or chat turn with both off) carried no flag at all.

## What Changes

- **Introspection** always flags a hidden column (`redacted: true`), whatever the options.
- **Model side:** the `<schema>` block of every prompt and the validator view (`sourceSchemaOf`) leave hidden columns out. The prompt TEXT is not changed (only the data block shrinks): no prompt version bump, no eval run.
- **Validation of a save:** `toSourceSchema` leaves hidden columns out, and the dashboard save routes check against the schema with the Settings list applied.
- **Second layer:** the compiler refuses a field on a hidden column with the new `DataError` code `column_hidden` (measures, dimensions, filters; `orderBy` and a DataTable's columns name aliases of those). The run and Copy routes introspect with the Settings list so the compiler sees the flag; a run answers `422 query_rejected` "(column_hidden)" before anything executes.
- Docs: `docs/security.md`, `docs/architecture.md` (now true), `docs/data-sources.md` (the code), `docs/threat-model.md`, `docs/api.md`, `CHANGELOG.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `schema-introspection`: a hidden column is always flagged; `toSourceSchema` leaves it out.
- `prompt-builder`: the data blocks hold no hidden column.
- `data-package`: the new error code `column_hidden` (30 codes).
- `query-compiler`: a hidden column is refused.
- `widget-run`: a hidden column is never read by a run.
- `generation-api`: a hidden column never reaches the model nor comes back in its answer.
- `dashboards-api`: a save is checked without the hidden columns.

## Impact

- `packages/data` (introspect, compile, errors, toSourceSchema), `packages/model` (prompt data block, `sourceSchemaOf`), `packages/backend` (run, copy, save routes), tests, docs. No migration, no endpoint, no prompt text change.
- Behaviour that changes: a stored dashboard with a widget over a column that is hidden now cannot be saved again until the widget is changed or the column is shown, and its run is refused with `column_hidden`. That is the intended effect of hiding a column.

## Out of scope

- Hidden column names inside a stored widget that is sent to the model in an edit or chat turn (the widget is the person's own saved text); the same rule stops a new one from being created.
- Sample values from the schema route (audit M3, a separate change).
