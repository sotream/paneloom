# generation-retries Specification

## Purpose
TBD - created by archiving change improve-generation-reliability. Update Purpose after archive.

## Requirements

### Requirement: Bounded retry of a generation

Generation SHALL try again, up to `GENERATE_ATTEMPTS` attempts in total (an integer from 1 to 5, default 2), while the result of an attempt has at least one widget that does not validate, SHALL stop at the first attempt whose widgets all validate, and SHALL return the attempt with the most valid widgets, the earlier one on a tie. An attempt is a whole generation call with its one repair. Generation SHALL NOT retry after a provider error (timeout, refused key, unreachable server, cancelled call), after a clarification, or when every widget is valid. Every attempt SHALL count against the token budget, SHALL be subject to the spacing of the provider and SHALL appear in the trace; the model rate limit counts the request, not each attempt.

#### Scenario: A second try succeeds

- **WHEN** the first attempt has an invalid widget and the second has none
- **THEN** the second is returned, and the trace has the entries of both attempts

#### Scenario: The best of the failed attempts

- **WHEN** the first attempt has three valid widgets of five and the second has two
- **THEN** the first attempt is returned

#### Scenario: A provider failure

- **WHEN** the first attempt fails with `provider_timeout`
- **THEN** there is no second attempt and the error is returned

#### Scenario: The limit

- **WHEN** `GENERATE_ATTEMPTS` is 1
- **THEN** generation behaves as it does today

#### Scenario: A bad setting

- **WHEN** `GENERATE_ATTEMPTS` is 0 or 6
- **THEN** the configuration is invalid and the error names `GENERATE_ATTEMPTS`
