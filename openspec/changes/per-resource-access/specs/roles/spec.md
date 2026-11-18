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
