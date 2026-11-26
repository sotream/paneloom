## MODIFIED Requirements

### Requirement: The report names the HTTP status of an errored run

This requirement extends "A provider failure is an error" and "The report shows errored runs". An `error` run whose code is `provider_http_error` SHALL carry `error.status`, the result's `status`, and `error.providerCode`, the result's `providerCode` when it has one. Its `errorCodes` key SHALL be `provider_http_error <status> <providerCode>` when the provider code is known and `provider_http_error <status>` otherwise (single spaces); every other code keeps the plain code as its key. `## Failures` and `## Error codes in errored runs` SHALL show the key as it is. Without a status the plain code is used. A `provider_http_error` stays an `error` run whatever its provider code.

#### Scenario: A quota

- **GIVEN** 2 cases, `--repeat 5`, and a provider that rejects 9 calls with `provider_http_error` status 429 and one with status 401
- **WHEN** the report is written
- **THEN** `errorCodes` is `{ "provider_http_error 429": 9, "provider_http_error 401": 1 }` over the cases, and the table holds the rows `| provider_http_error 429 | 9 |` and `| provider_http_error 401 | 1 |`

#### Scenario: A failure line

- **WHEN** one case is an `error` run with status 429
- **THEN** `## Failures` holds ``- `<id>`: error provider_http_error 429: <message>`` and `report.json` has `error.status` 429

#### Scenario: A provider code

- **GIVEN** a provider that rejects 3 runs with `provider_http_error` status 400 and provider code `json_validate_failed`, and 2 runs with status 429 and provider code `rate_limit_exceeded`
- **WHEN** the report is written
- **THEN** `errorCodes` is `{ "provider_http_error 400 json_validate_failed": 3, "provider_http_error 429 rate_limit_exceeded": 2 }`, the table holds `| provider_http_error 400 json_validate_failed | 3 |`, `## Failures` holds ``- `<id>`: error provider_http_error 400 json_validate_failed: <message>``, `report.json` has `error.providerCode` `json_validate_failed`, and `summary.failed` is `0`

#### Scenario: Other codes and old reports

- **WHEN** a run errors with `provider_timeout`, or an older record without a status or a provider code is read
- **THEN** the key is `provider_timeout` (or the key the record had), the table row and `compare` work as before, and `error` has no `status` and no `providerCode`

#### Scenario: No status

- **WHEN** a scripted provider rejects with `provider_http_error` and no `details`
- **THEN** the key is `provider_http_error` and the run is still an `error` run
