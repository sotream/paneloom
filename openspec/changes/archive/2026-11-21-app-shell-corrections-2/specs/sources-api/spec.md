## ADDED Requirements

### Requirement: A source lists how many dashboards use it

Every source of `GET /api/v1/sources` SHALL carry `dashboardCount`, an integer: the number of dashboards whose `source_id` is the source's, `0` for none. It SHALL be computed for the whole list by one `GROUP BY source_id` query (not one query per source) and SHALL NOT be limited by the page size of `GET /api/v1/dashboards`. Every dashboard is visible to every actor, so the count has no per-actor filter. `GET /api/v1/sources/{id}` and the other answers that return a source SHALL NOT carry it.

#### Scenario: More than 200 dashboards

- **GIVEN** a source with 201 dashboards and another with none
- **WHEN** `GET /api/v1/sources` is called
- **THEN** the first has `dashboardCount: 201` and the second `dashboardCount: 0`
