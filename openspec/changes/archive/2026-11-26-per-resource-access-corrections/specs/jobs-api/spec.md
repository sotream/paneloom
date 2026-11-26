## MODIFIED Requirements

### Requirement: Jobs follow the access of their dashboard

This requirement extends the living `jobs-api` with `resource-access`. `POST /alerts` and `POST /reports` SHALL need `edit` on the dashboard of the body (a dashboard the caller cannot see is `404 dashboard_not_found`, one they can see below `edit` is `403 forbidden`), checked before `widget_not_found`, `not_alertable` and the configuration issues, and SHALL store the creator's groups and role as `resource-access` says. `GET`, `PATCH`, `DELETE`, `POST .../run`, `POST .../test` and `GET .../runs` of a job SHALL need `edit` on its dashboard, and for `POST .../run` and `POST .../test` it is the caller's own row that is checked: the route loads the dashboard with the caller's actor and `need: "edit"` and hands that authorized row to the reading; the creator's level is asked only by the scheduler's claim and by Test (`409` `access_lost`, `resource-access`). Run now SHALL still run as the job's service actor and its result goes only to the caller. Lists SHALL contain only jobs of dashboards the caller can see at `edit` (an `admin` sees all); the predicate SHALL be in the `SELECT` before `ORDER BY ... LIMIT/OFFSET`, so a page, `next` and any count of an unpaged list cannot tell a hidden job from none. A caller who holds only `view` on a dashboard SHALL see an empty job list for it (the dashboard is visible, a job at `edit` is not), and `GET /alerts?dashboardId=<that dashboard>` SHALL answer `{ alerts: [], next: null }`, as for a dashboard with no alerts. The scheduler's claim SHALL pause a job as `resource-access` says (`access_lost`). The value `access_lost` SHALL be added to the `disabledReason` values of the alert and the report (`null`, `manual`, `creator_token_revoked`, `access_lost`) wherever the living `jobs-api` lists them, and `docs/api.md` SHALL list it with its meaning (the creator no longer has the access to a restricted dashboard that a job needs). The job view SHALL NOT show the stored creator groups, role or any grant; `createdBy` is `{ kind, label }` only. The routes of webhook destinations are unchanged.

#### Scenario: Create without edit

- **GIVEN** an editor with `view` on a dashboard
- **WHEN** the editor posts an alert for one of its widgets
- **THEN** the answer is `403` `forbidden` and no job is stored

#### Scenario: The view

- **WHEN** an editor with `edit` creates a report and reads it
- **THEN** the view holds no group, no role of the creator and no grant

#### Scenario: Run now and Test use the caller's row

- **GIVEN** an alert on a restricted dashboard created by one editor, and a second editor with an `edit` grant
- **WHEN** the second editor calls `POST /alerts/{id}/run` and `POST /alerts/{id}/test`
- **THEN** both are authorized by the second editor's own grant (an editor with no grant gets `404` `alert_not_found` for both, one with `view` gets `403` `forbidden`)

#### Scenario: A view holder lists no jobs

- **GIVEN** a restricted dashboard with two alerts and an editor with `view` on it
- **WHEN** the editor lists `GET /alerts` and `GET /alerts?dashboardId=<its id>`, and reads the dashboard
- **THEN** the dashboard is readable, both lists are empty with `next: null`, and the same holds for `GET /reports`

#### Scenario: Hidden jobs do not move a page

- **GIVEN** 30 alerts, 20 of them on a restricted dashboard that the caller cannot see
- **WHEN** the caller lists with `limit=5` until `next` is null
- **THEN** exactly the 10 visible alerts are returned in pages of at most 5, and no page is short because of a hidden row

#### Scenario: The paused job in the API

- **GIVEN** an alert paused for `access_lost`
- **WHEN** it is read
- **THEN** `enabled` is false, `disabledReason` is `access_lost`, and `docs/api.md` lists the value
