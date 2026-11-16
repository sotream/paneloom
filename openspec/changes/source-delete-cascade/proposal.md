## Why

Designer round 7, point 8. Deleting a source is refused today while any dashboard uses it (`409 source_in_use`), and the person has to delete each dashboard first, one by one, without a view of what depends on what. The owner decided that deleting a source deletes its dashboards, and that the dialog says so plainly: it lists the dashboards that go with it, the button reads "Delete source and N dashboards", and focus starts on Cancel. The deletion goes to the audit log. Point 11 gives the danger button and a danger tone for menu items.

## What Changes

- **Backend**: `DELETE /api/v1/sources/{id}` takes `?dashboards=<N>`, the number of dashboards the person was shown. When the source has dashboards, the call succeeds only if N equals their current number; then the dashboards (with their versions) and the source go in one transaction, and an audit row is written. A different number answers `409 dashboards_changed` with the current `{ id, title }` list, so the dialog can show it again. Without `dashboards` a source with dashboards still answers `409 source_in_use` (the old contract, so scripts do not delete by accident).
- **Dependents list**: `GET /api/v1/sources/{id}` already exists; `GET /api/v1/dashboards` can be filtered by `sourceId` to give the list (`{ id, title }` is enough).
- **Audit**: a new kind `delete` with the source id, the number of dashboards and their ids and titles in `text` (titles are the person's own words, as the audit log holds today; never rows or sample values), the actor, and the status `ok` or `error`. One row for the source; one per dashboard.
- **Dialog**: title "Delete <source name>?", a sentence that this also deletes N dashboards and their history and cannot be undone, the list of titles (scrolls after 6, first ones visible), the danger button "Delete source and N dashboards" (just "Delete source" when N is 0), Cancel; focus starts on Cancel. For a CSV source the text also says that the uploaded data is removed.
- **Design system**: `Button` `variant="danger"` as the designer drew it, and `MenuItem` with `tone="danger"` (point 11). The frontend's existing destructive buttons move to them.

## Capabilities

### New Capabilities

- `source-delete-cascade`: what deleting a source removes, what the dialog says and what the audit log records.

### Modified Capabilities

None.

## Impact

- `packages/backend` (`api/sources.ts`, migration `0010_audit_delete.sql` widening the `kind` check, OpenAPI), `packages/frontend` (`Sources.tsx`, `ui` Dialog), `packages/design-system` (danger Button, MenuItem tone), `docs/api.md`, `docs/security.md`, `docs/ui.md`, `CHANGELOG.md`.
- `GET /api/v1/runs?kind=delete` becomes valid.

## Out of scope

- Soft delete, undo or a trash: the deletion is permanent, as dashboards' deletion is today.
- Deleting a dashboard (unchanged; it gets the danger styles only).
- Moving dashboards to another source.
