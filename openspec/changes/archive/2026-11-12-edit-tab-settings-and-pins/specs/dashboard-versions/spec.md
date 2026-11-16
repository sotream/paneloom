## ADDED Requirements

### Requirement: A version records what a person changed

`dashboard_versions` SHALL have a nullable `change` (`jsonb`, migration `0007_version_change.sql`). `PUT /api/v1/dashboards/:id` and `POST /api/v1/dashboards/:id/revert` SHALL accept an optional `change` of the shape `{ widgetId, action, field?, value? }` with `action` one of `edit`, `pin`, `unpin`, `undo`, `field` one of `title`, `polarity`, `sort`, `polarity:<alias>` and `value` a safe text of at most 80 characters, and SHALL reject any other shape, or a `widgetId` that is not in the saved document, with 400 `invalid_request`. The `reason` SHALL stay `save` or `revert`. `GET /api/v1/dashboards/:id/versions` SHALL return, per version, `widgetId` (from `change`, else `widget_id`, else null), `change` and, for an AI edit or generation, `request` cut to 80 characters, and SHALL accept `?widgetId=<id>` to return only the versions of that widget: those with that `widgetId` and the generation version whose document holds it. An upgrade fixture generation SHALL cover the migration. No other endpoint SHALL change.

#### Scenario: A manual save with a change

- **WHEN** the client saves with `change` `{ widgetId: "w1", action: "edit", field: "title", value: "Leads" }`
- **THEN** the new version has reason `save` and that `change`, and the versions list returns it with `widgetId` `w1`

#### Scenario: A bad change

- **WHEN** the body has `action` `"delete"`, an unknown widget id or a `value` of 81 characters
- **THEN** the answer is 400 `invalid_request` and no version is added

#### Scenario: Filtered by widget

- **WHEN** the list is asked with `?widgetId=w1`
- **THEN** it holds the versions that changed `w1` and the generation version that created it, not the versions of other widgets

#### Scenario: Old clients

- **WHEN** a save or revert has no `change`
- **THEN** it behaves as before
