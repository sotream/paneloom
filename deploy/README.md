# Deployment examples

All examples use the same image. The image reference in `k8s/` and `ecs/` is a placeholder
(`ghcr.io/sotream/paneloom@sha256:` followed by zeros): nothing is published yet.
The step-by-step guide for building, verifying and deploying the image (Kubernetes, EKS, ECS, Compose, PostgreSQL) is
[../docs/deploy-guide.md](../docs/deploy-guide.md).

- `compose.yaml`: quick start. `PANELOOM_AUTH_TOKEN`, `PANELOOM_SECRET_KEY`, `PANELOOM_DB_PASSWORD`, `PANELOOM_SANDBOX_WRITER_PASSWORD` and `PANELOOM_SANDBOX_READER_PASSWORD` are required and have no default
  (Compose stops with a message when one is missing; the service refuses placeholder values such as all zeros).
  Write all five once to `deploy/.env` (ignored by git), then `docker compose -f deploy/compose.yaml up -d --build --wait`:

  ```sh
  [ -f deploy/.env ] || (umask 077; printf 'PANELOOM_AUTH_TOKEN=%s\nPANELOOM_SECRET_KEY=%s\nPANELOOM_DB_PASSWORD=%s\nPANELOOM_SANDBOX_WRITER_PASSWORD=%s\nPANELOOM_SANDBOX_READER_PASSWORD=%s\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" "$(openssl rand -hex 16)" "$(openssl rand -hex 16)" "$(openssl rand -hex 16)" > deploy/.env)
  ```

  Keep the file: the key decrypts the stored source credentials, so a second run must not replace it (the line above
  does not). Sign in with the token in it. **An install made before this change** keeps its old database
  passwords inside the volume (`paneloom-dev-only`, `sandbox-writer-dev-only`, `sandbox-reader-dev-only`; Postgres reads the
  passwords only on an empty volume). Either put those three values for `PANELOOM_DB_PASSWORD`,
  `PANELOOM_SANDBOX_WRITER_PASSWORD` and `PANELOOM_SANDBOX_READER_PASSWORD` in `deploy/.env` to continue, or change the
  roles first with `ALTER ROLE` and then write the new values. The app answers only for the host names `127.0.0.1` and `localhost`; reach it by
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

### Upgrading the store from PostgreSQL 18 to 19

The stack runs PostgreSQL 19. The `pgdata` volume keeps each major in its own directory (`18/docker`, `19/docker`), so a
19 server does not read an 18 cluster and an install that was upgraded without care would have an empty store (no sources,
dashboards, settings or CSV datasets). The `postgres` service therefore checks the volume first
(`postgres-start/check-store.sh`). On a volume that holds another major and no 19 cluster it prints a message naming the
version it found and exits non-zero, writes nothing, and the app does not start. A new install (an empty volume) and a
19 volume start as before.

Existing Compose installs upgrade once, with `scripts/upgrade-store.sh` (needs Docker Engine 26 or newer; it refuses clearly before changing anything on an older one). It dumps the store with the official 18 image,
creates the 19 cluster beside the 18 one in the same volume, restores into it and compares row counts. It builds no image
and uses only the two official ones, pinned by digest: the 19 image of `compose.yaml` and the 18 image that `compose.yaml` ran
before this change (pulled once, before anything is stopped, if it is not local). It never removes the `18` directory (only the
18 server writes to it) and prints no password.

1. **Space.** The volume keeps both clusters until you clean up, and the host keeps the dump. Check the size of the volume
   (the default project is `paneloom`, so the volume is `paneloom_pgdata`):
   `docker run --rm --network none -v paneloom_pgdata:/v --entrypoint du IMAGE -sh /v`, with `IMAGE` the `image:` of the
   `postgres` service in `compose.yaml`.
2. **Variables.** Set `PANELOOM_DB_PASSWORD`, `PANELOOM_SANDBOX_WRITER_PASSWORD` and `PANELOOM_SANDBOX_READER_PASSWORD` in the
   environment or in `deploy/.env` to the values the store has now (`docs/operations.md`). The new cluster gets its role
   passwords from them. The script refuses a password that is still a `-dev-only` default of `compose.yaml`; if the store really
   uses the defaults, pass `--allow-dev-passwords`.
3. **Run.** The stack is down while the script runs (it stops `app` and `postgres`, never `down`):
   `scripts/upgrade-store.sh` (options: `-p PROJECT` for another Compose project name, `--out DIR` for the backup
   directory; the default is `./paneloom-store-backup-<UTC timestamp>`, which must not exist yet).
   The directory holds `globals.sql`, `paneloom.dump`, `paneloom_sandbox.dump` and the row counts before and after.
4. **Start and check.** `docker compose -f deploy/compose.yaml up -d --wait`, then open the app: dashboards, sources, the
   audit log and CSV datasets are there. `docker compose -f deploy/compose.yaml exec postgres psql -U paneloom -d paneloom -c 'SHOW server_version'` says 19.
5. **Rollback before cleanup.** The `18` directory is still in the volume as it was when the script dumped it:
   `docker compose -f deploy/compose.yaml down` (without `-v`), check out the `deploy/compose.yaml` of the commit before the
   upgrade and run `up -d --wait` with it. The 18 server serves its directory; what was written on 19 after the upgrade is not in it.
6. **Rollback after cleanup**, or with a damaged volume: restore the dump with the restore of `docs/operations.md`
   ("Restore into a new database") from the backup directory.
7. **Cleanup**, only after the check of step 4 and when you do not need the rollback of step 5. No script does this.
   It removes only `/var/lib/postgresql/18`, in a container of the same image (the directory itself is owned by root and
   the cluster below it by uid 70, hence the one capability):
   `docker run --rm --user 0 --cap-drop ALL --cap-add DAC_OVERRIDE --security-opt no-new-privileges --network none --read-only -v paneloom_pgdata:/var/lib/postgresql IMAGE rm -rf /var/lib/postgresql/18`.
   Do not remove the volume for this.

**A store the script refuses.** It stops before it creates anything when the volume has a `19` directory (an earlier attempt:
look at it, move it aside if it is not wanted, run again), no 18 cluster, an existing output directory, or a role or database
the quick start does not make (the names are listed, never passwords). In each of these cases the script has already stopped `app` and `postgres`: start
the old stack again as in step 5 (the `deploy/compose.yaml` of the commit before the upgrade) while you decide. For such a store use the manual path: on the old
stack `docker compose exec postgres pg_dumpall -U paneloom > paneloom.sql`, then start the 19 stack on a new volume
(another project name with `-p`), `up -d postgres`, and
`docker compose -p NAME exec -T postgres psql -U paneloom -d postgres < paneloom.sql`.

The Kubernetes and ECS examples ship no PostgreSQL: their store is yours, and any major from 16 up keeps working.

`scripts/upgrade-store-test.sh` tests all of this on a real volume as the Compose project `paneloom-upgrade-test`.

### Upgrading from PostgreSQL 17 to 18

This section is for a volume of PostgreSQL 17 or older. Version 18 keeps its data in a versioned directory below `/var/lib/postgresql`, so the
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
