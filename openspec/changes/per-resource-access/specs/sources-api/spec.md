## ADDED Requirements

### Requirement: Sources routes follow the access of the caller

This requirement extends the living `sources-api`. `GET /sources` SHALL list only the sources the caller has `use` on or that are `open` (an `admin` sees all), with `dashboardCount` over visible dashboards; `GET /sources/{id}`, `/schema`, `/suggestions` SHALL need `use` and answer `404` `source_not_found` without it. `GET /sources/{id}` SHALL carry `access: { mode, level }` with level `use` or `admin`. `PATCH` and `DELETE /sources/{id}` stay `admin`. Deleting a source SHALL delete its grants with it and SHALL count and confirm dashboards exactly as today (an admin sees all). `GET`, `POST /sources/{id}/grants`, `DELETE /sources/{id}/grants/{grantId}` and `PATCH /sources/{id}/access` SHALL be `admin`; a source grant has level `use` only. `PATCH /sources/{id}/access` SHALL follow "A restricted source is not exposed through a dashboard" of `resource-access` (`409` `dashboards_open` unless `restrictDashboards` is true). `GET /sources` stays one unpaged list. A source connected after the migration SHALL be `open` unless `RESOURCE_ACCESS_DEFAULT=restricted`. Nothing in this requirement adds a way to write to a data source, and `GET /sources/{id}/schema?samples=n` keeps its `editor` minimum and the Settings switch.

#### Scenario: A restricted source in the list

- **GIVEN** an editor with no grant on a restricted source that has 3 dashboards, 1 of them visible to the editor through its own grant
- **WHEN** the editor lists sources and calls `GET /sources/{id}`
- **THEN** the source is absent from the list and the call is `404` `source_not_found`

#### Scenario: Source deletion

- **WHEN** an admin deletes a source that has grants and dashboards, confirming the number of dashboards shown
- **THEN** the source, its dashboards and its grants are gone and the audit has the `delete` entries of today

#### Scenario: Only use exists on a source

- **WHEN** `POST /sources/{id}/grants` has `level` `edit`
- **THEN** the answer is `400`
