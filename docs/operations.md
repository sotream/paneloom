# Operations

## Probes and logs

The service has `/startupz`, `/livez` and `/readyz` (no token needed). `/readyz` reports the store and migrations. Where there is no HTTP probe (ECS, Docker) use `paneloom healthcheck`, which needs no curl in the image. Logs are structured JSON on stdout (`LOG_LEVEL`); requests are logged with the path without the query, never a credential.

## Migrations

`paneloom migrate` applies pending SQL migrations and is forward-only. Run it before a new version takes traffic: a Kubernetes Job (`deploy/k8s/migrate-job.yaml`), an init container, or an ECS one-off task with the command override `["migrate"]`. `AUTO_MIGRATE=true` is for the Compose quick start only: replicas would race. See [../deploy/README.md](../deploy/README.md).

## Backup and restore

All state is in the internal PostgreSQL database: `sources` (with encrypted credentials), `dashboards`, `dashboard_versions`, `settings` and `audit`, plus the migration table. Back it up with your usual PostgreSQL tools, for example:

```sh
pg_dump --format=custom --file=paneloom.dump "$DATABASE_URL"
pg_restore --clean --if-exists --dbname="$TARGET_DATABASE_URL" paneloom.dump
```

A restored database works only with the same `SECRET_KEY`; keep that key with the backup (in a secret store, not next to the dump). CSV datasets live in the sandbox database: back it up too, or upload the files again. Test a restore before you need it.

## Replicas

The service is stateless, so any number of replicas can run behind a load balancer. Credentials are checked per request and a sign-in session is a sealed cookie, so replicas share no session store (they need the same `SECRET_KEY`). Each replica holds its own connection pools; size PostgreSQL connections accordingly. Stop timeout of the orchestrator must stay above `SHUTDOWN_TIMEOUT`.

## Limits

`QUERY_TIMEOUT` (default 15 s) cancels one widget query on the server; `QUERY_MAX_ROWS` (default 10000) caps the rows one query returns, and the app says when a widget shows only the first rows. A source connection uses a small pool. Model calls are limited by `OLLAMA_TIMEOUT`.

### Rate limits

Each replica counts requests per minute: `RATE_LIMIT_REQUESTS` (default 600) for all of `/api/v1` and `RATE_LIMIT_MODEL` (default 20) for generation and widget edits. Failed sign-ins are counted per client address: after `RATE_LIMIT_AUTH_FAILURES` (default 10) in a minute, every request from that address gets `429` until the window moves, even with the right token. `0` turns a limit off. A refusal is `429` `{"error":"rate_limited"}` with `retry-after`. The probes, the app files and the metrics port are never limited.

The counters live in each process, so with N replicas the real limit is up to N times the setting; put a limit in your proxy when you need an exact number. Behind a proxy or load balancer set `TRUST_PROXY` to its network (`TRUST_PROXY=10.0.0.0/8`, or `private`); without it every client looks like the proxy and shares one failed-sign-in window. Do not set it wider than your proxies: a client could then choose its own address.

### Budgets

`SOURCE_QUERY_BUDGET` bounds widget runs against one source per rolling hour, and `MODEL_TOKEN_BUDGET` bounds model tokens (input plus output, as the provider reports them) per rolling 24 hours. Both are off by default because a sensible number depends on your data and model. They are counted in the internal store, so all replicas share them, in one-minute steps. An exhausted budget answers `429` `{"error":"budget_exceeded","budget":"source_queries"|"model_tokens"}` with `retry-after` and writes an audit entry with status `rejected`. A model call that starts under the budget may end over it, and a provider that reports no usage is not counted (the log says so once).

## Metrics and tracing

Set `METRICS_PORT` to serve `GET /metrics` (Prometheus text format) on a second port; the main port never serves it. The port has no authentication: keep it inside your network (the Kubernetes manifests and Compose do not publish it). Series: `paneloom_http_requests_total`, `paneloom_http_request_duration_seconds`, `paneloom_runs_total`, `paneloom_run_duration_seconds`, `paneloom_model_tokens_total`, `paneloom_source_queries_total`, `paneloom_rate_limited_total`, `paneloom_budget_rejected_total`, `paneloom_store_pool`, `paneloom_build_info`, event loop lag and resident memory. Labels come from fixed sets (route templates, status classes, kinds); no id, text, SQL or address is ever a label.

A sample alert, for a service refusing many requests:

```yaml
- alert: PaneloomRateLimited
  expr: sum(rate(paneloom_rate_limited_total[5m])) > 1
  for: 10m
```

The service accepts a W3C `traceparent` header. Its trace id appears as `traceId` in the log lines of that request and in the audit entry, and in the response `traceparent`. The same trace id is sent to the model host with a new span id, and not to data sources. There is no tracing SDK or exporter.

## Rotating secrets

- `AUTH_TOKEN`: change it and restart (rolling is fine). People sign in again with the new token.
- `SECRET_KEY`: do not change it while sources exist. A new key cannot read credentials stored with the old one; you would delete the sources and connect them again. There is no re-encryption tool yet.
- Database or sandbox passwords: change them in PostgreSQL and in the variables, then restart.

## Troubleshooting

- `/readyz` not ready: the database is unreachable or migrations are pending.
- "The model could not be reached": Ollama is not running or `OLLAMA_HOST` is wrong; `docs/model.md` lists the error codes.
- "CSV upload is not set up on this server": set both sandbox URLs.
- "The data source could not be reached": check the URL, the role and the schema of the source.
