# runtime-configuration Specification

## Purpose
TBD - created by archiving change add-skeleton-and-container. Update Purpose after archive.

## Requirements

### Requirement: Environment variables

The application SHALL read its configuration only from environment variables. In this group it SHALL read exactly these:

| Variable | Required | Default | Valid values |
| --- | --- | --- | --- |
| `DATABASE_URL` (secret) | yes, for `serve` and `migrate` | none | a URL whose scheme is `postgres` or `postgresql` and that has a non-empty host or a non-empty `host` query parameter |
| `PORT` | no | `8080` | integer 1 to 65535, decimal digits only |
| `SHUTDOWN_TIMEOUT` | no | `30` | integer number of seconds, 1 to 600, decimal digits only |
| `LOG_LEVEL` | no | `info` | `fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent` |
| `AUTO_MIGRATE` | no | `false` | exactly `true` or `false` |

A variable that is set to the empty string SHALL be treated as not set. Unknown variables SHALL be ignored. Each command SHALL validate only the variables it uses: `serve` all of them, `migrate` `DATABASE_URL` and `LOG_LEVEL`, `healthcheck` only `PORT`.

#### Scenario: Defaults

- **GIVEN** only `DATABASE_URL` is set to a reachable, migrated database
- **WHEN** `paneloom serve` is started
- **THEN** it listens on port `8080`, logs at level `info`, and `AUTO_MIGRATE` behaves as `false`

#### Scenario: Port from environment

- **GIVEN** `PORT=9090`
- **WHEN** the service is started
- **THEN** `GET http://127.0.0.1:9090/livez` returns `200` and nothing listens on `8080`

#### Scenario: Empty means unset

- **GIVEN** `PORT=` (empty) and `LOG_LEVEL=` (empty)
- **WHEN** the service is started
- **THEN** it listens on `8080` and logs at `info`

#### Scenario: Other commands ignore unrelated variables

- **GIVEN** `PORT=abc` and a valid `DATABASE_URL`
- **WHEN** `paneloom migrate` is run
- **THEN** the configuration is accepted (the command does not fail because of `PORT`)

### Requirement: Fail-fast validation

Before opening any listener or database connection, a command SHALL validate its variables. On any problem it SHALL exit with code `1`, write nothing to stdout, and write to stderr a first line `paneloom: invalid configuration` followed by one line per problem, each starting with two spaces, the variable name and `: ` and a reason. All problems SHALL be reported in one run, not one at a time. The message SHALL NOT contain the value of a secret variable or the contents of a secret file.

#### Scenario: Missing required variable

- **GIVEN** `DATABASE_URL` and `DATABASE_URL_FILE` are both unset
- **WHEN** `paneloom serve` is run
- **THEN** it exits `1` within 2 seconds, stdout is empty, stderr starts with `paneloom: invalid configuration` and contains a line starting with `  DATABASE_URL: `, and no listener was opened

#### Scenario: Invalid values

- **WHEN** `paneloom serve` is run with, one case each, `PORT` set to `abc`, `0`, `65536`, `-1`, `8080.5`, `0x50`; `SHUTDOWN_TIMEOUT` set to `0`, `601`, `abc`; `LOG_LEVEL=loud`; `AUTO_MIGRATE` set to `yes`, `1`, `TRUE`; `DATABASE_URL` set to `mysql://u:p@h/db`, `not a url`, `postgres://`
- **THEN** every case exits `1` with stderr naming the offending variable on a line of the form `  NAME: reason`

#### Scenario: Boundary values are accepted

- **WHEN** `PORT` is `1` or `65535`, or `SHUTDOWN_TIMEOUT` is `1` or `600`, with the other variables valid
- **THEN** configuration validation passes

#### Scenario: Unix socket URL

- **GIVEN** `DATABASE_URL=postgres:///paneloom?host=/var/run/postgresql`
- **WHEN** configuration is validated
- **THEN** it is accepted

#### Scenario: All problems at once

- **GIVEN** `PORT=abc`, `LOG_LEVEL=loud` and no database variable
- **WHEN** `paneloom serve` is run
- **THEN** stderr contains three lines, one starting with `  PORT: `, one with `  LOG_LEVEL: ` and one with `  DATABASE_URL: `

#### Scenario: No secret in the error

- **GIVEN** `DATABASE_URL=mysql://user:s3cr3t-canary@host/db`
- **WHEN** `paneloom serve` is run
- **THEN** neither stdout nor stderr contains `s3cr3t-canary`

### Requirement: Secrets from files

Every secret variable (in this group `DATABASE_URL`) SHALL also be accepted as `<NAME>_FILE`, the path of a file whose contents are the value. Leading and trailing whitespace of the file contents SHALL be removed. Setting both `<NAME>` and `<NAME>_FILE` (both non-empty) SHALL be a configuration error. A file that does not exist, is not readable, is a directory or is empty after trimming SHALL be a configuration error that names the variable and the path, never the contents.

#### Scenario: Value from file

- **GIVEN** `DATABASE_URL_FILE` points to a file containing a valid URL and a trailing newline, and `DATABASE_URL` is unset
- **WHEN** the service is started against that database
- **THEN** `GET /readyz` returns `200`

#### Scenario: CRLF file

- **GIVEN** the file ends with `\r\n`
- **WHEN** the service is started
- **THEN** the same URL is used (no `\r` in the host or database name) and `GET /readyz` returns `200`

#### Scenario: Both set

- **GIVEN** `DATABASE_URL` and `DATABASE_URL_FILE` are both set
- **WHEN** `paneloom serve` is run
- **THEN** it exits `1` and stderr contains a line starting with `  DATABASE_URL: ` that mentions `DATABASE_URL_FILE`

#### Scenario: Unreadable file

- **GIVEN** `DATABASE_URL_FILE=/nonexistent/db-url`
- **WHEN** `paneloom serve` is run
- **THEN** it exits `1` and stderr contains `/nonexistent/db-url`

#### Scenario: Secret file contents never printed

- **GIVEN** `DATABASE_URL_FILE` points to a file containing `mysql://user:file-canary@h/db`
- **WHEN** `paneloom serve` is run
- **THEN** it exits `1` and neither stdout nor stderr contains `file-canary`

### Requirement: Configuration reference

`docs/configuration.md` SHALL document every variable in the table above with its default, valid values, whether it is a secret, and the `_FILE` form for secrets.

#### Scenario: Documented

- **WHEN** `docs/configuration.md` is read
- **THEN** it contains each of `DATABASE_URL`, `DATABASE_URL_FILE`, `PORT`, `SHUTDOWN_TIMEOUT`, `LOG_LEVEL`, `AUTO_MIGRATE`, and every variable name the configuration schema in the backend defines appears in it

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

### Requirement: Query cost guard variables

For `serve`, the configuration SHALL read `QUERY_MAX_COST` (an integer from 0 to 1000000000000, default `1000000`; `0` turns the cost limit off), `QUERY_MAX_ESTIMATED_ROWS` (an integer from 0 to 1000000000000, default `5000000`; `0` turns the rows limit off) and `EXPLAIN_TIMEOUT` (an integer number of seconds from 1 to 10, default `3`). A value that is not a plain integer in range is a configuration error that names the variable and the range ("QUERY_MAX_COST: must be an integer from 0 to 1000000000000 (0 is off)") and never the value of another variable. The three SHALL be listed in `docs/configuration.md` with their defaults and meaning, and in `ENV_VARS`. They are per replica and read at start. `migrate` and `healthcheck` do not read them.

#### Scenario: Defaults

- **WHEN** `serve` starts with none of the three set
- **THEN** the configuration has `maxCost` 1000000, `maxEstimatedRows` 5000000 and `explainTimeoutMs` 3000

#### Scenario: Off

- **WHEN** `serve` starts with `QUERY_MAX_COST=0` and `QUERY_MAX_ESTIMATED_ROWS=0`
- **THEN** it starts and the guard is off

#### Scenario: Invalid

- **WHEN** `serve` starts with `QUERY_MAX_COST=-1`, `QUERY_MAX_ESTIMATED_ROWS=1e6` or `EXPLAIN_TIMEOUT=11`
- **THEN** it exits `1` and stderr names that variable and its range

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

### Requirement: Join variables

For `serve`, the configuration SHALL read `QUERY_MAX_JOINS` (an integer from 0 to 4, default `4`; `0` turns joins off: no relation is read, offered to the model or accepted, and a query with `joins` is `join_disabled`) and `QUERY_INDEX_HINT_ROWS` (an integer from 0 to 1000000000000, default `100000`; `0` turns the index hint off, and the guard then asks for no plan nodes). A value that is not a plain integer in range is a configuration error that names the variable and the range ("QUERY_MAX_JOINS: must be an integer from 0 to 4 (0 is off)") and never the value of another variable. Both are per replica, read at start, and SHALL be listed in `docs/configuration.md` (the existing test keeps the file equal to the code's list). They follow the names and the style of `QUERY_MAX_COST` and `QUERY_MAX_ESTIMATED_ROWS`.

#### Scenario: Defaults

- **WHEN** `serve` starts with neither set
- **THEN** the configuration has `maxJoins` 4 and `indexHintRows` 100000

#### Scenario: Off

- **WHEN** `serve` starts with `QUERY_MAX_JOINS=0` and `QUERY_INDEX_HINT_ROWS=0`
- **THEN** it starts, introspection for runs asks for no relations and the guard asks for no nodes

#### Scenario: Invalid

- **WHEN** `QUERY_MAX_JOINS=5` or `QUERY_INDEX_HINT_ROWS=-1` or `QUERY_MAX_JOINS=two`
- **THEN** `serve` exits with a message that names the variable and its range, and never prints another variable's value

#### Scenario: The reference

- **WHEN** `docs/configuration.md` is compared with `ENV_VARS`
- **THEN** both variables are in each, with the same default and range

### Requirement: Variables of the security hardening

The service SHALL read `SOURCE_ALLOWED_NETWORKS` (comma list of CIDRs or addresses; unset means no narrowing; see `sources-api`) and `METRICS_HOST` (an IP address; default the value of `HOST`; see `metrics`). `docs/configuration.md` SHALL list both, and each invalid value SHALL stop the start with an error naming the variable.

#### Scenario: Listed and validated

- **WHEN** `SOURCE_ALLOWED_NETWORKS=x` and `METRICS_HOST=x` are set in turn
- **THEN** each start fails naming its variable, and both appear in `docs/configuration.md`

### Requirement: SECRET_KEY_PREVIOUS

The service SHALL read the optional `SECRET_KEY_PREVIOUS` (secret, also `SECRET_KEY_PREVIOUS_FILE` as in "Secrets from files") for `serve` and `rekey`: the key that decrypts values sealed before a rotation. An empty value SHALL count as unset. The start SHALL fail, naming the variable and never the value, for a value that is not 64 hex characters or base64 of 32 bytes, a weak one (as for `SECRET_KEY`) or one equal to `SECRET_KEY`. `docs/configuration.md` SHALL list it.

#### Scenario: Refused

- **WHEN** it is set to `x`, to a weak key and to the value of `SECRET_KEY` in turn
- **THEN** each start fails naming `SECRET_KEY_PREVIOUS` and the output holds no value

#### Scenario: Optional

- **WHEN** it is unset, empty, or a valid key different from `SECRET_KEY`
- **THEN** the service starts, and a stored value that opens with neither key does not stop it
