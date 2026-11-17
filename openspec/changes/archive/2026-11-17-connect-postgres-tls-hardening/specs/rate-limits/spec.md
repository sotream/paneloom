## MODIFIED Requirements

### Requirement: Request limits

The service SHALL limit requests to `/api/v1` per actor with a sliding one-minute window: `RATE_LIMIT_REQUESTS` (default 600) for all routes, `RATE_LIMIT_MODEL` (default 20) additionally for `POST /api/v1/generate` and the widget `edit` route, and `RATE_LIMIT_SOURCE_TEST` (default 20) additionally for `POST /api/v1/sources/test` and `POST /api/v1/sources` (both open a connection to a host the caller names). `POST /api/v1/sources/test` SHALL also share one window for all actors, `RATE_LIMIT_SOURCE_TEST_GLOBAL` (default 60), taken after the per-actor window (`POST /api/v1/sources` SHALL NOT use it, so that a flood of probes cannot stop an admin from registering a source; it keeps its per-actor limit): a request that the per-actor window refuses SHALL NOT use a place in the shared one, so one actor cannot spend more than its own limit of it, and a request that passes the per-actor window and finds the shared one full SHALL be refused. The shared window exists because each API token is its own actor with its own window, and an admin can make any number of tokens. `0` turns a limit off; a non-integer or a value above 100000 is a configuration error naming the variable. A request over a limit SHALL be refused with `429`, `{"error":"rate_limited"}` and a `retry-after` header in whole seconds (at least 1), before the body is read and before any store or source access. The probes, the static app and the metrics port SHALL NOT be limited. Every limit is per replica; `docs/operations.md` SHALL say so, and that the number of probes that all replicas allow together is the number of replicas times `RATE_LIMIT_SOURCE_TEST_GLOBAL`, and that `POST /sources` is bounded per actor only. Refusals SHALL be counted in `paneloom_rate_limited_total{limit}` (the values of `limit` are `requests`, `model`, `source_test`, `source_test_global` (only `POST /sources/test` counts there) and `auth_failures`) and logged with the limit name and actor id only.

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

#### Scenario: The ceiling over all actors

- **GIVEN** `RATE_LIMIT_SOURCE_TEST=2`, `RATE_LIMIT_SOURCE_TEST_GLOBAL=3` and three admin tokens A, B and C
- **WHEN** A, B and C each send two `POST /sources/test` calls within a minute
- **THEN** the first three calls that reach the service succeed, the other three are `429` with `retry-after`, `paneloom_rate_limited_total{limit="source_test_global"}` is 3, and a `GET /sources` from each token still succeeds

#### Scenario: A refusal by the actor limit does not spend the ceiling

- **GIVEN** `RATE_LIMIT_SOURCE_TEST=1` and `RATE_LIMIT_SOURCE_TEST_GLOBAL=2`
- **WHEN** token A sends five `POST /sources/test` calls and then token B sends one
- **THEN** A's first call succeeds and the other four are `429` with `limit="source_test"`, and B's call succeeds

#### Scenario: Probes cannot block registration

- **GIVEN** `RATE_LIMIT_SOURCE_TEST_GLOBAL=2` and three admin tokens
- **WHEN** two tokens send one `POST /sources/test` each, a third token sends a third `POST /sources/test`, and then a `POST /sources` with a body that is valid is sent by a fourth token
- **THEN** the third test is `429` with `limit="source_test_global"` and the registration is not refused by the ceiling (it is `201`, or its own `422`), and `POST /sources` is still `429` with `limit="source_test"` after the per-actor limit of its token

#### Scenario: The ceiling is configured

- **WHEN** the service starts with `RATE_LIMIT_SOURCE_TEST_GLOBAL=0`, with `100001`, with `x` and with the variable unset
- **THEN** the first has no ceiling, the next two are a configuration error that names `RATE_LIMIT_SOURCE_TEST_GLOBAL`, and the last has the ceiling 60

#### Scenario: Refused before the body

- **WHEN** a request over a limit carries a body that is not JSON
- **THEN** the answer is `429`, not `400`

#### Scenario: Off and open

- **GIVEN** `RATE_LIMIT_REQUESTS=0`
- **WHEN** many requests are sent; and `/livez` is called any number of times in every configuration
- **THEN** none is limited
