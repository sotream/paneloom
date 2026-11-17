## ADDED Requirements

### Requirement: Scheduler, mail, webhook and send-limit variables

For `serve` the configuration SHALL read these variables, each an empty-means-unset value validated at start with an error that names the variable and the range and never shows a secret:

- `SCHEDULER_ENABLED` (exactly `true` or `false`, default `true`), `SCHEDULER_CONCURRENCY` (integer 1 to 16, default 2), `JOBS_MAX` (integer 0 to 1000, default 100), `JOBS_MIN_PERIOD` (minutes, integer 1 to 1440, default 5), `JOBS_MISFIRE_GRACE` (minutes, integer 0 to 1440, default 360).
- `SMTP_HOST`, `SMTP_PORT` (integer 1 to 65535, default 587), `SMTP_TLS` (`starttls`, `tls` or `none`, default `starttls`), `SMTP_USER`, `SMTP_PASSWORD` and `SMTP_PASSWORD_FILE` (a secret as every other: both set is an error), `SMTP_FROM` (one address, no display name; required with `SMTP_HOST`), `SMTP_ALLOWED_DOMAINS` (a comma list of domains, each lower-cased; an entry with `@`, a space, a wildcard or no dot is an error), `SMTP_TIMEOUT` (seconds, 1 to 120, default 20). Any `SMTP_*` set without `SMTP_HOST` is an error; `SMTP_USER` needs a password and the reverse.
- `WEBHOOK_ALLOWED_HOSTS` (comma list of `host` or `host:port`; unset means webhooks are off), `WEBHOOK_ALLOWED_NETWORKS` (comma list of CIDRs or addresses inside the private or loopback ranges; unset means none), `WEBHOOK_TIMEOUT` (seconds, 1 to 60, default 10).
- `NOTIFY_EMAIL_PER_HOUR` (integer 0 to 1000000, default 100), `NOTIFY_EMAIL_PER_RECIPIENT_DAY` (0 to 100000, default 20), `NOTIFY_WEBHOOK_PER_HOUR` (0 to 1000000, default 120; per destination); `0` is off.
- `RATE_LIMIT_JOB_ACTIONS` (see `rate-limits`).

Every one SHALL be in `ENV_VARS` and in `docs/configuration.md` (the test that compares them passes), and `docs/configuration.md` SHALL state that no value of `SMTP_PASSWORD` or the webhook secrets is ever put in the repository, in an image or in an example. Other commands (`migrate`, `healthcheck`) SHALL NOT read them.

#### Scenario: Defaults

- **WHEN** `serve` starts with none of them set
- **THEN** the scheduler is on with concurrency 2, `JOBS_MAX` 100, minimum period 5 minutes, grace 360 minutes, email and webhooks are unavailable, the send limits are 100, 20 and 120

#### Scenario: A valid mail and webhook setup

- **WHEN** `serve` starts with `SMTP_HOST=smtp.example.test`, `SMTP_FROM=alerts@example.test`, `SMTP_USER=u`, `SMTP_PASSWORD_FILE=<a file>`, `WEBHOOK_ALLOWED_HOSTS=hooks.example.test`
- **THEN** it starts, email and webhooks are available, and the file's content is not in any message or log

#### Scenario: Problems

- **WHEN** it starts with `SMTP_PORT=587` alone, `SMTP_TLS=ssl`, `SMTP_USER=u` alone, `SMTP_PASSWORD` and `SMTP_PASSWORD_FILE` together, `WEBHOOK_ALLOWED_HOSTS=https://a.test`, `WEBHOOK_ALLOWED_HOSTS=10.0.0.1`, `WEBHOOK_ALLOWED_NETWORKS=169.254.0.0/16`, `JOBS_MIN_PERIOD=0`, `SCHEDULER_CONCURRENCY=17`
- **THEN** each exits `1` and stderr names that variable (never a secret value)
