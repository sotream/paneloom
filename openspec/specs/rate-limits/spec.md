# rate-limits Specification

## Purpose
TBD - created by archiving change add-limits-and-metrics. Update Purpose after archive.

## Requirements

### Requirement: Request limits

The service SHALL limit requests to `/api/v1` per actor with a sliding one-minute window: `RATE_LIMIT_REQUESTS` (default 600) for all routes, and `RATE_LIMIT_MODEL` (default 20) additionally for `POST /api/v1/generate` and the widget `edit` route. `0` turns a limit off; a non-integer or a value above 100000 is a configuration error naming the variable. A request over a limit SHALL be refused with `429`, `{"error":"rate_limited"}` and a `retry-after` header in whole seconds (at least 1), before the body is read and before any store or source access. The probes, the static app and the metrics port SHALL NOT be limited. The limit is per replica; `docs/operations.md` SHALL say so. Refusals SHALL be counted in `paneloom_rate_limited_total{limit}` and logged with the limit name and actor id only.

#### Scenario: Over the limit

- **GIVEN** `RATE_LIMIT_REQUESTS=3`
- **WHEN** four authenticated requests arrive within a minute
- **THEN** the first three succeed and the fourth is `429` with `retry-after`; after the window passes (test clock) a request succeeds

#### Scenario: Model limit is separate

- **GIVEN** `RATE_LIMIT_MODEL=1`
- **WHEN** two generations and one `GET /dashboards` are sent
- **THEN** the first generation and the read succeed and the second generation is `429`

#### Scenario: Refused before the body

- **WHEN** a request over the limit carries a body that is not JSON
- **THEN** the answer is `429`, not `400`

#### Scenario: Off and open

- **GIVEN** `RATE_LIMIT_REQUESTS=0`
- **WHEN** many requests are sent; and `/livez` is called any number of times in every configuration
- **THEN** none is limited

### Requirement: Failed authentication

The service SHALL count failed credential checks per client address and, when `RATE_LIMIT_AUTH_FAILURES` (default 10, `0` off) failures happened in the last minute, refuse every further request to `/api/v1` from that address with `429` and `retry-after` before the credential is compared, so a correct credential does not pass until the window has moved. Successful requests SHALL NOT count. The `401` answer for a single failure SHALL be unchanged. The client address SHALL be the socket address, unless `TRUST_PROXY` (a comma list of CIDR ranges or the words `loopback` and `private`; default empty) is set and the connection comes from one of those networks, in which case it is the rightmost address in `x-forwarded-for` that is not in `TRUST_PROXY`. An `x-forwarded-for` from an untrusted peer SHALL be ignored. An invalid `TRUST_PROXY` is a configuration error.

#### Scenario: Guessing slows down

- **GIVEN** the default limit
- **WHEN** one address sends 10 wrong tokens and then the correct token
- **THEN** the ten are `401`, the eleventh request is `429`, and a different address with the correct token succeeds

#### Scenario: Forwarded header from a stranger

- **GIVEN** `TRUST_PROXY` unset
- **WHEN** a client sends 10 wrong tokens, each with a different `x-forwarded-for`
- **THEN** the eleventh request is `429`

#### Scenario: Behind a trusted proxy

- **GIVEN** `TRUST_PROXY=10.0.0.0/8` and requests arriving from `10.0.0.5` with `x-forwarded-for: 203.0.113.9`
- **WHEN** failures accumulate
- **THEN** they are counted for `203.0.113.9`, not for the proxy

#### Scenario: Successes do not count

- **WHEN** 100 correct requests are sent from one address, then one wrong one
- **THEN** the wrong one is `401`

### Requirement: The app

The app SHALL show a fixed sentence for `429` ("Too many requests. Wait a moment and try again.") and SHALL NOT retry on its own. It SHALL NOT show server text.

#### Scenario: Fixed sentence

- **WHEN** the API answers `429` with a body containing `CANARY`
- **THEN** the screen shows the fixed sentence and not `CANARY`
