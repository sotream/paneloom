## ADDED Requirements

### Requirement: A warning when a proxy is not trusted

When `TRUST_PROXY` is empty and `RATE_LIMIT_AUTH_FAILURES` is not `0`, the first request of the process whose socket address is private or loopback and that carries `x-forwarded-for` SHALL cause one `warn` log line, once per process, saying `TRUST_PROXY` is empty although requests arrive through a proxy and that failed sign-ins are counted for the proxy. The line SHALL hold no address and no header value. Behaviour of the limit SHALL NOT change.

#### Scenario: Behind an untrusted proxy

- **GIVEN** `TRUST_PROXY` empty
- **WHEN** two requests arrive from `10.0.0.5` with `x-forwarded-for: 203.0.113.9`
- **THEN** exactly one warning is logged and it contains neither address

#### Scenario: No warning

- **WHEN** requests arrive from `10.0.0.5` without `x-forwarded-for`, from `203.0.113.7` with it, or with `TRUST_PROXY=10.0.0.0/8` set
- **THEN** no warning is logged
