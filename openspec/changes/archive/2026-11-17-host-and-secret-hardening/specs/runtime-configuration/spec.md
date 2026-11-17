## ADDED Requirements

### Requirement: Placeholder and weak secrets are refused

For `serve`, `AUTH_TOKEN` SHALL be refused when it contains (case-insensitively) `dev-only`, `not-a-real`, `replace-me`, `changeme`, `change-me`, `your-token` or `your-secret`, or has fewer than 8 distinct characters; and `SECRET_KEY` SHALL be refused when its 32 decoded bytes have fewer than 8 distinct values (all zeros, one repeated byte, a short pattern), whether given as hex or base64, directly or through `*_FILE`. The startup error SHALL be `NAME: refused, <reason>; generate one with: openssl rand -hex 32 (value not shown)`, SHALL name the variable and SHALL NOT contain the value. The length and format rules stay. `migrate` and `healthcheck` do not read these variables and SHALL NOT refuse.

#### Scenario: The old Compose defaults

- **WHEN** `serve` starts with `AUTH_TOKEN=paneloom-dev-only-token` and `SECRET_KEY` of 64 zeros
- **THEN** it exits `1`, stderr names `AUTH_TOKEN` and `SECRET_KEY` with `openssl rand -hex 32`, and does not contain the token

#### Scenario: Patterns

- **WHEN** `SECRET_KEY` is `ab` repeated 32 times, `0123` repeated 16 times, or the base64 of 32 zero bytes, or `AUTH_TOKEN` is `t` repeated 32 times or `example-not-a-real-token-replace-me`
- **THEN** each is refused with the message above

#### Scenario: A generated value

- **WHEN** `AUTH_TOKEN` and `SECRET_KEY` are each the output of `openssl rand -hex 32`
- **THEN** the configuration is accepted
