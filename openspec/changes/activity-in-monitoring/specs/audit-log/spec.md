## ADDED Requirements

### Requirement: Reading the log by source

`GET /api/v1/runs` of "Reading the log" SHALL also take `sourceId=<uuid>` and answer only the entries with that source, combined with `dashboardId`, `kind`, `before` and `limit`. A value that is not a UUID is `400` `invalid_request` at `/sourceId`. An unknown or deleted source's id is not an error. The route stays `admin` only.

#### Scenario: One source

- **GIVEN** entries of two sources and one with no source
- **WHEN** `GET /api/v1/runs?sourceId=<first>` is sent
- **THEN** only the first source's entries are answered, its dashboards' queries included

#### Scenario: A bad value

- **WHEN** `GET /api/v1/runs?sourceId=abc` is sent
- **THEN** the answer is `400` `invalid_request` with the path `/sourceId`
