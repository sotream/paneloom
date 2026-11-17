## MODIFIED Requirements

### Requirement: Compose quick start

`deploy/compose.yaml` SHALL define a service `app` (built from the repository `Dockerfile`) and a service `postgres` (PostgreSQL 16 or newer, image pinned by digest, data in a named volume). Only `app` publishes a port, as `127.0.0.1:8080:8080`. `app` SHALL set `AUTO_MIGRATE=true`, receive `DATABASE_URL` pointing at `postgres`, depend on `postgres` being healthy, and be hardened like the production image: `read_only: true`, `cap_drop: [ALL]`, `security_opt: [no-new-privileges:true]`, `user: "65532:65532"`, `init: true`, `stop_grace_period` greater than `SHUTDOWN_TIMEOUT`. `postgres` SHALL set `no-new-privileges` and `cap_drop: [ALL]` with a minimal `cap_add`, and SHALL have a health check. The database password SHALL come from `PANELOOM_DB_PASSWORD`, with a documented dev-only default. `AUTH_TOKEN` and `SECRET_KEY` SHALL come from `PANELOOM_AUTH_TOKEN` and `PANELOOM_SECRET_KEY` written as `${VAR:?message}`, with no default, so Compose refuses to start without them and the message says how to generate them (`openssl rand -hex 32`); the file SHALL contain neither the old dev token nor an all-zero key. `PUBLIC_URL` SHALL come from `PANELOOM_PUBLIC_URL`, empty by default.

#### Scenario: Valid file

- **WHEN** `docker compose -f deploy/compose.yaml config -q` is run with `PANELOOM_AUTH_TOKEN` and `PANELOOM_SECRET_KEY` set
- **THEN** it exits `0`

#### Scenario: No secrets, no start

- **WHEN** `docker compose -f deploy/compose.yaml config -q` is run without `PANELOOM_AUTH_TOKEN`
- **THEN** it exits non-zero and the message names `PANELOOM_AUTH_TOKEN`

#### Scenario: Quick start works

- **WHEN** `PANELOOM_AUTH_TOKEN` and `PANELOOM_SECRET_KEY` are set (from `deploy/.env`) and `docker compose -f deploy/compose.yaml up -d --build --wait` is run on a machine with no other state
- **THEN** it exits `0` within 5 minutes and `GET http://127.0.0.1:8080/readyz` returns `200`

#### Scenario: Hardening is effective

- **GIVEN** the quick start is running
- **WHEN** the `app` container is inspected
- **THEN** `HostConfig.ReadonlyRootfs` is `true`, `HostConfig.CapDrop` is `["ALL"]`, `HostConfig.SecurityOpt` contains `no-new-privileges:true`, `Config.User` is `65532:65532`, and `HostConfig.Init` is `true`

#### Scenario: Ports

- **GIVEN** the quick start is running
- **WHEN** `docker compose -f deploy/compose.yaml ps --format json` is read
- **THEN** the only published port is `127.0.0.1:8080` of `app`; `postgres` publishes none

#### Scenario: Stops cleanly

- **WHEN** `docker compose -f deploy/compose.yaml stop` is run
- **THEN** it returns within `stop_grace_period` and the `app` container's exit code is `0`

#### Scenario: Data survives down and up

- **GIVEN** the quick start ran once
- **WHEN** `docker compose -f deploy/compose.yaml down` and then `up -d --wait` are run (without `-v`)
- **THEN** `GET /readyz` returns `200` and `schema_migrations` still has its original `applied_at` for version `1`

## ADDED Requirements

### Requirement: The Ingress does not route the probes

The `Ingress` of `deploy/k8s` SHALL list the paths the app serves to people, `/api`, `/auth` and `/assets` as `Prefix` and `/`, `/index.html` and `/favicon.svg` as `Exact`, and SHALL NOT contain a rule that matches `/readyz`, `/livez` or `/startupz` (no `/` as `Prefix`). The `ConfigMap` SHALL set `PUBLIC_URL` to an origin whose host is a host of the Ingress. The `Secret` example SHALL hold placeholder values for `auth-token` and `secret-key` that the service refuses at startup. The ECS task definition SHALL set `PUBLIC_URL` as a plain environment entry (it is not a credential).

#### Scenario: Probes are not routed

- **WHEN** the paths of the rendered `Ingress` are read
- **THEN** they are exactly the six above, and none matches `/readyz`, `/livez` or `/startupz`

#### Scenario: Host check passes through the Ingress

- **WHEN** the `ConfigMap` and the `Ingress` are read
- **THEN** the host of `PUBLIC_URL` is one of the Ingress hosts

#### Scenario: The Secret example is not usable as is

- **WHEN** the values of `deploy/k8s/secret.example.yaml` are given to the service as `AUTH_TOKEN` and `SECRET_KEY`
- **THEN** it refuses to start
