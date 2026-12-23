# Operations

## Probes and logs

The service has `/startupz`, `/livez` and `/readyz` (no token needed). `/readyz` reports the store and migrations. Where there is no HTTP probe (ECS, Docker) use `paneloom healthcheck`, which needs no curl in the image. Logs are structured JSON on stdout (`LOG_LEVEL`); requests are logged with the path without the query, never a credential.

The service writes a warning at start for each setup that is allowed but weak: token mode at a public address, `SMTP_TLS=none` (mail, and the SMTP password if one is set, can cross the network in clear text; use `starttls` or `tls` unless the relay is on a trusted network) and `SMTP_HOST` with an empty `SMTP_ALLOWED_DOMAINS` (any address may receive mail from an alert or a report).

### Behind an Ingress or a load balancer

The probes are for the kubelet, the orchestrator and the load balancer's health check, not for the public: `/readyz` runs a query against the store on every call and has no authentication, so a flood of it can fill the connection pool and mark every replica not ready. The Kubernetes example (`deploy/k8s/ingress.yaml`) routes only `/api`, `/auth`, `/assets`, `/`, `/index.html` and `/favicon.svg`; keep it that way when you add a rule, and do not route `/livez`, `/readyz` or `/startupz` from outside. The probes answer any `Host`, so a pod IP works. Everything else needs the `Host` to match `PUBLIC_URL` (set it, [security.md](security.md)): a `421` on every request after an upgrade means `PUBLIC_URL` is missing or names another host than the one the proxy forwards.

## Ending sessions

In `oidc` mode every cookie session is a row in `sessions` (`sid`, `person_id`, `expires_at`). To end all sessions of one person at once (a person removed at the provider, a copied cookie), find the id in `people` by label and run `DELETE FROM sessions WHERE person_id = '<id>';`. Their next request is `401` and they sign in again. Expired rows are removed at each sign-in. After the upgrade that added the table everyone signs in once: older cookies have no row.

## Migrations

`paneloom migrate` applies pending SQL migrations and is forward-only. Run it before a new version takes traffic: a Kubernetes Job (`deploy/k8s/migrate-job.yaml`), an init container, or an ECS one-off task with the command override `["migrate"]`. `AUTO_MIGRATE=true` is for the Compose quick start only: replicas would race. See [../deploy/README.md](../deploy/README.md).

## Per-resource access

Migration `0017_resource_access.sql` is additive. It adds `access` (default `open`) to `dashboards` and `sources`, `owner_id` and `owner_kind` to `dashboards` (the actor of the first version, NULL when there was none), the tables `dashboard_grants`, `source_grants` and `people`, the columns `created_by_groups` and `created_by_role` to `jobs`, and the audit kind `access`. Replicas of the previous version keep running while it is applied (the new columns have defaults, and they ignore the new tables); nothing becomes hidden and no list or answer changes. To check it after `paneloom migrate`:

```sql
SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1;        -- 17 or higher
SELECT access, count(*) FROM dashboards GROUP BY access;                     -- only open, unless you restricted some
SELECT access, count(*) FROM sources GROUP BY access;                        -- only open
SELECT count(*) FROM dashboards WHERE owner_id IS NULL;                      -- dashboards with no known owner; admins manage them
```

What to watch: `paneloom_access_denied_total{resource,verb}` ([Metrics and tracing](#metrics-and-tracing)) counts requests refused for access, a `404` of a lookup or a `403` by level. Each one writes one `info` line `access refused` with the actor id, the route template (`/api/v1/dashboards/:id`) and the status, never the id asked for; it writes no audit row. A steady count from one actor is a person or script probing ids or a person using a bookmark to something they no longer have access to; it is not an error of the service. Changes of access (grants, revokes, mode) are audit entries of kind `access` (`GET /api/v1/runs?kind=access`, admin), and a job paused because its creator lost access is a `job` entry `Paused job <kind>: access_lost`. `people` holds the id and display label of everyone who has signed in (no email address); it grows by one row per person and is only read by the grant picker.

## Backup and restore

### What a backup contains

All state is in the internal PostgreSQL database. A backup needs four things:

1. **A custom-format `pg_dump` of the application database.** It holds `sources` (with encrypted credentials), `dashboards`, `dashboard_versions`, `settings`, `audit` and `schema_migrations`, and every other table of `packages/backend/migrations`.
2. **The `SECRET_KEY`**, kept in a secret store apart from the dump. Credentials in `sources` are encrypted with it. The dump is useless for sources without the key it was written under: with another key the service still starts, but the source credential cannot be read (the answer is `internal_error`, the log says `secret_decrypt_failed`). Never store the key next to the dump. Keep each key with the backup it belongs to: after a rotation keep the old key with the older dumps (a dump written before `rekey` opens only with the key it was sealed under).
3. **The roles of the CSV sandbox.** A dump of one database holds no roles. With Compose they come from `deploy/postgres-init/01-sandbox.sh`; elsewhere take `pg_dumpall --globals-only` or create the two roles by hand (`docs/configuration.md`, `SANDBOX_WRITER_URL` and `SANDBOX_READER_URL`).
4. **The sandbox database `paneloom_sandbox`**, when CSV datasets matter (or upload the files again).

```sh
pg_dump --format=custom --file=paneloom.dump "$DATABASE_URL"
```

Schedule chosen by the owner for this installation: a daily `pg_dump` to object storage, kept for 14 days, with the `SECRET_KEY` stored separately. The scheduler, the storage and the retention belong to the operator's platform; Paneloom ships none of them and exports no metric for the age of a backup, so alert on the backup job itself.

### Restore into a new database

Restore into an empty database, never over the one that serves traffic. `--clean` drops objects first; do not use it against a database that is live. Use it only on a target that is already empty or lost.

```sh
createdb --maintenance-db="$ADMIN_DATABASE_URL" paneloom_restored
pg_restore --exit-on-error --no-owner --dbname="$RESTORED_DATABASE_URL" paneloom.dump
DATABASE_URL="$RESTORED_DATABASE_URL" paneloom migrate
DATABASE_URL="$RESTORED_DATABASE_URL" paneloom healthcheck readyz   # with the service started on the new database
```

Point `DATABASE_URL` of the running service at the new database only after these checks pass. If the dump was written by a version with fewer migrations, `paneloom migrate` applies the missing ones after the restore and the service becomes ready. Start it with the same `SECRET_KEY`, create the sandbox roles if CSV datasets matter, and check that a source lists and its schema loads.

### The tested restore

`scripts/restore-test.sh` proves the procedure on a throwaway PostgreSQL (digest-pinned, its own container names, removed in every case). It migrates a store, writes a source with a credential, a dashboard with two versions and an audit entry through the service, dumps the database, restores the dump into a new empty database, serves it with the same `SECRET_KEY` and checks that `/readyz` answers 200, that the dashboard and its versions read back equal, that the source lists and its credential decrypts, and that the audit entry is listed. It then serves the same store with another `SECRET_KEY` and checks that the credential is refused with an error and that no key, credential or token is in the answer or the log. It exits non-zero on any failed check. `scripts/test-restore-test.sh` shows that it fails on a missing, empty, truncated or invalid dump and leaves no container behind. The CI job `restore` runs both. For the sandbox it checks nothing: the roles are the operator's to create.

Run it yourself with `pnpm build && bash scripts/restore-test.sh` (Docker, Node 26, `jq` and `curl` needed). It does not replace one drill on your real backup tooling and platform, with the time it took written down: that is a gate of [go-live.md](go-live.md).

## Replicas

The service is stateless, so any number of replicas can run behind a load balancer. Credentials are checked per request and a sign-in session is a sealed cookie, so replicas share no session store (a sign-in cookie opens only under the current `SECRET_KEY`, so every replica needs the same current key; during a rotation also the same `SECRET_KEY_PREVIOUS`). Each replica holds its own connection pools; size PostgreSQL connections accordingly. Stop timeout of the orchestrator must stay above `SHUTDOWN_TIMEOUT`.

## Limits

`QUERY_TIMEOUT` (default 15 s) cancels one widget query on the server; `QUERY_MAX_ROWS` (default 10000) caps the rows one query returns, and the app says when a widget shows only the first rows. Each replica keeps one pool per source with at most `SOURCE_POOL_SIZE` (default 8) sessions to it, shared by all runs; it closes after 5 idle minutes, when the source is deleted or changes, and on shutdown. Size the pools together with the source's `max_connections`: `replicas x SOURCE_POOL_SIZE` per source. Model calls are limited by `OLLAMA_TIMEOUT`.

### Heavy queries are refused before they run

Before a widget query runs, the service asks the source for the planner's estimate of that same statement (`EXPLAIN (FORMAT JSON)`, never `ANALYZE`, in the same read-only session, so the query itself is not run) and refuses it with `422 query_too_expensive` when the estimate is over a limit. Two numbers are compared: the plan's total cost (`QUERY_MAX_COST`, default `1000000`) and the most rows one sort, hash, window or materialize step must hold (`QUERY_MAX_ESTIMATED_ROWS`, default `5000000`). `0` turns a limit off; both `0` sends no `EXPLAIN` at all. `EXPLAIN_TIMEOUT` (default 3 s, at most 10) bounds the `EXPLAIN` alone. The limits are per replica and read at start, like `QUERY_TIMEOUT`. They apply to every widget run (a Filter's value list included) and to the extra aggregates of a run, which are skipped when refused; CSV sources use them too and never reach the defaults (a 1 000 000-row file costs about 20 000 to scan and about 70 000 to sort). A refused run still counts against `SOURCE_QUERY_BUDGET`.

The estimate is not a bound: with missing or stale statistics it can be far off in either direction, so the guard complements `QUERY_TIMEOUT`, `QUERY_MAX_ROWS` and the caps and does not replace them. A cost is in the planner's own units (about one sequential page read), so a number is comparable only on one server. An `EXPLAIN` that times out ends the run as `504 query_timeout` (a source that cannot plan a query in three seconds will not run it in fifteen); an estimate that cannot be read (an unexpected SQLSTATE, an answer that is not the expected JSON) does not stop the query: it runs under its own limits, the log says `cost guard unavailable` at most once a minute per source (a SQLSTATE or a fixed reason, never SQL) and `paneloom_query_guard_total{result="unavailable"}` counts it.

Tuning: run `EXPLAIN (FORMAT JSON)` on the slow query, compare its `Total Cost` with its real duration, and set `QUERY_MAX_COST` to the cost of the heaviest query that is acceptable. The refusal and its audit entry (status `refused`, text "Estimated cost ..., ... rows held ...") say the numbers that were refused.

Joined widgets and `QUERY_INDEX_HINT_ROWS` (default `100000`, `0` is off, PostgreSQL sources): a joined widget goes through the guard like any other, and its plan is the one the guard already read (no second `EXPLAIN` is sent, and none is sent when both limits are `0`). When the plan reads a table of the query in full that has at least that many rows and the foreign key that joins it has no index, the run answer (and a `422 query_too_expensive` body) carries `hints.indexes`, each with the table, the key columns, the planner's row count and a `CREATE INDEX CONCURRENTLY` text; a refusal also carries `hints.view` with a `CREATE VIEW` text over the widget's own `FROM` and joins. The texts are for a person to read and run: the service never runs them, builds them only from the source's own table and column names (a name outside letters, digits, `_`, `$`, space and hyphen, or over 63 characters, gets no text), and names no hidden column. A missing index never refuses a query. A full scan is also what an aggregate over a whole table does, so the hint is a heuristic. No plan, node type or index name is in an answer, an audit entry, a log line or a metric.

The server cancels a query at `QUERY_TIMEOUT`, but a server that stops answering cannot do that, so the service also gives up on its side: it drops the connection after `QUERY_TIMEOUT` plus 5 seconds (2 seconds after the client goes away), and a widget run, whatever it is waiting for, answers `504` `query_timeout` no later than `QUERY_TIMEOUT` plus 20 seconds. Source connections use TCP keepalive.

### Rate limits

Each replica counts requests per minute: `RATE_LIMIT_REQUESTS` (default 600) for all of `/api/v1` and `RATE_LIMIT_MODEL` (default 20) for generation and widget edits, and `RATE_LIMIT_EXPORT` (default 30) for the download of a widget's data (`POST .../widgets/{widgetId}/export`; a file costs more than a JSON answer, and a loop of downloads is what a copy-everything script looks like), and `RATE_LIMIT_SOURCE_TEST` (default 20) for `POST /sources/test` and `POST /sources`, which open a connection to a host the caller names. `POST /sources/test` is also limited over all actors by `RATE_LIMIT_SOURCE_TEST_GLOBAL` (default 60 a minute), because each API token is its own actor; `POST /sources` is bounded per actor only, so a flood of probes cannot stop an admin from registering a source. All limits are per replica: with N replicas the probes that all of them allow together are N times `RATE_LIMIT_SOURCE_TEST_GLOBAL`. What stays open: an admin can still probe at that rate, and the reasons of a failed connection (`host_unreachable`, `auth_failed`, ...) tell whether a host answers and speaks PostgreSQL; the reasons are an oracle by design, because the dialog needs them (see [threat-model.md](threat-model.md)). Failed sign-ins are counted per client address (IPv6 by its /64): after `RATE_LIMIT_AUTH_FAILURES` (default 10) failures in a minute, every request from that address that presents a credential gets `429`, before the credential is compared, until the window moves (a right credential waits too). A request that presents no credential (a signed-out page load) is a plain `401` that does not count. Widget runs and exports in flight are capped per actor (`RUN_CONCURRENCY_ACTOR`, default 4) and per source (`RUN_CONCURRENCY_SOURCE`, default 8): a run over a cap gets `429` with `retry-after: 1`. `0` turns a limit off. A refusal is `429` `{"error":"rate_limited"}` with `retry-after`. The probes, the app files and the metrics port are never limited.

The counters live in each process, so with N replicas the real limit is up to N times the setting; put a limit in your proxy when you need an exact number. Behind a proxy or load balancer set `TRUST_PROXY` to its network (`TRUST_PROXY=10.0.0.0/8`, or `private`); without it every client looks like the proxy and shares one failed-sign-in window. Do not set it wider than your proxies: a client could then choose its own address. With `TRUST_PROXY` empty, the first request from a private or loopback address that carries `x-forwarded-for` makes the service log one `warn` line (once per process, no address): `TRUST_PROXY is empty but requests arrive through a proxy`. Set `TRUST_PROXY` to the proxy network and restart.

### Exports

A download of a widget's data (CSV or Excel, `POST .../widgets/{widgetId}/export`) runs the widget's one query like a run, so it takes a run slot (`RUN_CONCURRENCY_ACTOR`, `RUN_CONCURRENCY_SOURCE`) and one unit of the source's hourly budget, writes one audit entry of kind `export`, and counts in `paneloom_runs_total{kind="export"}` and `paneloom_source_queries_total`. The rows are held in memory as for a run (at most `QUERY_MAX_ROWS`); the file is built in chunks of 500 rows with a yield between chunks, the Excel parts are compressed asynchronously, and the run slot is held until the file is sent. Measured once (Node 24 on a laptop, a table of 10 000 rows by 8 columns, one export at a time, resident memory of the service sampled every 5 ms, `ps`): the process was at 97 MB idle; a run of the widget raised it to 120 MB (the answer is 1.9 MB of JSON); the first CSV (1.1 MB) to 134 MB, that is about 14 MB over the state before it, and the first Excel file (0.49 MB) by about 43 MB (177 MB); repeated, 7 MB and 32 MB. Resident memory does not fall back at once (the garbage collector decides), so read these as a rough size: an Excel export of this size holds tens of MB while it is written. At most `RUN_CONCURRENCY_SOURCE` (default 8) exports of one source run at once per replica. `GET /livez` kept answering within 250 ms during these exports (a test polls it every 10 ms). Cut results are signalled by the header `X-Paneloom-Truncated: true`, not by an error.

### Budgets

`SOURCE_QUERY_BUDGET` bounds widget runs against one source per rolling hour, and `MODEL_TOKEN_BUDGET` bounds model tokens (input plus output, as the provider reports them) per rolling 24 hours. Both are off by default because a sensible number depends on your data and model. They are counted in the internal store, so all replicas share them, in one-minute steps. An exhausted budget answers `429` `{"error":"budget_exceeded","budget":"source_queries"|"model_tokens"}` with `retry-after` and writes an audit entry with status `rejected`. A model call reserves tokens before it starts (8000, or the whole budget when that is smaller) and the reservation is replaced by the usage the provider reports when it ends, so calls that arrive together cannot all pass: the budget can be passed only by the part of one call that is larger than its reservation. A failed call, and a provider that reports no usage, count 0 (the log says so once). The model token budget fails closed: when the count cannot be read or written the call is refused with `503` `{"error":"budget_unavailable"}` and `retry-after` before the model is called (the log has `budget count unavailable`); when the budget is off the store is not asked. A process that dies during a call leaves its reservation counted for up to 24 hours. The source query budget fails open: if its count cannot be written the run goes ahead and the log says so.

## Jobs: alerts and reports

Alerts and scheduled reports run inside the service; there is no separate worker. Every replica of `serve` with `SCHEDULER_ENABLED` not `false` runs the scheduler loop after the store answers and migrations have run (a replica that is only an API can set `SCHEDULER_ENABLED=false`; a dedicated worker is the same image with it on). Nothing needs a leader.

**Replicas, the lease and the takeover.** Every 5 seconds (with up to 1 second of jitter) a replica claims at most `SCHEDULER_CONCURRENCY` (default 2) minus its running fires of the jobs that are due, with one statement that locks the rows `FOR UPDATE SKIP LOCKED`, so two replicas never hold one job and none waits for the other. The claim sets a lease of `QUERY_TIMEOUT` plus 60 seconds and the replica extends it every third of its length while the fire runs. The result of a fire (the state, the run record, the notifications to send and the next slot) is written in one transaction that first checks the replica still holds the lease; a replica that stalled past its lease finds its commit refused, writes nothing and sends nothing (`paneloom_scheduler_claims_total{result="lost"}`). A job whose replica died or hung is claimed by another one at most one lease plus one tick after its lease ends (about `QUERY_TIMEOUT` plus 65 seconds, 80 seconds with the default `QUERY_TIMEOUT`), and its slot is worked from the start (`result="takeover"`). Whether a job is due and whether a lease is alive is decided by the store's clock, so skew between replicas cannot make a job run twice or never. The local clock is used only for the webhook timestamp header, the email `Date` header and metrics; keep NTP on, because a receiver rejects a webhook that is more than five minutes off.

**Missed runs.** A job that was due while nothing ran is not replayed. An alert runs one check at once, counted as one check, and goes on from the first slot after now. A report runs only its latest missed slot, and only when it is at most `JOBS_MISFIRE_GRACE` minutes (default 360) late; otherwise a run with status `skipped` is recorded, nothing is sent and the next slot is taken. Pausing a job and resuming it, or changing its schedule, sets the next slot from now.

**Cost: set `SOURCE_QUERY_BUDGET` before enabling jobs.** A job's query goes through the run path, so it takes a run slot and one unit of the source's hourly budget like a person's run. With the defaults 100 alerts every 5 minutes is 28,800 one-row queries a day across all replicas. `SOURCE_QUERY_BUDGET` is off by default; set it to a number you accept before you create alerts, and watch `paneloom_budget_rejected_total{budget="source_queries"}`. A fire that finds the source's slots full or its budget spent is retried (see below) and takes no unit while it is refused. The other bounds are `JOBS_MAX` (default 100), `JOBS_MIN_PERIOD` (default 5 minutes), one query per alert fire and at most 12 per report.

**Retries and the history.** A fire that fails for a transient reason (`source_unreachable`, `query_timeout`, `budget_exceeded`, a busy run slot) is tried up to 3 times, 30 seconds and 2 minutes apart, inside the same slot; a failure that cannot change (a hidden column, a rejected or too heavy query, a removed widget, a value that is not a number, a cut result) is not retried. A slot that ends in a failure is one run with status `error` and a class and counts one failed fire; three failed fires in a row put an alert in `error` (one notice). `GET /api/v1/alerts/{id}/runs` shows the last 100 runs of a job.

**Sending.** Notifications are rows in `deliveries`, written in the same transaction as the state change and sent by any replica's worker (`FOR UPDATE SKIP LOCKED`, a lease of its own). A delivery is tried up to 5 times, 1 minute, 5 minutes, 30 minutes and 2 hours apart; a permanent failure (a webhook `4xx` other than 408 and 429, any redirect, a certificate failure, a blocked address, an SMTP `5xx`) ends it at once; a delivery older than 24 hours is dropped (`stale`). It is **at least once**: after a crash between the send and the update, another replica sends it again with the same delivery id and body. Each final outcome writes an audit entry of kind `notify` and counts in `paneloom_notifications_total`; the audit entry and the log hold a class, never an address, a URL or a body. The send limits `NOTIFY_EMAIL_PER_HOUR` (100), `NOTIFY_EMAIL_PER_RECIPIENT_DAY` (20) and `NOTIFY_WEBHOOK_PER_HOUR` (120, per destination) are shared by all replicas, are rolling windows and fail closed: a send over a limit, or one whose count cannot be read, is `blocked` (class `limit`) and retried by the same schedule; `paneloom_budget_rejected_total{budget="notify_email"|"notify_email_recipient"|"notify_webhook"}` counts it. A test send takes the same units.

**Shutdown.** On SIGTERM or SIGINT the scheduler and the delivery worker stop claiming at once and let running fires and sends finish for 80 percent of `SHUTDOWN_TIMEOUT`; what is still running is then aborted (the source query is cancelled), its lease is set to now and another replica runs the slot. Running fires count in the in-flight count that decides when the process exits, so keep `SHUTDOWN_TIMEOUT` above `QUERY_TIMEOUT` plus a few seconds. `/readyz` does not depend on the scheduler.

**Secrets.** A webhook URL and secret are sealed with `SECRET_KEY` and the row id, so a `SECRET_KEY` that cannot open them (changed without `SECRET_KEY_PREVIOUS`) makes the destination unreadable: its deliveries fail with `secret_unreadable` (the list still shows it, and the log names the destination id only). Rotate the key as in "Rotating `SECRET_KEY`" above; a destination that stays unreadable is created again, or its secret is rotated after entering the URL again. To rotate a webhook secret without losing a message, call `POST /api/v1/webhooks/{id}/rotate`, give the new secret to the receiver within 24 hours (requests carry two signatures meanwhile), and the old one is removed from the store after that. The SMTP password lives only in the environment (`SMTP_PASSWORD` or `SMTP_PASSWORD_FILE`); change it there and restart.

**Series and rules.** The job series are in the table below; `PaneloomSchedulerLate` and `PaneloomNotificationsFailing` are in the rules file. A migration for jobs (`0016`) is additive, so replicas of the previous version keep running during a rolling update; they ignore the new tables.

## Metrics and tracing

Set `METRICS_PORT` to serve `GET /metrics` (Prometheus text format) on a second port. It must differ from `PORT`; unset means off. The main port never serves it. The port has no authentication: keep it inside your network (the Kubernetes manifests and Compose do not publish it). It binds `METRICS_HOST` (default: the value of `HOST`, so a scrape by pod IP or over the Compose network keeps working); when that address is not loopback, start-up logs one `warn` line saying so. Set `METRICS_HOST=127.0.0.1` when Prometheus runs on the same host. A test keeps this table equal to `packages/backend/src/metrics.ts`.

| Series | Type | Labels |
| --- | --- | --- |
| `paneloom_http_requests_total` | counter | `method`, `route`, `status_class` (`1xx` to `5xx`) |
| `paneloom_http_request_duration_seconds` | histogram | `method`, `route` |
| `paneloom_runs_total` | counter | `kind` (`generate`, `edit`, `chat`, `run`, `export`, `alert`, `report`), `status` (`ok`, `partial`, `clarification`, `failed`, `rejected`, `timeout`, `unreachable`, `conflict`: a chat turn whose answer was dropped because the dashboard changed while the model worked; `refused`: a widget run the cost guard refused as too heavy) |
| `paneloom_run_duration_seconds` | histogram | `kind` |
| `paneloom_model_tokens_total` | counter | `direction` (`input`, `output`) |
| `paneloom_source_queries_total` | counter | `status` (`ok`, `rejected`, `timeout`, `unreachable`, `refused`) |
| `paneloom_query_guard_total` | counter | `result` (`passed`, `refused`, `refused_extra`, `unavailable`) |
| `paneloom_join_hints_total` | counter | `kind` (`index`, `view`): runs and refusals of joined widgets that carried an index hint or a view suggestion, once each |
| `paneloom_rate_limited_total` | counter | `limit` (`requests`, `model`, `source_test`, `source_test_global`, `auth_failures`, `run_actor`, `run_source`, `export`, `job_action`) |
| `paneloom_budget_rejected_total` | counter | `budget` (`source_queries`, `model_tokens`, `notify_email`, `notify_email_recipient`, `notify_webhook`) |
| `paneloom_job_runs_total` | counter | `kind` (`alert`, `report`), `status` (`ok`, `no_data`, `partial`, `error`, `skipped`): one count per finished scheduled run, not per attempt and not for a manual run |
| `paneloom_alert_transitions_total` | counter | `to` (`triggered`, `ok`, `error`) |
| `paneloom_notifications_total` | counter | `channel` (`email`, `webhook`), `status` (`sent`, `retry`, `failed`, `blocked`, `dropped`, `suppressed`) |
| `paneloom_scheduler_claims_total` | counter | `result` (`claimed`, `takeover`: a job whose previous lease had expired, `lost`: a lease lost before the commit) |
| `paneloom_access_denied_total` | counter | `resource` (`dashboard`, `source`), `verb` (`read`, `write`): requests refused for access (a `404` of a lookup or a `403` by level); one `info` line `access refused` names the actor id, the route template and the status, never the id asked for; no audit row |
| `paneloom_scheduler_lag_seconds` | gauge | none: how late the most overdue due job was at the last tick |
| `paneloom_store_pool` | gauge | `state` (`total`, `idle`, `waiting`) |
| `paneloom_build_info` | gauge | `version` |
| `paneloom_event_loop_lag_seconds` | gauge | none |
| `paneloom_resident_memory_bytes` | gauge | none |

The histograms use the buckets 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10 and 30 seconds. A value outside a fixed label set is reported as `other`. No id, text, SQL or address is ever a label. Counters restart with the process; the rules use `rate` and `increase`, which handle a reset, and sum over replicas (each replica is its own series). There is no series for readiness or for the age of a backup: readiness belongs to the orchestrator probes (`/readyz`) and backup age to the backup job.

The service accepts a W3C `traceparent` header. Its trace id appears as `traceId` in the log lines of that request and in the audit entry, and in the response `traceparent`. The same trace id is sent to the model host with a new span id, and not to data sources. There is no tracing SDK or exporter.

### Alert rules

`deploy/monitoring/paneloom.rules.yaml` is a Prometheus rules file that uses only the series above and `up`. CI checks it with `promtool check rules` from a digest-pinned image, and a test fails when a rule names a `paneloom_` series that the code does not render. The thresholds are starting values to tune; the job label `paneloom` is an assumption, so set your own.

```sh
docker run --rm --entrypoint promtool -v "$PWD/deploy/monitoring:/r:ro" prom/prometheus:v3.5.0 check rules /r/paneloom.rules.yaml
```

| Alert | Fires when | For | Severity |
| --- | --- | --- | --- |
| `PaneloomDown` | `up{job="paneloom"} == 0` | 2m | page |
| `PaneloomServerErrors` | more than 5 % of requests are `5xx` over 5m | 10m | page |
| `PaneloomSlowRequests` | p95 request time above 2.5 s over 5m, generation routes excluded | 10m | ticket |
| `PaneloomRunsFailing` | more than 20 % of runs of a kind end `failed`, `timeout` or `unreachable` over 15m | 15m | ticket |
| `PaneloomSourceUnreachable` | more than 5 source queries `unreachable` or `timeout` in 10m | 0m | ticket |
| `PaneloomStorePoolWaiting` | a request waits for a store connection | 5m | page |
| `PaneloomSignInFailures` | refused failed sign-ins above 0.2 per second | 10m | ticket |
| `PaneloomRateLimited` | requests refused by `requests` or `model` limits above 1 per second | 10m | ticket |
| `PaneloomBudgetSpent` | any budget refusal in the last hour | 0m | ticket |
| `PaneloomQueriesRefused` | a widget run was refused as too heavy in the last hour | 1h | ticket |
| `PaneloomCostGuardUnavailable` | the cost guard could not read an estimate | 15m | ticket |
| `PaneloomEventLoopLag` | event loop lag above 0.1 s on any replica | 10m | ticket |
| `PaneloomVersionSkew` | more than one `version` of `paneloom_build_info` | 30m | ticket |
| `PaneloomSchedulerLate` | `paneloom_scheduler_lag_seconds` above 300 on any replica | 10m | ticket |
| `PaneloomNotificationsFailing` | a notification ended `failed` in the last hour | 0m | ticket |

### Runbook

It works with `curl`, `paneloom healthcheck`, `psql`, `jq` on the JSON logs, the orchestrator's log command (`kubectl logs`, `docker compose logs`, `aws logs tail`) and `GET /api/v1/runs`, without Grafana. A log line and an audit entry carry the `traceId` of the request, so one request can be followed from the log to `GET /api/v1/runs` and back. No credential, query text or value is in either. `$METRICS` below is `host:METRICS_PORT` of a replica, reached from inside the network.

### PaneloomDown

A replica does not answer the scrape. First: `curl -s "http://$METRICS/metrics" | head -n 3`, and `paneloom healthcheck readyz` inside the container (or `kubectl get pods`, `docker compose ps`). Then read the last lines of the log: `kubectl logs POD --previous | tail -n 50 | jq -r '[.time,.level,.msg] | @tsv'`. A crash loop after a deploy is usually a missing or invalid variable (the log names it) or a database that cannot be reached. First fix: roll back to the previous digest ([upgrade.md](upgrade.md)); if the scrape alone fails, check that `METRICS_PORT` is set and the network allows the scraper.

### PaneloomServerErrors

The service answers 5xx. First: `curl -s "http://$METRICS/metrics" | grep 'status_class="5xx"'` to see which routes, then `kubectl logs POD | jq -c 'select(.statusCode >= 500)'`. `internal_error` with `secret_decrypt_failed` means a source credential does not decrypt: the `SECRET_KEY` is not the one the source was stored under. `migration_failed` means a stored dashboard does not read. A failing `/readyz` points at the store. First fix: the cause in the log; for a bad release roll back.

### PaneloomSlowRequests

p95 above 2.5 s on the routes that are not generation. First: `curl -s "http://$METRICS/metrics" | grep paneloom_http_request_duration_seconds_bucket | grep -v generate` and the slowest `durationMs` in the log: `jq -c 'select(.durationMs > 2500) | {path,durationMs,traceId}'`. Widget runs wait for the data source (`QUERY_TIMEOUT` caps one at 15 s by default): check the source's own load. First fix: slow source queries are the source's problem (index, view); a saturated pool is `PaneloomStorePoolWaiting`.

### PaneloomRunsFailing

Generations, edits or widget runs end `failed`, `timeout` or `unreachable`. First: `curl -s "http://$METRICS/metrics" | grep paneloom_runs_total` to see the kind and status, then `curl -s -H "Authorization: Bearer $TOKEN" "$URL/api/v1/runs?limit=50" | jq -c '.runs[] | select(.status != "ok") | {kind,status,traceId,model}'`. `unreachable` for `generate` or `edit` is the model host (`OLLAMA_HOST`, `docs/model.md` lists the codes); for `run` it is the data source. First fix: bring the model or the source back; a model that fails validation often needs a prompt or model change, measured with the eval before and after.

### PaneloomSourceUnreachable

Widget queries cannot reach a data source. First: `curl -s "http://$METRICS/metrics" | grep paneloom_source_queries_total`, then from a replica: `curl -s -H "Authorization: Bearer $TOKEN" "$URL/api/v1/sources/$ID/schema" | jq .error` (`source_unreachable` means the connection fails). Check the source's host, the role, its password, `sslmode`, network policy and the database's connection limit. First fix: restore the route or the credential; the source is only ever read.

### PaneloomStorePoolWaiting

Requests wait for a connection to the internal store. First: `curl -s "http://$METRICS/metrics" | grep paneloom_store_pool`, then on the store: `psql "$DATABASE_URL" -c "SELECT count(*), state FROM pg_stat_activity GROUP BY state"` and `psql "$DATABASE_URL" -c "SHOW max_connections"`. Many `idle in transaction` or `active` rows mean slow statements; a count near `max_connections` means too many replicas for the database. First fix, one of two: raise the database connection limit, or lower the replica count (each replica holds its own pool, see "Replicas").

### PaneloomSignInFailures

Failed sign-ins are being refused. First: `curl -s "http://$METRICS/metrics" | grep 'limit="auth_failures"'` and the log: `jq -c 'select(.statusCode == 429 or .statusCode == 401) | {path,statusCode}'`. A steady rate is a guessing client or a client with an old token; behind a proxy without `TRUST_PROXY` every client shares one window, so one bad client locks every other client out until the window moves. First fix: set `TRUST_PROXY` to the real proxies, block the address at the proxy, or rotate `AUTH_TOKEN` if a leak is possible. In `oidc` mode the same series also counts sign-ins refused at `/auth/callback`; they answer `302`, so look for `rate limited` in the log, and check that the provider answers.

### PaneloomRateLimited

Requests are refused by `RATE_LIMIT_REQUESTS`, `RATE_LIMIT_MODEL`, `RATE_LIMIT_EXPORT` (`limit="export"`: too many downloads of widget data), `RATE_LIMIT_SOURCE_TEST`, `RATE_LIMIT_SOURCE_TEST_GLOBAL` or the run caps (`limit="source_test"`, `"source_test_global"`, `"run_actor"` or `"run_source"`: too many connection tests, or too many widget runs at once). First: `curl -s "http://$METRICS/metrics" | grep paneloom_rate_limited_total` to see the limit, then the log for the paths (`jq -c 'select(.statusCode == 429) | .path'`). Counters live in each replica. First fix: a script or a polling client is the usual cause; fix the client, or raise the limit if the use is real.

### PaneloomBudgetSpent

A source-query or model-token budget refused a call (`budget_exceeded`). First: `curl -s "http://$METRICS/metrics" | grep paneloom_budget_rejected_total` and `curl -s -H "Authorization: Bearer $TOKEN" "$URL/api/v1/runs?limit=50" | jq -c '.runs[] | select(.status == "rejected")'`. First fix: wait for the rolling window (`retry-after` says how long), find the heavy dashboard or user in the audit entries, or raise `SOURCE_QUERY_BUDGET` or `MODEL_TOKEN_BUDGET`.

### PaneloomQueriesRefused

The cost guard refused a widget run as too heavy: somebody has a dashboard that is too heavy for the source, or the planner's estimate is wrong. First: `curl -s "http://$METRICS/metrics" | grep paneloom_query_guard_total` and `curl -s -H "Authorization: Bearer $TOKEN" "$URL/api/v1/runs?kind=run&limit=50" | jq -c '.runs[] | select(.status == "refused") | {widgetId,dashboardId,text,sql}'` (the entry says the estimated cost and rows and the limits). First fix: narrow the widget (a period, a filter), or, when the table is small and the estimate is wrong because statistics are missing or stale, run `ANALYZE` on it in the source (the usual fix; Retry in the widget works at once), then raise `QUERY_MAX_COST` or `QUERY_MAX_ESTIMATED_ROWS`, or set it to `0`. For a joined widget the refusal body may carry `hints`: an index on the foreign key that the plan scans in full is the usual fix (`paneloom_join_hints_total` counts them); run the suggested `CREATE INDEX` text yourself, after reading it.

### PaneloomCostGuardUnavailable

The guard could not read an estimate, so queries run without that check (under `QUERY_TIMEOUT`, `QUERY_MAX_ROWS` and the caps). First: `curl -s "http://$METRICS/metrics" | grep 'result="unavailable"'` and the log: `jq -c 'select(.msg == "cost guard unavailable") | {sourceId,reason}'` (`reason` is a SQLSTATE, or `bad_json`, `missing_number`, `too_large`). A managed service that restricts `EXPLAIN`, or a role without the privilege, is the usual cause. First fix: allow `EXPLAIN` for the role, or accept that the source is not guarded (set both limits to `0` to stop the extra statement).

### PaneloomEventLoopLag

The process is busy and answers late. First: `curl -s "http://$METRICS/metrics" | grep -e paneloom_event_loop_lag_seconds -e paneloom_resident_memory_bytes`, and the log for large responses. A rising `paneloom_resident_memory_bytes` with the lag points at big results (`QUERY_MAX_ROWS`) or a leak. First fix: restart the replica to recover, lower `QUERY_MAX_ROWS`, give the pod more CPU, and report a rising memory with the metrics.

### PaneloomVersionSkew

Replicas report different `version` labels of `paneloom_build_info` for over 30 minutes. First: `curl -s "http://$METRICS/metrics" | grep paneloom_build_info` for each replica, or `kubectl get pods -o wide`. A stuck rollout is the usual cause (a pod that never becomes ready, a paused rollout). First fix: finish the rollout, or roll back ([upgrade.md](upgrade.md)); never leave two versions running over a migration that was not additive.

### PaneloomSchedulerLate

A job has been due for more than 5 minutes and no replica claimed it (`paneloom_scheduler_lag_seconds`, the lateness of the most overdue due job at the last tick). The usual causes: every replica is at `SCHEDULER_CONCURRENCY` with long fires, a source that answers slowly keeps fires near `QUERY_TIMEOUT`, `SCHEDULER_ENABLED=false` on all replicas, or the store is slow. First: `curl -s "http://$METRICS/metrics" | grep -E 'paneloom_scheduler|paneloom_job_runs_total'`, then the log: `jq -c 'select(.msg == "scheduler tick failed" or .msg == "scheduler stop: deadline reached, aborting running fires")'`, and `curl -s -H "Authorization: Bearer $TOKEN" "$URL/api/v1/runs?kind=alert&limit=50" | jq -c '.runs[] | {at,status,text}'`. First fix: raise `SCHEDULER_CONCURRENCY` or add a replica that runs the scheduler, lengthen the period of the heavy jobs, or fix the slow source. The lease makes a stuck replica's jobs claimable by another one after about `QUERY_TIMEOUT` plus 65 seconds.

### PaneloomNotificationsFailing

A notification ended `failed` (retries used up or a permanent refusal). The audit log has one entry of kind `notify` for it, with the channel, the event and a class: `curl -s -H "Authorization: Bearer $TOKEN" "$URL/api/v1/runs?kind=notify&limit=50" | jq -c '.runs[] | select(.status == "failed") | {at,text}'` (for example `webhook alert.triggered: 5xx, attempt 5`). `4xx` or `redirect`: the receiver refuses the request or its address moved, so change the destination (`PATCH /api/v1/webhooks/{id}`). `tls`: the receiver's certificate is not valid for its name. `secret_unreadable`: `SECRET_KEY` changed, rotate the secret. `5xx`, `timeout`, `network`: the receiver or the mail relay is down. `limit`: a send budget is spent (`NOTIFY_*`). `unsafe_text`: a name or title holds a control character. A failed notification does not change the alert's state; the next transition or reminder is another try.

## Rotating secrets

- `AUTH_TOKEN`: change it and restart (rolling is fine). People sign in again with the new token.
- `SECRET_KEY`: rotate it with `SECRET_KEY_PREVIOUS` and `paneloom rekey` (below). Never just swap the key: a new key alone cannot read the stored credentials.
- A webhook secret: `POST /api/v1/webhooks/{id}/rotate` shows the new one once and keeps the old one valid for 24 hours.
- `SMTP_PASSWORD`: change it in the variable or the file and restart.
- Database or sandbox passwords: change them in PostgreSQL and in the variables, then restart.

### Rotating `SECRET_KEY`

Stored source credentials, CA certificates and webhook URLs and secrets are sealed (`v2.<key id>.…`). `paneloom rekey` moves them to a new key one row at a time, with the service running. Values written before this release (`v1.`) open as before and become `v2` at the first `rekey`.

1. Generate the new key (`openssl rand -hex 32`) and keep the old one.
2. Set `SECRET_KEY_PREVIOUS` to the old key and `SECRET_KEY` to the new key (or the `_FILE` forms), on every replica, and restart them. A rolling restart is fine: both keys open every value. The start log prints the two key ids, never a key.
3. Everyone signs in again once. Session cookies, the CSRF value and the OIDC sign-in cookie are tied to the current key only, so a stolen old key cannot forge a session. Webhook receivers need no change: the signing secrets keep their text, only their storage changes.
4. Run `rekey --dry-run`, then `rekey`, until the dry run exits `0` (`changed 0`, `unreadable 0`). It prints counts and, for a value that opens with neither key, its table, column and row id; never a value. The run is safe to repeat and writes one `settings` entry in the audit log (actor `cli`) when it changed or found something.

   - Compose: `docker compose -f deploy/compose.yaml run --rm app rekey --dry-run`, then without `--dry-run` (the `.env` holds `PANELOOM_SECRET_KEY` and `PANELOOM_SECRET_KEY_PREVIOUS`).
   - Kubernetes: `kubectl exec deploy/paneloom -- /nodejs/bin/node /app/dist/cli.js rekey --dry-run`, then without it (add `secret-key-previous` to the Secret first; the Deployment reads it as optional).
   - ECS: `aws ecs run-task` of the service task definition with the container command overridden to `["rekey","--dry-run"]` (the image has no shell); add `SECRET_KEY_PREVIOUS` to `secrets[]` first (`docs/deploy-guide.md`).
   `rekey` gives every source a new ciphertext, so each replica reopens that source's connection pool on its next use: a brief reconnect, not an outage. The dry run counts a value already under the current key id as current without decrypting it, so it does not catch a corrupt current value. If the audit entry cannot be written after the rows were committed, `rekey` prints "values re-encrypted, audit entry not written: <error class>" on stderr and exits `1`; a rerun shows `changed 0` and writes no entry.
5. Only when the dry run exits `0`, remove `SECRET_KEY_PREVIOUS` and restart. A leaked old key now opens nothing. If a value is `unreadable` it opens with neither key: find the key it was written under, or connect that source or destination again.

To roll back before step 5, swap the keys and repeat from step 2.

## Troubleshooting

- `/readyz` not ready: the database is unreachable or migrations are pending.
- "The model could not be reached": Ollama is not running or `OLLAMA_HOST` is wrong; `docs/model.md` lists the error codes.
- "CSV upload is not set up on this server": set both sandbox URLs.
- "Another file is being loaded right now" (`429 csv_busy`): a replica loads one CSV at a time; wait for the other upload to end and try again. A 50 MiB file needs about 200 MiB of memory at its peak; keep the pod limit at 256Mi or more.
- "The data source could not be reached": check the URL, the role and the schema of the source.
