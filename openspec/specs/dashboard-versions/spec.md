# dashboard-versions Specification

## Purpose
TBD - created by archiving change edit-tab-settings-and-pins. Update Purpose after archive.

## Requirements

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

### Requirement: Every version records its actor, and the choices route names who pinned a field

`dashboard_versions` SHALL have nullable `actor_id`, `actor_kind` and `actor_label` (migration `0008_version_actor.sql`), filled from the request's actor for every new version (`create`, `generate`, `save`, `edit`, `revert`); versions written before have none. An upgrade fixture generation SHALL cover the migration. `GET /api/v1/dashboards/:id/widgets/:widgetId/choices` SHALL be readable by every role that can read the dashboard and SHALL return `{ pinned: [ { path, by } ] }`, one entry per path in the widget's current `pinned`, in list order, where `by` is `{ you, label }` or `null`. For a path the server SHALL walk the latest 200 versions from the newest, find the oldest version of the unbroken run ending at the current version in which the path is pinned for that widget, and use that version's actor: `you` is true when its `actor_id` equals the caller's actor id, `label` is the stored `actor_label`; `by` is `null` when that version has no actor or the run starts before the versions scanned. The response SHALL NOT contain an actor id, kind, email or any field other than `you` and `label`. An unknown dashboard or widget SHALL be 404.

#### Scenario: Pinned by the caller

- **WHEN** the caller saved the version that added `/props/title` to `pinned`
- **THEN** the entry for `/props/title` is `{ you: true, label: <the caller's label> }`

#### Scenario: Pinned by someone else

- **WHEN** another actor pinned it and the caller asks
- **THEN** `by` is `{ you: false, label: <that actor's label> }`

#### Scenario: A pin that came back

- **WHEN** a path was pinned, unpinned and pinned again
- **THEN** `by` is the actor of the latest pinning version

#### Scenario: No actor

- **WHEN** the pinning version predates the migration
- **THEN** `by` is `null`

#### Scenario: Nothing leaks

- **WHEN** the response is read
- **THEN** it holds no id, no kind and no email, only `path`, `you` and `label`

### Requirement: A dashboard keeps its newest 500 versions

When a new version is written, the versions of that dashboard numbered 500 or more below it SHALL be deleted in the same transaction, so a dashboard holds at most 500 versions. The current version is never deleted. `GET .../versions/:version` and a revert to a deleted version answer `404` `version_not_found`.

#### Scenario: The 501st version

- **GIVEN** a dashboard with versions 1 to 500
- **WHEN** a version is saved
- **THEN** it holds versions 2 to 501, and `GET .../versions/1` is `404`
