# Configuration

Paneloom reads configuration only from environment variables and validates them at start. An empty
variable counts as unset; unknown variables are ignored. On any problem the command exits with code 1
and prints `paneloom: invalid configuration` followed by one line per problem on stderr.

| Variable | Secret | Required | Default | Valid values |
| --- | --- | --- | --- | --- |
| `DATABASE_URL` | yes | for `serve` and `migrate` | none | `postgres://` or `postgresql://` URL with a host (or a `host` query parameter for a unix socket) |
| `DATABASE_URL_FILE` | yes (path) | alternative to `DATABASE_URL` | none | path of a file containing the URL; surrounding whitespace is trimmed |
| `PORT` | no | no | `8080` | integer 1 to 65535 |
| `HOST` | no | no | `0.0.0.0` | IP address serve listens on (default 0.0.0.0, all interfaces). Set 127.0.0.1 to keep a local run off the network. |
| `SHUTDOWN_TIMEOUT` | no | no | `30` | integer seconds, 1 to 600 |
| `LOG_LEVEL` | no | no | `info` | `fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent` |
| `AUTO_MIGRATE` | no | no | `false` | exactly `true` or `false` |
| `AUTH_MODE` | no | no | `token` | `token` (the shared `AUTH_TOKEN` and API tokens, the default; the app signs in with `POST /auth/token-login` and keeps a session cookie, no token in the browser) or `oidc` (sign-in through your identity provider; see `docs/security.md`) |
| `AUTH_TOKEN` | yes | for `serve` in `token` mode; optional in `oidc` mode (then an admin break-glass credential) | none | 16 to 256 printable ASCII characters, no whitespace; also as `AUTH_TOKEN_FILE`; generate with `openssl rand -hex 32`. A placeholder (`dev-only`, `replace-me`, `not-a-real`, `changeme`...) or a value with fewer than 8 distinct characters is refused at startup |
| `OIDC_ISSUER` | no | `oidc` mode | none | `https://` URL of the issuer (`http://` only for `localhost` or `127.0.0.1`); its discovery document is fetched at start |
| `OIDC_CLIENT_ID` | no | `oidc` mode | none | client id registered with the issuer |
| `OIDC_CLIENT_SECRET` | yes | no | none | client secret (omit for a public client); also as `OIDC_CLIENT_SECRET_FILE` |
| `PUBLIC_URL` | no | `oidc` mode | none | origin people use, without a path; the redirect URI is `<PUBLIC_URL>/auth/callback`. Also the Host check: a request whose `Host` is neither this host (with its port) nor `localhost`, `127.0.0.1` or `[::1]` is answered `421`; unset means loopback only. Set it for any deployment reached by another name (`docs/security.md`) |
| `OIDC_SCOPES` | no | no | `openid profile` | space separated, must include `openid` |
| `OIDC_ROLE_CLAIM` | no | no | `groups` | name of the claim with the person's groups (a string or a list of strings) |
| `OIDC_GROUP_CLAIM` | no | no | the value of `OIDC_ROLE_CLAIM` | name of the claim whose values are the groups kept with the session for per-resource access (at most 32 of 100 characters, sorted, deduplicated, at most 2 400 bytes of JSON); only valid with `AUTH_MODE=oidc` |
| `OIDC_ROLE_MAP` | no | no | empty | `viewer=eng,editor=analytics,admin=platform`: role and group pairs; the highest match wins |
| `RESOURCE_ACCESS_DEFAULT` | no | no | `open` | `open` or `restricted`: the mode of dashboards and sources created from now on (a dashboard on a restricted source is always restricted); existing ones are not changed |
| `OIDC_DEFAULT_ROLE` | no | no | `none` | role when no group matches: `none`, `viewer`, `editor` or `admin`. `none` (the default): the person signs in, the app says "No access" and the API answers `403` `no_access` to everything. Set `viewer` to let every account of the provider read |
| `OIDC_PROVIDER_NAME` | no | no | `your identity provider` | label of the sign-in button, at most 40 characters |
| `SESSION_TTL` | no | no | `28800` | integer seconds, 300 to 86400 (a larger value stops the start); life of a sign-in session, in `token` and `oidc` mode (a token session also ends at its API token's expiry). In `oidc` mode the role and groups are those of the sign-in, so a change at the provider is seen at the next sign-in, one day at most |
| `SECRET_KEY_PREVIOUS` | no | for `serve` and `rekey` | none | The old `SECRET_KEY` during a rotation, same format and checks (and not equal to `SECRET_KEY`); also as `SECRET_KEY_PREVIOUS_FILE`; empty means unset. It only decrypts. Remove it after `paneloom rekey --dry-run` exits `0` (`docs/operations.md`) |
| `SECRET_KEY` | yes | for `serve` and `rekey` | none | 64 hex characters, or base64 of exactly 32 bytes (fewer than 8 distinct bytes, such as all zeros, is refused at startup); also as `SECRET_KEY_FILE`; encrypts stored source credentials, so keep it; to change it, follow "Rotating `SECRET_KEY`" in `docs/operations.md` |
| `SANDBOX_WRITER_URL` | yes | no | none | `postgres://` URL of the sandbox database, a role that may create schemas; also as `SANDBOX_WRITER_URL_FILE`; set together with the reader URL or not at all (CSV upload is off without them); not the internal store |
| `SANDBOX_READER_URL` | yes | no | none | same database, another role that only reads; also as `SANDBOX_READER_URL_FILE` |
| `QUERY_TIMEOUT` | no | no | `15` | integer seconds, 1 to 300; limit of one widget query |
| `QUERY_MAX_ROWS` | no | no | `10000` | integer, 1 to 100000; rows returned by one widget query |
| `QUERY_MAX_COST` | no | no | `1000000` | integer, 0 to 1000000000000 (`0` is off); a widget query whose planned cost (`EXPLAIN`, never run) is above it is refused before it runs (`422 query_too_expensive`); it does not apply to a MariaDB source, which gives no cost (its rows are still limited by `QUERY_MAX_ESTIMATED_ROWS`) |
| `QUERY_MAX_ESTIMATED_ROWS` | no | no | `5000000` | integer, 0 to 1000000000000 (`0` is off); the same for the most rows a sort, hash or window step of the plan must hold; both limits `0` sends no `EXPLAIN` |
| `QUERY_MAX_JOINS` | no | no | `4` | integer, 0 to 4 (`0` is off); the most joins one widget query may have. `0` turns joins off: no foreign key is read for a run, a copy or a save, and a query with `joins` is refused (`422 query_rejected` on a run, `422 invalid_dashboard` with `join_disabled` on a save). Per replica, read at start |
| `QUERY_INDEX_HINT_ROWS` | no | no | `100000` | integer, 0 to 1000000000000 (`0` is off); when a joined widget's plan reads a table in full that has at least this many rows and the foreign key that joins it has no index, the run answer carries `hints` with a `CREATE INDEX` text to read (a refused run also a `CREATE VIEW` text). The hint reads the plan of the one `EXPLAIN` the cost guard sends, so with both `QUERY_MAX_COST` and `QUERY_MAX_ESTIMATED_ROWS` at `0` (no `EXPLAIN`) there is no hint. Postgres sources only. Per replica, read at start |
| `EXPLAIN_TIMEOUT` | no | no | `3` | integer seconds, 1 to 10; how long the `EXPLAIN` of the guard may take (a timeout ends the run as `504 query_timeout`) |
| `RATE_LIMIT_REQUESTS` | no | no | `600` | integer requests per minute per actor, 0 to 100000; 0 is off. Per replica |
| `RATE_LIMIT_MODEL` | no | no | `20` | integer per minute per actor for generation and widget edits, 0 to 100000; 0 is off. Per replica |
| `RATE_LIMIT_SOURCE_TEST` | no | no | `20` | integer per minute per actor for `POST /api/v1/sources/test` and `POST /api/v1/sources` (both open a connection to a host the caller names), 0 to 100000; 0 is off. Per replica |
| `RATE_LIMIT_EXPORT` | no | no | `30` | integer per minute per actor for `POST /api/v1/dashboards/{id}/widgets/{widgetId}/export`, 0 to 100000; 0 is off. In addition to `RATE_LIMIT_REQUESTS`; an export also takes a run slot and a unit of the source budget. Per replica |
| `RATE_LIMIT_SOURCE_TEST_GLOBAL` | no | no | `60` | integer per minute over all actors for `POST /api/v1/sources/test` only (each API token is its own actor, so the per-actor limit alone does not bound an admin with many tokens), 0 to 100000; 0 is off. Per replica: with N replicas the total is N times this |
| `RATE_LIMIT_AUTH_FAILURES` | no | no | `10` | integer failed sign-ins per minute per client address (an IPv6 address counts by its /64), 0 to 100000; 0 is off. Only a request that presents a credential and fails counts (a signed-out page load does not); an address over the limit gets `429` before any credential is compared, so even a right one waits for the window. In `oidc` mode the same number limits, in a count of its own, the calls of `/auth/callback` to the provider that do not end in a sign-in; over it the person returns to the sign-in page |
| `RATE_LIMIT_JOB_ACTIONS` | no | no | `10` | integer per minute per actor for "run now" and "test send" of alerts, reports and webhook destinations, 0 to 100000; 0 is off. In addition to `RATE_LIMIT_REQUESTS`. Per replica |
| `SCHEDULER_ENABLED` | no | no | `true` | exactly `true` or `false`; `false` makes a replica API-only |
| `SCHEDULER_CONCURRENCY` | no | no | `2` | integer 1 to 16; jobs one replica runs at the same time |
| `JOBS_MAX` | no | no | `100` | integer 0 to 1000; the most alerts and reports together (paused ones count); 0 refuses every creation |
| `JOBS_MIN_PERIOD` | no | no | `5` | integer minutes 1 to 1440; the shortest period between two runs of a job |
| `JOBS_MISFIRE_GRACE` | no | no | `360` | integer minutes 0 to 1440; how late a report may still run after a missed slot |
| `SMTP_HOST` | no | no | unset (email unavailable) | a host name. Every other `SMTP_*` variable is an error without it |
| `SMTP_PORT` | no | no | `587` | integer 1 to 65535 |
| `SMTP_TLS` | no | no | `starttls` | `starttls` (refuses to send in clear), `tls` or `none` |
| `SMTP_USER` | no | no | unset | the account; needs a password, and a password needs it |
| `SMTP_PASSWORD` | yes | no | unset | the account's password; or use `SMTP_PASSWORD_FILE`, not both |
| `SMTP_PASSWORD_FILE` | yes (path) | alternative to `SMTP_PASSWORD` | unset | path of a file containing the password |
| `SMTP_FROM` | no | with `SMTP_HOST` | none | one address, with no display name |
| `SMTP_ALLOWED_DOMAINS` | no | no | empty (any) | comma list of domains (lower-cased; no `@`, space or wildcard) that recipients must belong to |
| `SMTP_TIMEOUT` | no | no | `20` | integer seconds 1 to 120 |
| `WEBHOOK_ALLOWED_HOSTS` | no | no | unset (webhooks off) | comma list of `host` or `host:port` (a name, no scheme, path or address; lower-cased, and one trailing dot is removed) |
| `WEBHOOK_ALLOWED_NETWORKS` | no | no | none | comma list of CIDR ranges or addresses inside the private or loopback ranges that a webhook may reach; an entry that holds a metadata address (`fc00::/7` and `fd00::/8` hold `fd00:ec2::254`) is refused |
| `SOURCE_ALLOWED_NETWORKS` | no | no | unset (no narrowing) | comma list of CIDR ranges or addresses; when set, every address a source host resolves to must lie in one entry, else `422 source_host_blocked`; an entry that holds a metadata address, or is not a CIDR or address, stops the start |
| `WEBHOOK_TIMEOUT` | no | no | `10` | integer seconds 1 to 60 |
| `NOTIFY_EMAIL_PER_HOUR` | no | no | `100` | integer 0 to 1000000 emails per rolling hour; 0 is off. Shared by replicas |
| `NOTIFY_EMAIL_PER_RECIPIENT_DAY` | no | no | `20` | integer 0 to 100000 emails to one recipient per rolling 24 hours; 0 is off. Shared by replicas |
| `NOTIFY_WEBHOOK_PER_HOUR` | no | no | `120` | integer 0 to 1000000 sends per destination per rolling hour; 0 is off. Shared by replicas |
| `TRUST_PROXY` | no | no | empty | comma list of CIDR ranges, addresses, `loopback` and `private`: the proxies whose `x-forwarded-for` is believed. Set it behind a proxy or Ingress (the Kubernetes example does) |
| `RUN_CONCURRENCY_ACTOR` | no | no | `4` | integer widget runs in flight per actor, 0 to 1000; 0 is off. A run over the cap gets `429` `rate_limited` with `retry-after`. Per replica |
| `RUN_CONCURRENCY_SOURCE` | no | no | `8` | integer widget runs in flight per source, over all actors, 0 to 1000; 0 is off. Per replica |
| `SOURCE_POOL_SIZE` | no | no | `8` | integer, 1 to 100; the most sessions one replica opens to one source database (one shared pool per source). Keep `replicas x SOURCE_POOL_SIZE` below the source's `max_connections` |
| `SOURCE_QUERY_BUDGET` | no | no | `0` | integer widget runs per source per rolling hour, 0 to 10000000; 0 is off. Shared by replicas |
| `MODEL_TOKEN_BUDGET` | no | no | `0` | integer model tokens per rolling 24 hours, 0 to 10000000; 0 is off. Shared by replicas |
| `METRICS_PORT` | no | no | unset (off) | integer 1 to 65535, not `PORT`; serves `GET /metrics` on its own port |
| `METRICS_HOST` | no | no | the value of `HOST` | IP address the metrics listener binds, used with `METRICS_PORT`; a name such as `localhost` is refused. When it is not loopback the service logs one warning, because the port has no authentication; set `127.0.0.1` on a single-host install |
| `STATIC_DIR` | no | no | `<install>/public` when it exists (`/app/public` in the image) | path of the built app to serve at `/`; must be an existing directory |

No value of `SMTP_PASSWORD` or of a webhook secret is ever put in the repository, in an image or in an example; the examples name a file or a Secret. These variables are read by `serve` only (`migrate` and `healthcheck` ignore them). Alerts and reports are not usable yet: the routes arrive in a later change.

## Docker Compose variables

`deploy/compose.yaml` reads its own variables, all prefixed `PANELOOM_`, from the shell or from `deploy/.env` (ignored by git;
write it once, never commit it), and passes each to the service under the name in the second column. The rules of the service
variable apply unchanged (the table above); Compose adds only the prefix and, for five of them, a refusal to start when unset.

| Compose variable | Service variable | Required | Default | Notes |
| --- | --- | --- | --- | --- |
| `PANELOOM_AUTH_TOKEN` | `AUTH_TOKEN` | yes, Compose refuses to start without it | none | 16 to 256 printable ASCII characters, no whitespace; placeholders and values with fewer than 8 distinct characters are refused at startup. Generate with `openssl rand -hex 32`; secret |
| `PANELOOM_SECRET_KEY` | `SECRET_KEY` | yes, Compose refuses to start without it | none | 64 hex characters or base64 of exactly 32 bytes (`openssl rand -hex 32`); weak values refused at startup. It decrypts the stored source credentials: keep it; secret |
| `PANELOOM_SECRET_KEY_PREVIOUS` | `SECRET_KEY_PREVIOUS` | no | empty (unset) | The old key, only while rotating (`docs/operations.md`); secret |
| `PANELOOM_PUBLIC_URL` | `PUBLIC_URL` | no | empty (loopback only) | the origin people open, `https://` or `http://`, no path, for example `https://<your host>`. Set it when the app is reached by a name other than `127.0.0.1` or `localhost`, otherwise the Host check answers `421` |
| `PANELOOM_DB_PASSWORD` | password in `DATABASE_URL`, and of the `paneloom` Postgres role | yes | none | `openssl rand -hex 16`; Compose refuses to start without it; secret |
| `PANELOOM_SANDBOX_WRITER_PASSWORD` | password in `SANDBOX_WRITER_URL` | yes | none | `openssl rand -hex 16`; Compose refuses to start without it; secret |
| `PANELOOM_SANDBOX_READER_PASSWORD` | password in `SANDBOX_READER_URL` | yes | none | `openssl rand -hex 16`; Compose refuses to start without it; secret |
| `PANELOOM_OLLAMA_HOST`, `PANELOOM_OLLAMA_MODEL`, `PANELOOM_MODEL_ALLOW_REMOTE`, `PANELOOM_MODEL_PROVIDER` | `OLLAMA_HOST`, `OLLAMA_MODEL`, `MODEL_ALLOW_REMOTE`, `MODEL_PROVIDER` | no | `http://ollama:11434`, `llama3.1:8b`, `false`, `ollama` | see `docs/model.md` |
| `PANELOOM_OPENAI_COMPAT_BASE_URL`, `_MODEL`, `_API_KEY`, `_TIMEOUT`, `_MIN_INTERVAL_MS`, `_MAX_TOKENS` | the same names without `PANELOOM_` | no | empty | a hosted model; the key is secret; see `docs/model.md` |
| `PANELOOM_ANTHROPIC_MODEL`, `_API_KEY`, `_EFFORT`, `_MAX_TOKENS`, `_TIMEOUT`, `_MIN_INTERVAL_MS` | the same names without `PANELOOM_` | no | empty | Claude; the key is secret; see `docs/model.md` |
| `PANELOOM_GENERATE_ATTEMPTS` | `GENERATE_ATTEMPTS` | no | empty (the service default) | 1 to 5; see `docs/model.md` |

Put placeholders such as `<your token>` in notes and tickets, never a real value. Every other service variable is set by editing
`environment:` in the Compose file, or in your own manifest (`deploy/k8s`, `deploy/ecs`).

## Secrets from files

Every secret variable `NAME` is also accepted as `NAME_FILE`, the path of a file with the value (for
Kubernetes Secret mounts and ECS secrets). Setting both is an error. A missing, unreadable, directory
or empty file is an error that names the variable and path, never the contents.

## Per command

`serve` validates all variables (including the model variables of `docs/model.md`), `migrate` validates `DATABASE_URL` and `LOG_LEVEL`, and
`healthcheck` validates only `PORT`.

## Migrations

`paneloom migrate` applies pending SQL migrations. Migrations are forward-only: fix a bad one with a
new migration. `AUTO_MIGRATE=true` makes `serve` do the same at start and exists for the Compose quick
start only.
