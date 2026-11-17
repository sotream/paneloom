## MODIFIED Requirements

### Requirement: Delete

`DELETE /api/v1/dashboards/:id` SHALL remove the dashboard, all its versions, and answer `204`; the audit entries that refer to it stay (see `audit-log`) with `dashboardId` kept. The deletion SHALL write one audit entry of kind `delete`, status `ok`, with the actor, the source id, the dashboard id and the text "Deleted dashboard <title>", in the same transaction as the deletion (so neither happens alone); a request that finds no dashboard writes nothing. An unknown id is `404` `dashboard_not_found`.

#### Scenario: Audit of a delete

- **WHEN** an editor deletes a dashboard
- **THEN** `GET /api/v1/runs?kind=delete` (admin) lists one entry with the dashboard id, the text "Deleted dashboard <title>" and the editor as actor

#### Scenario: Delete

- **WHEN** a dashboard is deleted and fetched
- **THEN** the delete is `204`, the fetch `404`, and `GET .../versions` is `404` `dashboard_not_found`
