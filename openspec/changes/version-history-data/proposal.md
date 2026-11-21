## Why

`version-history-list` (the Version history `list` dialog and `VersionRow`, issue #519) shows, per version, who made it and when, and for a restore the text "Restored the version from <date>, HH:mm". Two of those facts are not served today:

- `GET /api/v1/dashboards/:id/versions` does not return the actor of a version, although `dashboard_versions` stores it (`actor_id`, `actor_kind`, `actor_label`; migration 0008). Only the `choices` route reads it.
- `POST /api/v1/dashboards/:id/revert` stores the new version with the reason `revert` but not which version it restored, so the text cannot be written; the client says "Restored an earlier version".

This change adds both, as additive fields. It satisfies tasks 2.1 and 2.2 of `version-history-list`, whose design.md explains the gaps. The owner approved specifying it.

## What Changes

- The versions list returns, per version, `actor`: `{ you, label }` or `null`, with the same rules and the same privacy as `by` in the `choices` route (no id, kind or email).
- A revert records the version it restored (the Restore button, and the chat's Undo of a turn, which is a revert too; a widget's Undo is a save and records nothing here): `dashboard_versions` gets a nullable `restored_from` (version number) and `restored_from_at` (that version's creation time), migration `0019_version_restored.sql`. The list returns `restoredFrom: { version, createdAt }` for a revert and `null` otherwise.
- No change to any request body. No other route changes. Nothing is written to, or read from, a data source.

## Capabilities

### Modified Capabilities

- `dashboard-versions`: ADDED "The versions list names the actor of each version" and "A revert records the version it restored". Both extend "A version records what a person changed" and "Every version records its actor, and the choices route names who pinned a field" without replacing them, so no whole-requirement text has to be kept in step with another open change.

## Archive order

No open change modifies `dashboard-versions` or the versions list, so there is no order to keep. It can be archived at any time. `version-history-list` does not need it to be archived first; its tasks 2.1, 2.2 and 4.3 wait for the code of this change.

## Impact

`packages/backend` (migration `0019_version_restored.sql`, `api/dashboards.ts`, `api/store.ts` `addVersion`, `api/openapi.ts`, the upgrade fixture and its test), `docs/api.md`, `CHANGELOG.md`, `packages/frontend/src/api.ts` (`VersionEntry` type). Not touched: the dialog and `VersionRow` (they are `version-history-list`), tokens, data sources.
