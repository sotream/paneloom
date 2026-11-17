## ADDED Requirements

### Requirement: A widget run has a hard maximum

`POST /api/v1/dashboards/:id/widgets/:widgetId/run` SHALL answer no later than `QUERY_TIMEOUT` plus 20 seconds after the source part starts, whatever the source does: at that time the run SHALL be aborted and answered `504` `query_timeout`, with an audit entry `timeout`. The limit covers the introspection, the connection, the main query and the extras.

#### Scenario: A source that stops answering during the whole run

- **GIVEN** `QUERY_TIMEOUT` 1 and a source that stops answering once the run starts
- **WHEN** the run is requested
- **THEN** the answer is `504` `query_timeout` after more than 15 s and less than 30 s, and an audit entry of status `timeout` is written

#### Scenario: A query that is never answered

- **GIVEN** `QUERY_TIMEOUT` 1 and a source that stops answering when the main query is sent
- **WHEN** the run is requested
- **THEN** the answer is `504` `query_timeout` in less than 12 s
