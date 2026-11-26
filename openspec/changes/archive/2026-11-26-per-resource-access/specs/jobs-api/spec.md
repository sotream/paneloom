## MODIFIED Requirements

### Requirement: The routes

The API SHALL serve, under `/api/v1`: `GET` and `POST /alerts`; `GET`, `PATCH` and `DELETE /alerts/{id}`; `POST /alerts/{id}/run`; `POST /alerts/{id}/test`; `GET /alerts/{id}/runs`; the same seven for `/reports`; `GET` and `POST /webhooks`; `GET`, `PATCH` and `DELETE /webhooks/{id}`; `POST /webhooks/{id}/rotate`; `POST /webhooks/{id}/test`. Every other method on these paths SHALL answer `405` with `allow`. Bodies are JSON (at most 1 MiB, as every route; `415` and `413` as elsewhere), with only the documented keys (an unknown key is `400` at its path). An id that is not a UUID, is unknown, or belongs to a job on a dashboard the caller cannot see (`resource-access`) SHALL be `404` `alert_not_found`, `report_not_found` or `webhook_not_found`. Every route SHALL be in the OpenAPI document (`api/openapi.ts`), and the test that compares the document with the registered routes SHALL pass.

#### Scenario: The document

- **WHEN** `GET /api/v1/openapi.json` is read
- **THEN** every route above is in it with its methods, body keys and status codes, and the route-to-document test passes

#### Scenario: Unknown ids and methods

- **WHEN** `GET /alerts/not-a-uuid`, `GET /alerts/<unknown uuid>` and `PUT /alerts/<id>` are called
- **THEN** the answers are `404` `alert_not_found`, `404` `alert_not_found` and `405` with `allow`

## ADDED Requirements

### Requirement: Jobs follow the access of their dashboard

This requirement extends the living `jobs-api` with `resource-access`. `POST /alerts` and `POST /reports` SHALL need `edit` on the dashboard of the body (a dashboard the caller cannot see is `404 dashboard_not_found`, one they can see below `edit` is `403 forbidden`), checked before `widget_not_found`, `not_alertable` and the configuration issues, and SHALL store the creator's groups and role. `GET`, `PATCH`, `DELETE`, `POST .../run`, `POST .../test` and `GET .../runs` of a job SHALL need `edit` on its dashboard; lists SHALL contain only jobs of dashboards the caller can see at `edit` (an `admin` sees all). The scheduler's claim SHALL pause a job as `resource-access` says (`access_lost`). The job view SHALL NOT show the stored creator groups, role or any grant. The routes of webhook destinations are unchanged.

#### Scenario: Create without edit

- **GIVEN** an editor with `view` on a dashboard
- **WHEN** the editor posts an alert for one of its widgets
- **THEN** the answer is `403` `forbidden` and no job is stored

#### Scenario: The view

- **WHEN** an editor with `edit` creates a report and reads it
- **THEN** the view holds no group, no role of the creator and no grant
