## ADDED Requirements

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
