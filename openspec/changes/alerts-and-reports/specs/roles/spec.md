## ADDED Requirements

### Requirement: Alerts, reports and webhook destinations have explicit roles

The permission table SHALL have an explicit row for each of these routes: `GET`, `POST /api/v1/alerts`, `GET`, `PATCH`, `DELETE /api/v1/alerts/:id`, `POST /api/v1/alerts/:id/run`, `POST /api/v1/alerts/:id/test`, `GET /api/v1/alerts/:id/runs`, the same seven for `/reports`, `GET /api/v1/webhooks` and `GET /api/v1/webhooks/:id`: minimum role `editor`; `POST /api/v1/webhooks`, `PATCH`, `DELETE /api/v1/webhooks/:id`, `POST /api/v1/webhooks/:id/rotate` and `POST /api/v1/webhooks/:id/test`: minimum role `admin`. A `viewer` SHALL be refused everywhere here (`403` `forbidden`): alerts and reports send data out of the service to people who may not be users, and recipient addresses are personal data, so these are not `viewer` routes. The guard SHALL run before the body is read and before any store or source access, a cookie session SHALL need the CSRF header, and the test that enumerates every registered route and method SHALL find a row for each. `Actor.kind` SHALL gain `job` for the service actor of a fire (`id` `job:<job id>`, role `viewer`, which never signs in and is never returned by the session route).

#### Scenario: The table is complete

- **WHEN** the test that enumerates every registered route and method runs
- **THEN** every route of `jobs-api` has a row, with the roles above

#### Scenario: Roles

- **WHEN** a viewer, an editor and an admin call `POST /alerts`, `GET /webhooks` and `POST /webhooks`
- **THEN** the viewer gets `403` on all, the editor gets `201`/`200`/`403`, the admin gets `201`/`200`/`201` (the first given a valid body)

#### Scenario: CSRF and no credential

- **WHEN** a cookie session calls `POST /alerts` without `x-paneloom-csrf`, and a call has no credential
- **THEN** the answers are `403` `csrf` and `401`, and nothing is stored
