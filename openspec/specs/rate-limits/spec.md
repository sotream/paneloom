# rate-limits Specification

## Purpose
TBD - created by archiving change add-limits-and-metrics. Update Purpose after archive.

## Requirements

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

### Requirement: Failed authentication

A request that presents a credential (an `Authorization` header, or in `oidc` mode a session cookie) SHALL be refused with `429` and `retry-after` when its client address already has `RATE_LIMIT_AUTH_FAILURES` (default 10, `0` off) failures in the last minute, before any credential is compared, so a right credential waits for the window too. Otherwise it SHALL be authenticated, and one that does not authenticate SHALL be counted as a failure for its client address. A request that presents no credential (a signed-out page load in `oidc` mode) SHALL be `401` and SHALL NOT count. Successful requests SHALL NOT count. An IPv6 address SHALL be counted by its first 64 bits (its /64), an IPv4 address as it is. The `401` answer for a single failure SHALL be unchanged. The client address SHALL be the socket address, unless `TRUST_PROXY` (a comma list of CIDR ranges or the words `loopback` and `private`; default empty) is set and the connection comes from one of those networks, in which case it is the rightmost address in `x-forwarded-for` that is not in `TRUST_PROXY`. An `x-forwarded-for` from an untrusted peer SHALL be ignored. An invalid `TRUST_PROXY` is a configuration error.

#### Scenario: Guessing slows down

- **GIVEN** the default limit
- **WHEN** one address sends 10 wrong tokens, then another wrong token, then the correct token, and a different address sends the correct token
- **THEN** the ten are `401`, the eleventh and twelfth requests are `429` and no credential was compared for them, and the correct token succeeds from a different address

#### Scenario: Forwarded header from a stranger

- **GIVEN** `TRUST_PROXY` unset
- **WHEN** a client sends 10 wrong tokens, each with a different `x-forwarded-for`
- **THEN** the eleventh request is `429`

#### Scenario: Behind a trusted proxy

- **GIVEN** `TRUST_PROXY=10.0.0.0/8` and requests arriving from `10.0.0.5` with `x-forwarded-for: 203.0.113.9`
- **WHEN** failures accumulate
- **THEN** they are counted for `203.0.113.9`, not for the proxy

#### Scenario: No credential does not count

- **WHEN** one address sends 20 requests with no credential, then one wrong token, then the correct token; and a signed-in person makes 10 requests with a valid session
- **THEN** the 20 are `401`, the wrong token is `401`, the correct token is `200`, and the session requests are `200`

#### Scenario: IPv6 by /64

- **GIVEN** a limit of 3
- **WHEN** three wrong tokens come from `2001:db8:1:2::1`, `::2` and `::3`, and a fourth from `2001:db8:1:2:aaaa:bbbb:cccc:dddd`
- **THEN** the fourth is `429`; a wrong token from `2001:db8:1:3::1` is `401`

#### Scenario: Successes do not count

- **WHEN** 100 correct requests are sent from one address, then one wrong one
- **THEN** the wrong one is `401`

### Requirement: The app

The app SHALL show a fixed sentence for `429` ("Too many requests. Wait a moment and try again.") and SHALL NOT retry on its own. It SHALL NOT show server text.

#### Scenario: Fixed sentence

- **WHEN** the API answers `429` with a body containing `CANARY`
- **THEN** the screen shows the fixed sentence and not `CANARY`

### Requirement: Widget runs in flight

The service SHALL limit the widget runs in flight, per actor and per source, in memory (so per replica): `RUN_CONCURRENCY_ACTOR` (default 4) and `RUN_CONCURRENCY_SOURCE` (default 8); each an integer from 0 to 1000, `0` off, another value a configuration error naming the variable. A run is in flight from the check of the request until its answer is sent or the client leaves. A run over a cap SHALL be refused with `429`, `{"error":"rate_limited"}` and `retry-after: 1`, before a source budget unit is taken and before the source is touched, and SHALL be counted in `paneloom_rate_limited_total{limit}` with `limit` `run_actor` or `run_source` and logged with the limit name and actor id only. A slot SHALL be released on every way a run ends. The browser's limit of 4 runs at once is not a limit.

#### Scenario: Over the cap of an actor

- **GIVEN** the defaults and a widget whose query takes several seconds
- **WHEN** one actor starts 12 runs at once
- **THEN** 4 run and 8 are `429` with `retry-after`; after they end a new run is `200`

#### Scenario: Over the cap of a source

- **GIVEN** `RUN_CONCURRENCY_ACTOR=0` and `RUN_CONCURRENCY_SOURCE=3`
- **WHEN** 6 runs of one source start at once
- **THEN** 3 run and 3 are `429`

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

### Requirement: Limits on job actions and on sends

The service SHALL limit "run now" and "test send" (the routes `POST /api/v1/alerts/{id}/run`, `.../test`, `POST /api/v1/reports/{id}/run`, `.../test` and `POST /api/v1/webhooks/{id}/test`) per actor with one sliding one-minute window, `RATE_LIMIT_JOB_ACTIONS` (default 10, an integer from 0 to 100000, `0` off, another value a configuration error naming the variable), per replica and in addition to `RATE_LIMIT_REQUESTS`. A call over the limit SHALL be refused with `429` `{"error":"rate_limited"}` and `retry-after` before the body is read and before any store or source access, and counted as `paneloom_rate_limited_total{limit="job_action"}`. The send limits `NOTIFY_EMAIL_PER_HOUR`, `NOTIFY_EMAIL_PER_RECIPIENT_DAY` and `NOTIFY_WEBHOOK_PER_HOUR` SHALL be shared by all replicas through the budgets of the internal store, rolling windows of one hour, 24 hours and one hour, and SHALL fail closed (see `notification-delivery`); a refusal is counted as `paneloom_budget_rejected_total{budget="notify_email" | "notify_email_recipient" | "notify_webhook"}`. A fire's queries SHALL take the run slots and the source budget of the run path as a person's run does.

#### Scenario: Over the window

- **GIVEN** `RATE_LIMIT_JOB_ACTIONS=2`
- **WHEN** one actor calls `POST /alerts/{id}/run` three times within a minute and also reads `GET /alerts`
- **THEN** the third is `429` with `retry-after` and the read succeeds; another actor is not limited; after the window (test clock) a call succeeds

#### Scenario: Shared by replicas

- **GIVEN** `NOTIFY_WEBHOOK_PER_HOUR=2` and two replicas sending to one destination
- **WHEN** three deliveries are sent, whichever replica sends them
- **THEN** two are sent and the third is `blocked` with class `limit`

#### Scenario: Bad value

- **WHEN** `RATE_LIMIT_JOB_ACTIONS=-1` or `NOTIFY_EMAIL_PER_HOUR=abc` is set
- **THEN** the start fails with a configuration error naming the variable

### Requirement: A warning when a proxy is not trusted

When `TRUST_PROXY` is empty and `RATE_LIMIT_AUTH_FAILURES` is not `0`, the first request of the process whose socket address is private or loopback and that carries `x-forwarded-for` SHALL cause one `warn` log line, once per process, saying `TRUST_PROXY` is empty although requests arrive through a proxy and that failed sign-ins are counted for the proxy. The line SHALL hold no address and no header value. Behaviour of the limit SHALL NOT change.

#### Scenario: Behind an untrusted proxy

- **GIVEN** `TRUST_PROXY` empty
- **WHEN** two requests arrive from `10.0.0.5` with `x-forwarded-for: 203.0.113.9`
- **THEN** exactly one warning is logged and it contains neither address

#### Scenario: No warning

- **WHEN** requests arrive from `10.0.0.5` without `x-forwarded-for`, from `203.0.113.7` with it, or with `TRUST_PROXY=10.0.0.0/8` set
- **THEN** no warning is logged

### Requirement: Failed OIDC sign-ins

`GET /auth/callback` SHALL call the provider at most `RATE_LIMIT_AUTH_FAILURES` times a minute for one client address, not counting calls that end in a sign-in; `0` is no limit. Over the limit it SHALL NOT call the provider and SHALL refuse as `oidc-login` says, with `retry-after`, and count `paneloom_rate_limited_total{limit="auth_failures"}`. The count SHALL be apart from the one of "Failed authentication", and the client address SHALL be the one defined there.

#### Scenario: Made-up codes

- **GIVEN** `RATE_LIMIT_AUTH_FAILURES=3`
- **WHEN** one address completes four callbacks with a valid state and a code the provider refuses
- **THEN** each answers `302` to `/?notice=oidc_failed`, the provider got three token requests, the fourth answer has `retry-after`, and the metric is 1

#### Scenario: At the same time

- **GIVEN** the same limit
- **WHEN** one address sends ten such callbacks at once
- **THEN** the provider gets three token requests

#### Scenario: Sign-ins do not count

- **GIVEN** the same limit
- **WHEN** one address signs in five times
- **THEN** every sign-in sets a session cookie

#### Scenario: Other people are not affected

- **GIVEN** an address over the limit
- **WHEN** a signed-in person sends a request to `/api/v1` from it, and another address signs in
- **THEN** both succeed

#### Scenario: A callback that never reaches the provider

- **WHEN** callbacks with a wrong state or no login cookie are refused
- **THEN** they do not count

#### Scenario: Off, and after a minute

- **WHEN** the limit is `0`, or a minute has passed since the failures
- **THEN** the callback calls the provider again
