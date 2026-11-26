## MODIFIED Requirements

### Requirement: Permission table

Every route under `/api/v1` SHALL require the minimum role in this table, enforced by one guard that runs after authentication and before body parsing and any store or source access; a role below the minimum SHALL give `403` `{"error":"forbidden"}` with the same body for every route. Roles are ordered `viewer` < `editor` < `admin`.

| Route | Minimum role |
| --- | --- |
| `GET /session`, `GET /sources`, `GET /sources/{id}`, `GET /sources/{id}/schema`, `GET /settings`, `GET /dashboards`, `GET /dashboards/{id}`, `GET /dashboards/{id}/versions`, `GET /dashboards/{id}/versions/{version}`, `POST /dashboards/{id}/widgets/{widgetId}/run` | `viewer` |
| `POST /dashboards`, `PUT /dashboards/{id}`, `DELETE /dashboards/{id}`, `POST /dashboards/{id}/revert`, `POST /dashboards/{id}/widgets/{widgetId}/edit`, `POST /generate` | `editor` |
| `POST /sources`, `POST /sources/test`, `POST /sources/csv`, `PUT /sources/{id}/csv`, `POST /sources/{id}/csv/preview`, `DELETE /sources/{id}`, `PUT /settings`, `GET /runs`, `GET/POST/DELETE /tokens` | `admin` |

A test SHALL enumerate every registered route and fail if one is missing from the table, so a new route cannot ship unguarded. `token` mode (the static token is `admin`) SHALL behave exactly as before. The role is the ceiling and the first check: access grants (`resource-access`) only narrow which dashboards and sources a role applies to, so a viewer's `GET /sources/{id}` can still be `404` for a source with no grant for them. A `403` SHALL happen before the body is read, so a `viewer` posting an invalid body to `POST /generate` gets `403`, not `400`.

#### Scenario: Viewer is read-only

- **WHEN** a `viewer` calls `GET /dashboards`, `POST /dashboards/{id}/widgets/{widgetId}/run`, `POST /sources`, `POST /generate` and `PUT /settings`
- **THEN** the first two succeed and the last three are `403`

#### Scenario: Editor cannot connect

- **WHEN** an `editor` calls `POST /sources`, `POST /sources/test` and `DELETE /sources/{id}`
- **THEN** all three are `403`; the same `editor` can generate and delete a dashboard

#### Scenario: Editor cannot replace a file

- **WHEN** an `editor` calls `PUT /sources/{id}/csv` and `POST /sources/{id}/csv/preview` with a CSV body
- **THEN** both are `403`, before the body is read, and nothing is loaded

#### Scenario: Table is complete

- **WHEN** the routes of the running application are listed
- **THEN** every route has a row, and a route added without a row fails the test

#### Scenario: Guard before body

- **WHEN** a `viewer` sends `POST /generate` with a body that is not JSON
- **THEN** the answer is `403`

## ADDED Requirements

### Requirement: Access grants never raise a role

This requirement extends "Permission table" of the living `roles`. The permission table SHALL keep its meaning: the minimum role of a route is checked first, before the body and any store access, and a grant (`resource-access`) SHALL NOT lower it or add a capability. The table SHALL gain these rows: `GET`, `POST /api/v1/dashboards/:id/grants`, `DELETE /api/v1/dashboards/:id/grants/:grantId`, `PATCH /api/v1/dashboards/:id/access`: `editor`; `GET`, `POST /api/v1/sources/:id/grants`, `DELETE /api/v1/sources/:id/grants/:grantId`, `PATCH /api/v1/sources/:id/access`: `admin`; `GET /api/v1/people`: `editor`. The test that enumerates every registered route and method SHALL find a row for each.

#### Scenario: The table is complete

- **WHEN** the test that enumerates every registered route and method runs
- **THEN** each route above has a row with the minimum role above

#### Scenario: A viewer with a manage grant

- **GIVEN** a viewer holding a `manage` grant
- **WHEN** the viewer calls `PATCH /api/v1/dashboards/{id}/access`
- **THEN** the answer is `403` `forbidden` before the dashboard is read

#### Scenario: CSRF and no credential

- **WHEN** a cookie session calls `POST /api/v1/dashboards/{id}/grants` without `x-paneloom-csrf`, and a call has no credential
- **THEN** the answers are `403` `csrf` and `401`, and nothing is stored
