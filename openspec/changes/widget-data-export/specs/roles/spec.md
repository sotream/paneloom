## ADDED Requirements

### Requirement: Exporting a widget's data needs viewer

`POST /api/v1/dashboards/{id}/widgets/{widgetId}/export` SHALL have an explicit row in the permission table with the minimum role `viewer`, so that anyone who can run a widget can export it. This is the case only because an export returns no row that a run does not return (the same query, the same hidden-column refusal, the same row cap and the same slots and budget); a change that lets an export return more than a run SHALL raise this row to `editor` in the same change. The guard SHALL run before the body is read and before any store or source access, as for every route, and a cookie session SHALL need the CSRF header.

#### Scenario: A viewer exports

- **WHEN** a `viewer` calls the export route for a DataTable with `format=csv`
- **THEN** the answer is `200` with a file

#### Scenario: No credential or no role

- **WHEN** the call has no credential, and then comes from an account whose role is `none`
- **THEN** the answers are `401` and `403` `no_access`, and no query runs

#### Scenario: CSRF

- **WHEN** a cookie session calls the route without `x-paneloom-csrf`
- **THEN** the answer is `403` `csrf` and no query runs

#### Scenario: The table is complete

- **WHEN** the test that enumerates every registered route and method runs
- **THEN** `POST /api/v1/dashboards/:id/widgets/:widgetId/export` has a row, `viewer`
