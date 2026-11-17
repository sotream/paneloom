## Why

`security-small-batch` (audit L4) made the service warn when a source's role can create tables: the `201` of `POST /api/v1/sources` carries `warnings: [{ code: "role_can_create", schema }]`. It chose not to store the warning ("a stored flag needs a migration"), so the list shows the warning only for as long as the screen holds the new source, and a reload hides it. The owner asked (relayed 2026-11-17) to store it, so the frontend can show the Notice after a reload. `connect-postgres-tls-hardening` already adds a migration to `sources` (the column `ca_ciphertext`), so the second column costs no extra migration.

## What changes

- **Storage** (`sources-api`): `sources` gets a nullable `jsonb` column `role_warnings`, in the same migration as `ca_ciphertext` (`00NN_source_ca.sql`; `0012_source_ca.sql` when it was written). It holds the array of warnings that were computed when the source was connected (today only `role_can_create`) and is `NULL` for a source without a warning, for every `csv` source and for every source stored before the migration (those are not checked again).
- **API** (`sources-api`): the source view of a `postgres` source carries `warnings: [{ code, schema }]` in the `201` of `POST /api/v1/sources`, in `GET /api/v1/sources` and in `GET /api/v1/sources/:id` when the column is not empty, and has no `warnings` key otherwise. The shape is the one the `201` already had, so a client that reads `warnings` from the `201` reads it from the list in the same way.
- **Screens** (`source-screens`): the warning Notice of a source's row ("This role can create tables in <schema>. Use a role that can only read.") is shown whenever the list has the warning, so it stays after the list is loaded again. No change to the Notice itself.
- **Docs**: `docs/api.md`, `CHANGELOG.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `sources-api`: "A source whose role can change data is refused, one that can create tables is warned about" (from `security-small-batch`, modified: the warning is stored and returned by the reads); "A source keeps its role warnings" (added).
- `source-screens`: "The Connect form says when the role can change data, the list when it can create tables" (from `security-small-batch`, modified: the warning is not lost on reload).

## Impact

- `packages/backend` (`api/sources.ts`, `api/store.ts`, the migration of `connect-postgres-tls-hardening`, its upgrade fixture), `docs/api.md`, `CHANGELOG.md`. The frontend already draws `warnings` of a source from whatever answer holds it (`SourceView.warnings`), so no frontend change is needed beyond a test that a list answer with `warnings` shows the Notice.
- No second migration: the column is in the migration that adds `ca_ciphertext`. A change of its number follows that migration's numbering rule.
- No new egress and no secret: the warning holds a code and a schema name, both already returned by the `201`.

## Out of scope

- A re-check of a source that is already stored, and a button to refresh the warning (a source is registered again to refresh it).
- Warnings other than `role_can_create`.
- Showing the warning in any screen other than the source list.
