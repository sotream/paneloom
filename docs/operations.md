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

The service is stateless, so any number of replicas can run behind a load balancer. The sign-in token is checked per request, with no session on the server. Each replica holds its own connection pools; size PostgreSQL connections accordingly. Stop timeout of the orchestrator must stay above `SHUTDOWN_TIMEOUT`.

## Limits

`QUERY_TIMEOUT` (default 15 s) cancels one widget query on the server; `QUERY_MAX_ROWS` (default 10000) caps the rows one query returns, and the app says when a widget shows only the first rows. A source connection uses a small pool. Model calls are limited by `OLLAMA_TIMEOUT`. There is no per-user rate limit or budget yet.

## Rotating secrets

- `AUTH_TOKEN`: change it and restart (rolling is fine). People sign in again with the new token.
- `SECRET_KEY`: do not change it while sources exist. A new key cannot read credentials stored with the old one; you would delete the sources and connect them again. There is no re-encryption tool yet.
- Database or sandbox passwords: change them in PostgreSQL and in the variables, then restart.

## Troubleshooting

- `/readyz` not ready: the database is unreachable or migrations are pending.
- "The model could not be reached": Ollama is not running or `OLLAMA_HOST` is wrong; `docs/model.md` lists the error codes.
- "CSV upload is not set up on this server": set both sandbox URLs.
- "The data source could not be reached": check the URL, the role and the schema of the source.
