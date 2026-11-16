## ADDED Requirements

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
