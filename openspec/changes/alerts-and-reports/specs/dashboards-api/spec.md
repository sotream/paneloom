## ADDED Requirements

### Requirement: Deleting a dashboard deletes its alerts and reports

`DELETE /api/v1/dashboards/{id}` SHALL, in the same transaction as the dashboard's deletion, delete the dashboard's alerts and reports with their runs and pending deliveries, and its audit entry of kind `delete` SHALL read "Deleted dashboard <title>" followed by ", and <n> alerts and reports" when `n` is above 0. A pending delivery of a deleted job that is already being sent MAY complete (at-least-once); none is started after the deletion.

#### Scenario: A dashboard with jobs

- **GIVEN** a dashboard with two alerts and one report
- **WHEN** it is deleted
- **THEN** the answer is `204`, the three jobs are gone, and the `delete` entry reads "Deleted dashboard <title>, and 3 alerts and reports"
