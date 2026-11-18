## ADDED Requirements

### Requirement: Jobs follow the access of their dashboard

This requirement extends the living `jobs-api` with `resource-access`. `POST /alerts` and `POST /reports` SHALL need `edit` on the dashboard of the body (a dashboard the caller cannot see is `404 dashboard_not_found`, one they can see below `edit` is `403 forbidden`) and SHALL record `authorized_by`. `GET`, `PATCH`, `DELETE`, `POST .../run`, `POST .../test` and `GET .../runs` of a job SHALL need `edit` on its dashboard; lists SHALL contain only jobs of dashboards the caller can see at `edit` (an `admin` sees all). The scheduler's claim SHALL pause a job as `resource-access` says (`access_lost`). The job view SHALL carry `authorizedBy` (`admin`, `owner` or `grant`), never a grant id or a principal. The routes of webhook destinations are unchanged.

#### Scenario: Create without edit

- **GIVEN** an editor with `view` on a dashboard
- **WHEN** the editor posts an alert for one of its widgets
- **THEN** the answer is `403` `forbidden` and no job is stored

#### Scenario: The view

- **WHEN** an editor with `edit` creates a report and reads it
- **THEN** `authorizedBy` is `grant` or `owner` and no id of a grant appears
