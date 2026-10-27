# Deployment examples

All examples use the same image. The image reference in `k8s/` and `ecs/` is a placeholder
(`ghcr.io/sotream/paneloom@sha256:` followed by zeros): nothing is published yet.

- `compose.yaml`: quick start. `docker compose -f deploy/compose.yaml up -d --build --wait`. The
  database password comes from `PANELOOM_DB_PASSWORD`; the default `paneloom-dev-only` is for local use only.
- `k8s/`: kustomize (`kubectl kustomize deploy/k8s`). `secret.example.yaml` is not part of the
  kustomization; create the Secret yourself.
- `ecs/`: Fargate task definition, one-off migration task and service.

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
