## ADDED Requirements

### Requirement: The report names the HTTP status of an errored run

This requirement extends "A provider failure is an error" and "The report shows errored runs". An `error` run whose code is `provider_http_error` SHALL carry `error.status`, the result's `status`. Its `errorCodes` key SHALL be `provider_http_error <status>` (one space); every other code keeps the plain code as its key. `## Failures` and `## Error codes in errored runs` SHALL show the key as it is. Without a status the plain code is used.

#### Scenario: A quota

- **GIVEN** 2 cases, `--repeat 5`, and a provider that rejects 9 calls with `provider_http_error` status 429 and one with status 401
- **WHEN** the report is written
- **THEN** `errorCodes` is `{ "provider_http_error 429": 9, "provider_http_error 401": 1 }` over the cases, and the table holds the rows `| provider_http_error 429 | 9 |` and `| provider_http_error 401 | 1 |`

#### Scenario: A failure line

- **WHEN** one case is an `error` run with status 429
- **THEN** `## Failures` holds ``- `<id>`: error provider_http_error 429: <message>`` and `report.json` has `error.status` 429

#### Scenario: Other codes and old reports

- **WHEN** a run errors with `provider_timeout`, or an older record without a status is read
- **THEN** the key is `provider_timeout`, the table row and `compare` work as before, and `error` has no `status`

#### Scenario: No status

- **WHEN** a scripted provider rejects with `provider_http_error` and no `details`
- **THEN** the key is `provider_http_error` and the run is still an `error` run
