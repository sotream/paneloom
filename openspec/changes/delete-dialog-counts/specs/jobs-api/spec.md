## ADDED Requirements

### Requirement: Job counts for the delete dialogs

`GET /api/v1/dashboards/{id}/job-counts` SHALL answer `{ alerts, reports }`, the numbers of alerts and of reports of that dashboard, and `GET /api/v1/sources/{id}/job-counts` SHALL answer the same sums over all dashboards of the source. The dashboard route SHALL need `edit` on the dashboard, the check of `DELETE /dashboards/{id}` (a dashboard the caller cannot see is `404`, one they see below `edit` is `403`); the source route SHALL need `admin`, the check of `DELETE /sources/{id}`. Both SHALL count enabled and disabled jobs of any state, count with the visibility predicate of `GET /alerts` and `GET /reports` (`resource-access`), change nothing and write no audit row. Every other method SHALL answer `405` with `allow`. Both routes SHALL be in `GET /api/v1/openapi.json`.

#### Scenario: A dashboard with jobs

- **GIVEN** a dashboard with 2 alerts (one disabled) and 1 report
- **WHEN** an editor with `edit` calls `GET /dashboards/{id}/job-counts`
- **THEN** the answer is `{ "alerts": 2, "reports": 1 }`

#### Scenario: A source

- **GIVEN** a source with two dashboards, one with 1 alert and the other with 1 alert and 1 report
- **WHEN** an admin calls `GET /sources/{id}/job-counts`
- **THEN** the answer is `{ "alerts": 2, "reports": 1 }`

#### Scenario: No access

- **WHEN** a person with `view` on a dashboard calls its route, or an editor calls the source route
- **THEN** the answers are `403`, and nothing about the jobs is in them

#### Scenario: A dashboard the caller cannot see

- **WHEN** an editor with no grant on a restricted dashboard calls its route
- **THEN** the answer is `404` `dashboard_not_found`
