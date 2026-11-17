## MODIFIED Requirements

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

## ADDED Requirements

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
