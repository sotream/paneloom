# Deployment examples

All examples use the same image. The image reference in `k8s/` and `ecs/` is a placeholder
(`ghcr.io/sotream/paneloom@sha256:` followed by zeros): nothing is published yet.
The step-by-step guide for building, verifying and deploying the image (Kubernetes, EKS, ECS, Compose, PostgreSQL) is
[../docs/deploy-guide.md](../docs/deploy-guide.md).

- `compose.yaml`: quick start. `PANELOOM_AUTH_TOKEN` and `PANELOOM_SECRET_KEY` are required and have no default
  (Compose stops with a message when one is missing; the service refuses placeholder values such as all zeros).
  Write both once to `deploy/.env` (ignored by git), then `docker compose -f deploy/compose.yaml up -d --build --wait`:

  ```sh
  [ -f deploy/.env ] || (umask 077; printf 'PANELOOM_AUTH_TOKEN=%s\nPANELOOM_SECRET_KEY=%s\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" > deploy/.env)
  ```

  Keep the file: the key decrypts the stored source credentials, so a second run must not replace it (the line above
  does not). Sign in with the token in it. The three database passwords (`PANELOOM_DB_PASSWORD`,
  `PANELOOM_SANDBOX_WRITER_PASSWORD`, `PANELOOM_SANDBOX_READER_PASSWORD`) keep dev-only defaults for local use; set
  your own for anything shared. The app answers only for the host names `127.0.0.1` and `localhost`; reach it by
  another name with `PANELOOM_PUBLIC_URL` (the origin, for example `https://paneloom.example.com`), otherwise every
  request is answered `421`.
- `k8s/`: kustomize (`kubectl kustomize deploy/k8s`). `secret.example.yaml` is not part of the
  kustomization; create the Secret yourself (its two values are placeholders the service refuses). Set `PUBLIC_URL` in
  `configmap.yaml` to your host. The Ingress lists only the paths of the app: do not route `/readyz`, `/livez` or
  `/startupz` from outside.
- `ecs/`: Fargate task definition (set `PUBLIC_URL`), one-off migration task and service.

## First run with Compose

The app needs a model to build dashboards. Either:

- **A model in Compose** (the `ollama` profile):
  `docker compose -f deploy/compose.yaml --profile ollama up -d --build --wait`, then pull a model once:
  `docker compose -f deploy/compose.yaml --profile ollama exec ollama ollama pull llama3.1:8b`.
  Models live in the `ollama` volume. The Ollama service is not published on the host.
- **A hosted model** (no profile needed): set `PANELOOM_MODEL_PROVIDER=openai-compatible`,
  `PANELOOM_MODEL_ALLOW_REMOTE=true`, `PANELOOM_OPENAI_COMPAT_BASE_URL`, `PANELOOM_OPENAI_COMPAT_MODEL` and the key
  `PANELOOM_OPENAI_COMPAT_API_KEY` in `deploy/.env` (ignored by git; never commit a key). The schema and your request
  leave the machine; see `docs/model.md`.
- **Claude**: `PANELOOM_MODEL_PROVIDER=anthropic`, `PANELOOM_MODEL_ALLOW_REMOTE=true`, `PANELOOM_ANTHROPIC_MODEL` and
  `PANELOOM_ANTHROPIC_API_KEY` in `deploy/.env` (ignored by git; never commit a key); see `docs/model.md`.
- **An Ollama of your own** (no profile): set `PANELOOM_OLLAMA_HOST`, for example
  `http://host.docker.internal:11434` for an Ollama on the host. A name with dots counts as a remote host
  (docs/model.md), so also set `PANELOOM_MODEL_ALLOW_REMOTE=true`; that only says "yes, my Ollama is this one".
  `PANELOOM_OLLAMA_MODEL` picks the model (default `llama3.1:8b`).

Then open `http://127.0.0.1:8080` and sign in with the token. CSV upload works out of the box: the PostgreSQL
service creates a separate sandbox database `paneloom_sandbox` with a writer role (used only by the CSV loader)
and a read-only role, neither able to connect to the application database. This happens once, on a fresh
`pgdata` volume (`postgres-init/01-sandbox.sh`). Started before, with an old volume? The roles do not exist
and CSV upload fails: remove the volume (`docker compose -f deploy/compose.yaml down -v`, which deletes the data)
or create the roles by hand from the script.

### Upgrading from PostgreSQL 17 to 18

The stack runs PostgreSQL 18. Version 18 keeps its data in a versioned directory below `/var/lib/postgresql`, so the
`pgdata` volume is mounted there and an existing PostgreSQL 17 volume is not read: the container would start
empty (CSV upload fails, the application database is missing). Keep your data with a dump and restore:

```
docker compose -f deploy/compose.yaml exec postgres pg_dumpall -U paneloom > paneloom.sql   # on the old version
docker compose -f deploy/compose.yaml down -v                                               # deletes the old volume
docker compose -f deploy/compose.yaml up -d postgres                                        # new version, fresh volume
docker compose -f deploy/compose.yaml exec -T postgres psql -U paneloom -d postgres < paneloom.sql
```

A throwaway development stack needs none of this: `down -v` and `up`.

`scripts/smoke-compose.sh` runs this stack as the Compose project `paneloom-smoke` and removes only that project.

## Migrations

Run `paneloom migrate` before the new version takes traffic: a Kubernetes Job (`k8s/migrate-job.yaml`,
fixed name, so delete the old Job on upgrade or run it as a hook), an init container, or an ECS
one-off `run-task` with the command override `["migrate"]`. Never rely on `AUTO_MIGRATE` outside
the Compose quick start: several replicas would race to migrate during a rolling update.

## Shutdown

On SIGTERM the service finishes in-flight requests within `SHUTDOWN_TIMEOUT` seconds (default 30).
Keep the orchestrator's stop timeout above it: `terminationGracePeriodSeconds` in Kubernetes,
`stopTimeout` in ECS, `stop_grace_period` in Compose.

## Probes

Kubernetes uses `/startupz`, `/livez` and `/readyz`. Where there is no HTTP probe (ECS, Docker) use
`paneloom healthcheck`, which checks `/livez` and needs no curl in the image.

## Alerts and reports (optional variables)

The Compose file, the Kubernetes manifests and the ECS definitions run the scheduler (it is on by default
and claims nothing until a job exists) and set no variable for mail or webhooks, so they are unchanged.
Add what you use; the full list with defaults is in [../docs/configuration.md](../docs/configuration.md):

- Email: `SMTP_HOST` and `SMTP_FROM`, with `SMTP_USER` and the password as a file (`SMTP_PASSWORD_FILE`) or a
  Secret, never in the manifest; `SMTP_ALLOWED_DOMAINS` to bound who can receive mail.
- Webhooks: `WEBHOOK_ALLOWED_HOSTS` (webhooks are off while it is unset), and `WEBHOOK_ALLOWED_NETWORKS` only
  for a receiver on a private network.
- Jobs: `SCHEDULER_ENABLED=false` for a replica that should only serve the API, `SCHEDULER_CONCURRENCY`,
  `JOBS_MAX`, and `SOURCE_QUERY_BUDGET` (set it before alerts exist: every job query takes a unit).

Allow the egress to the mail relay and the webhook receivers in your network policy (the commented block in
`k8s/networkpolicy.yaml` is an example). Migration `0016` is additive, so a rolling update keeps the previous
replicas running. Keep the stop timeout above `SHUTDOWN_TIMEOUT`: a running fire is aborted and its lease
released at 80 percent of it. The alert rules `PaneloomSchedulerLate` and `PaneloomNotificationsFailing` are in
`monitoring/paneloom.rules.yaml`.
