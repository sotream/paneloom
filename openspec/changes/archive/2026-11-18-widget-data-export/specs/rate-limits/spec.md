## ADDED Requirements

### Requirement: Export limits

The service SHALL limit exports per actor with a sliding one-minute window, `RATE_LIMIT_EXPORT` (default 30, an integer from 0 to 100000, `0` off, another value a configuration error naming the variable), per replica and in addition to `RATE_LIMIT_REQUESTS`. A call to `POST /api/v1/dashboards/{id}/widgets/{widgetId}/export` over the limit SHALL be refused with `429` `{"error":"rate_limited"}` and `retry-after` (whole seconds, at least 1) before the body is read and before any store or source access, and counted as `paneloom_rate_limited_total{limit="export"}`. An export SHALL also take one run slot per actor and per source (`RUN_CONCURRENCY_ACTOR`, `RUN_CONCURRENCY_SOURCE`) and one unit of the source's hourly query budget, as a run does, so runs and exports share those ceilings; a refusal by a slot or the budget has the answers of a run (`429` `rate_limited` with `retry-after: 1`; `429` `budget_exceeded`).

#### Scenario: Over the window

- **GIVEN** `RATE_LIMIT_EXPORT=2`
- **WHEN** one actor exports three times within a minute, and also reads `GET /dashboards`
- **THEN** the third export is `429` with `retry-after` and the read succeeds; another actor's export succeeds; after the window (test clock) an export succeeds

#### Scenario: Refused before the body

- **WHEN** a call over the limit carries a body that is not JSON
- **THEN** the answer is `429`, not `400`

#### Scenario: Off

- **GIVEN** `RATE_LIMIT_EXPORT=0`
- **WHEN** many exports are sent
- **THEN** none is refused by this limit

#### Scenario: Bad value

- **WHEN** `RATE_LIMIT_EXPORT=-1` or `abc` is set
- **THEN** the start fails with a configuration error naming `RATE_LIMIT_EXPORT`
