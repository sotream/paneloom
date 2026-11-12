## ADDED Requirements

### Requirement: A version records what a person changed

`dashboard_versions` SHALL have a nullable `change` (`jsonb`, migration `0007_version_change.sql`). `PUT /api/v1/dashboards/:id` and `POST /api/v1/dashboards/:id/revert` SHALL accept an optional `change` of the shape `{ widgetId, action, field? }` with `action` one of `edit`, `pin`, `unpin`, `undo` and `field` one of `title`, `polarity`, `sort`, `polarity:<alias>`, and SHALL reject any other shape, or a `widgetId` that is not in the saved document, with 400 `invalid_request`. The `reason` SHALL stay `save` or `revert`. `GET /api/v1/dashboards/:id/versions` SHALL return, per version, `widgetId` (from `change`, else `widget_id`, else null), `change` and, for an AI edit or generation, `request` cut to 80 characters, and SHALL accept `?widgetId=<id>` to return only that widget's versions. `POST /revert` SHALL accept an optional `expectedVersion` and answer 409 `version_conflict` when it differs from the current version. An upgrade fixture generation SHALL cover the migration.

#### Scenario: A manual save with a change

- **WHEN** the client saves with `change` `{ widgetId: "w1", action: "pin", field: "title" }`
- **THEN** the new version has reason `save` and that `change`, and the versions list returns it with `widgetId` `w1`

#### Scenario: A bad change

- **WHEN** the body has `action` `"delete"` or an unknown widget id
- **THEN** the answer is 400 `invalid_request` and no version is added

#### Scenario: The revert guard

- **WHEN** `expectedVersion` is 7 and the current version is 8
- **THEN** the answer is 409 `version_conflict` and nothing is added

#### Scenario: Old clients

- **WHEN** a save or revert has no `change` and no `expectedVersion`
- **THEN** it behaves as before
