## ADDED Requirements

### Requirement: Variables of the security hardening

The service SHALL read `SOURCE_ALLOWED_NETWORKS` (comma list of CIDRs or addresses; unset means no narrowing; see `sources-api`) and `METRICS_HOST` (an IP address; default the value of `HOST`; see `metrics`). `docs/configuration.md` SHALL list both, and each invalid value SHALL stop the start with an error naming the variable.

#### Scenario: Listed and validated

- **WHEN** `SOURCE_ALLOWED_NETWORKS=x` and `METRICS_HOST=x` are set in turn
- **THEN** each start fails naming its variable, and both appear in `docs/configuration.md`
