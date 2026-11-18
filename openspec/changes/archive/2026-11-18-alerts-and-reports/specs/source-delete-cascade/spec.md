## ADDED Requirements

### Requirement: Deleting a source deletes the jobs of its dashboards

Deleting a source with its dashboards (`DELETE /api/v1/sources/{id}?dashboards=N`) SHALL delete, in the same transaction, the alerts and reports of those dashboards with their runs and pending deliveries (through the foreign key `ON DELETE CASCADE`); a destination is not touched. The count `N` the person confirms is of dashboards only; the dialog text that names the jobs is for the designer (pending).

#### Scenario: A source with jobs

- **GIVEN** a source with one dashboard that has an alert
- **WHEN** the source is deleted with `dashboards=1`
- **THEN** the source, the dashboard, the alert, its runs and its deliveries are gone, in one transaction
