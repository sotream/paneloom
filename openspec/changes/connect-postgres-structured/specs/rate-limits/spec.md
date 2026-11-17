## MODIFIED Requirements

### Requirement: Request limits

The service SHALL limit requests to `/api/v1` per actor with a sliding one-minute window: `RATE_LIMIT_REQUESTS` (default 600) for all routes, `RATE_LIMIT_MODEL` (default 20) additionally for `POST /api/v1/generate` and the widget `edit` route, and `RATE_LIMIT_SOURCE_TEST` (default 20) additionally for `POST /api/v1/sources/test` and `POST /api/v1/sources` (both open a connection to a host the caller names). `0` turns a limit off; a non-integer or a value above 100000 is a configuration error naming the variable. A request over a limit SHALL be refused with `429`, `{"error":"rate_limited"}` and a `retry-after` header in whole seconds (at least 1), before the body is read and before any store or source access. The probes, the static app and the metrics port SHALL NOT be limited. The limit is per replica; `docs/operations.md` SHALL say so. Refusals SHALL be counted in `paneloom_rate_limited_total{limit}` (the values of `limit` are `requests`, `model`, `source_test` and `auth_failures`) and logged with the limit name and actor id only.

#### Scenario: Over the limit

- **GIVEN** `RATE_LIMIT_REQUESTS=3`
- **WHEN** four authenticated requests arrive within a minute
- **THEN** the first three succeed and the fourth is `429` with `retry-after`; after the window passes (test clock) a request succeeds

#### Scenario: Model limit is separate

- **GIVEN** `RATE_LIMIT_MODEL=1`
- **WHEN** two generations and one `GET /dashboards` are sent
- **THEN** the first generation and the read succeed and the second generation is `429`

#### Scenario: The connection limit is separate

- **GIVEN** `RATE_LIMIT_SOURCE_TEST=2`
- **WHEN** three `POST /sources/test` calls and one `GET /sources` are sent within a minute
- **THEN** the first two tests and the read succeed, the third test is `429` with `retry-after`, and `paneloom_rate_limited_total{limit="source_test"}` is 1; with `RATE_LIMIT_SOURCE_TEST=0` none is limited

#### Scenario: Refused before the body

- **WHEN** a request over the limit carries a body that is not JSON
- **THEN** the answer is `429`, not `400`

#### Scenario: Off and open

- **GIVEN** `RATE_LIMIT_REQUESTS=0`
- **WHEN** many requests are sent; and `/livez` is called any number of times in every configuration
- **THEN** none is limited
