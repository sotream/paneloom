# deploy-examples Specification

## Purpose
TBD - created by archiving change add-skeleton-and-container. Update Purpose after archive.

## Requirements

### Requirement: Layout and placeholders

Deployment examples SHALL live under `deploy/`: `deploy/compose.yaml`, `deploy/k8s/` (kustomize), `deploy/ecs/`, and `deploy/README.md`. Where an example needs the application image it SHALL use `ghcr.io/sotream/paneloom@sha256:` followed by the digest of a published release, the same in every file (64 zeros until the first release), except the Compose file, which builds from the repository `Dockerfile`. No file under `deploy/` SHALL contain a real credential; example secrets SHALL be obviously fake values. `deploy/README.md` SHALL explain: run `paneloom migrate` before the new version takes traffic (Job, init container or one-off task), never rely on `AUTO_MIGRATE` outside the Compose quick start, and keep the orchestrator's stop timeout above `SHUTDOWN_TIMEOUT`.

#### Scenario: Files exist

- **WHEN** the `deploy/` tree is listed
- **THEN** it contains `compose.yaml`, `README.md`, `k8s/kustomization.yaml` and `ecs/task-definition.json`

#### Scenario: README topics

- **WHEN** `deploy/README.md` is read
- **THEN** it mentions `paneloom migrate`, `AUTO_MIGRATE`, `SHUTDOWN_TIMEOUT` and the stop timeout or termination grace period

### Requirement: Compose quick start

`deploy/compose.yaml` SHALL define a service `app` (built from the repository `Dockerfile`) and a service `postgres` (PostgreSQL 16 or newer, image pinned by digest, data in a named volume). Only `app` publishes a port, as `127.0.0.1:8080:8080`. `app` SHALL set `AUTO_MIGRATE=true`, receive `DATABASE_URL` pointing at `postgres`, depend on `postgres` being healthy, and be hardened like the production image: `read_only: true`, `cap_drop: [ALL]`, `security_opt: [no-new-privileges:true]`, `user: "65532:65532"`, `init: true`, `stop_grace_period` greater than `SHUTDOWN_TIMEOUT`. `postgres` SHALL set `no-new-privileges` and `cap_drop: [ALL]` with a minimal `cap_add`, and SHALL have a health check. The database password SHALL come from `PANELOOM_DB_PASSWORD`, with no default, written as `${VAR:?message}`. `AUTH_TOKEN` and `SECRET_KEY` SHALL come from `PANELOOM_AUTH_TOKEN` and `PANELOOM_SECRET_KEY` written as `${VAR:?message}`, with no default, so Compose refuses to start without them and the message says how to generate them (`openssl rand -hex 32`); the file SHALL contain neither the old dev token nor an all-zero key. `PUBLIC_URL` SHALL come from `PANELOOM_PUBLIC_URL`, empty by default.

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

### Requirement: Kubernetes manifests

`deploy/k8s/kustomization.yaml` SHALL render with `kubectl kustomize deploy/k8s` (or `kustomize build`) to valid Kubernetes manifests that include:

- a `Deployment` with at least 2 replicas, rolling update with `maxUnavailable: 0`, pod `securityContext` (`runAsNonRoot: true`, `runAsUser: 65532`, `runAsGroup: 65532`, `fsGroup: 65532`, `seccompProfile.type: RuntimeDefault`), container `securityContext` (`allowPrivilegeEscalation: false`, `readOnlyRootFilesystem: true`, `capabilities.drop: [ALL]`), `automountServiceAccountToken: false`, an `emptyDir` mounted at `/tmp`, `requests` and `limits` for `cpu` and `memory`, `topologySpreadConstraints` over `kubernetes.io/hostname` and `topology.kubernetes.io/zone`, `terminationGracePeriodSeconds` greater than the `SHUTDOWN_TIMEOUT` it sets, HTTP `startupProbe` on `/startupz`, `livenessProbe` on `/livez`, `readinessProbe` on `/readyz` (port `8080`), and `DATABASE_URL_FILE` pointing to a mounted Secret file;
- a `Service` (port 80 to named container port `http` 8080), an `Ingress`, a `HorizontalPodAutoscaler` (`autoscaling/v2`), a `PodDisruptionBudget` (`policy/v1`), a migration `Job`, and a `ConfigMap` that sets `TRUST_PROXY` to a valid list of proxies (with a comment that says why: behind the Ingress every client has the proxy's address unless it is trusted for `x-forwarded-for`);
- a `NetworkPolicy` that selects the application pods and the migration Job pods, allows ingress only to port `8080`, and allows egress only to DNS and to the PostgreSQL port `5432`;
- a migration `Job` that runs the same image with `args: ["migrate"]`, the same security contexts, `restartPolicy: Never` or `OnFailure`, `backoffLimit` and `ttlSecondsAfterFinished` set.

An example Secret SHALL be provided as `deploy/k8s/secret.example.yaml`, with a fake value, and SHALL NOT be listed in `kustomization.yaml` resources.

#### Scenario: Renders

- **WHEN** `kubectl kustomize deploy/k8s` is run
- **THEN** it exits `0` and the output contains one object each of kinds `Deployment`, `Service`, `Ingress`, `HorizontalPodAutoscaler`, `PodDisruptionBudget`, `NetworkPolicy`, `Job`, `ConfigMap` and no `Secret`

#### Scenario: Schema validation

- **WHEN** the rendered output and `deploy/k8s/secret.example.yaml` are checked with `kubeconform -strict -summary -kubernetes-version 1.33.0`
- **THEN** it exits `0` with no invalid and no error resource

#### Scenario: Proxy trusted

- **WHEN** the `ConfigMap` is read
- **THEN** `TRUST_PROXY` is set and `parseTrustProxy` accepts it

#### Scenario: Lint

- **WHEN** `kube-linter lint` is run on the rendered output with the repository's configuration
- **THEN** it exits `0`

#### Scenario: Restricted pod security

- **WHEN** the rendered `Deployment` and `Job` pod specs are read
- **THEN** every container has `allowPrivilegeEscalation: false`, `capabilities.drop: [ALL]`, `readOnlyRootFilesystem: true`, no `privileged`, no `hostNetwork`, no `hostPath` volume, and the pod has `runAsNonRoot: true` and `seccompProfile.type: RuntimeDefault` (the `restricted` Pod Security Standard)

#### Scenario: Probes and timing

- **WHEN** the rendered `Deployment` is read
- **THEN** the three probes use `httpGet` on port `8080` with paths `/startupz`, `/livez`, `/readyz`, the startup probe allows at least 60 seconds in total (`failureThreshold * periodSeconds`), and `terminationGracePeriodSeconds` is at least `SHUTDOWN_TIMEOUT + 10`

#### Scenario: Migrations are a Job, not automatic

- **WHEN** the rendered `ConfigMap` and `Deployment` are read
- **THEN** `AUTO_MIGRATE` is `false` or not set, and the `Job` has `args: ["migrate"]`

#### Scenario: Secret is mounted as a file

- **WHEN** the rendered `Deployment` is read
- **THEN** it sets `DATABASE_URL_FILE` to a path inside a volume mounted from a `Secret`, and sets no `DATABASE_URL` literal

#### Scenario: Egress is closed

- **WHEN** the rendered `NetworkPolicy` is read
- **THEN** `policyTypes` contains `Ingress` and `Egress`, and every egress rule targets either port `53` (UDP and TCP) or port `5432`

### Requirement: ECS examples

`deploy/ecs/` SHALL contain `task-definition.json` (a Fargate task definition for the service), `migrate-task-definition.json` (a one-off task for migrations) and `service.json` (an ECS service example). The service task definition SHALL have `requiresCompatibilities: ["FARGATE"]`, `networkMode: "awsvpc"`, one essential container with `readonlyRootFilesystem: true`, `user: "65532"`, `linuxParameters.initProcessEnabled: true`, `linuxParameters.capabilities.drop: ["ALL"]`, a port mapping for `8080`, `stopTimeout` greater than the `SHUTDOWN_TIMEOUT` it sets, `DATABASE_URL` supplied through `secrets` with a Secrets Manager `valueFrom` ARN (example account id `123456789012`), logs to `awslogs`, and a `healthCheck` with `command` `["CMD", "/nodejs/bin/node", "/app/dist/cli.js", "healthcheck"]`. The migration task SHALL use the same image and `command: ["migrate"]`, no port mapping and no health check. `service.json` SHALL set a deployment circuit breaker with rollback, `minimumHealthyPercent` `100`, `maximumPercent` `200` and a `healthCheckGracePeriodSeconds` of at least 60. No environment value SHALL contain a credential.

#### Scenario: Valid JSON

- **WHEN** each file in `deploy/ecs/` is parsed
- **THEN** all parse as JSON objects

#### Scenario: Service container

- **WHEN** `deploy/ecs/task-definition.json` is read
- **THEN** its `containerDefinitions[0]` has `readonlyRootFilesystem` `true`, `user` `"65532"`, `essential` `true`, `linuxParameters.initProcessEnabled` `true`, `linuxParameters.capabilities.drop` `["ALL"]`, `portMappings` containing `containerPort` `8080`, a `secrets` entry named `DATABASE_URL` whose `valueFrom` starts with `arn:aws:secretsmanager:`, and `healthCheck.command` equal to `["CMD", "/nodejs/bin/node", "/app/dist/cli.js", "healthcheck"]`

#### Scenario: Stop timeout

- **WHEN** `stopTimeout` and the `SHUTDOWN_TIMEOUT` environment value of the container are read
- **THEN** `stopTimeout` is greater than `SHUTDOWN_TIMEOUT` and at most `120`

#### Scenario: Migration task

- **WHEN** `deploy/ecs/migrate-task-definition.json` is read
- **THEN** its container has `command` `["migrate"]`, no `portMappings`, no `healthCheck`, and the same `image` as `task-definition.json`

#### Scenario: Service

- **WHEN** `deploy/ecs/service.json` is read
- **THEN** it has `deploymentConfiguration.deploymentCircuitBreaker` with `enable` `true` and `rollback` `true`, `minimumHealthyPercent` `100`, `maximumPercent` `200`, and `healthCheckGracePeriodSeconds` of at least `60`

### Requirement: No real credentials

Files under `deploy/` SHALL contain no private key, no AWS access key id (`AKIA` followed by 16 characters), no password, and no token.

#### Scenario: Scan

- **WHEN** `deploy/` is scanned with a secret scanner (for example `gitleaks detect --no-git --source deploy`)
- **THEN** it reports no finding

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

### Requirement: The network example allows the mail and webhook egress as a commented choice

`deploy/k8s/networkpolicy.yaml` SHALL keep its egress rules as they are and SHALL gain a commented block that shows, with documentation addresses (`192.0.2.0/24`, port 587 and 443), how to allow the SMTP relay and the webhook receivers' network, with a sentence that the host allowlist of the service is the first control and the network policy is the second. No credential, real host or real address SHALL be in the example. `kubeconform` and `kube-linter` SHALL pass on the manifests unchanged.

#### Scenario: The manifests stay valid

- **WHEN** the manifest checks of CI run
- **THEN** they pass, the active egress rules are the ones of before, and the commented block holds only documentation addresses

### Requirement: The Compose database passwords are required

`deploy/compose.yaml` SHALL read `PANELOOM_DB_PASSWORD`, `PANELOOM_SANDBOX_WRITER_PASSWORD` and `PANELOOM_SANDBOX_READER_PASSWORD` with `${VAR:?message}` (the message names the variable and `openssl rand -hex 16`), as `PANELOOM_AUTH_TOKEN` and `PANELOOM_SECRET_KEY`, and SHALL contain no default password. This replaces the dev-only defaults of "A complete Compose quick start" and the sentence "the documented dev-only Compose default" in the requirement on files under `deploy/`.

#### Scenario: One missing

- **WHEN** `docker compose -f deploy/compose.yaml config -q` is run with all five variables except `PANELOOM_SANDBOX_READER_PASSWORD`
- **THEN** it exits non-zero and the message names that variable

#### Scenario: All set

- **WHEN** it is run with all five set
- **THEN** it exits `0`

#### Scenario: No default left

- **WHEN** the file is searched for `dev-only`
- **THEN** there is no match

### Requirement: The previous key is optional in every example

The Compose file SHALL pass `SECRET_KEY_PREVIOUS: ${PANELOOM_SECRET_KEY_PREVIOUS:-}` (empty means unset, no default value), the Kubernetes Deployment a `secretKeyRef` on the key `secret-key-previous` with `optional: true`. The ECS task definition SHALL NOT list it by default; `docs/deploy-guide.md` SHALL say to add a `secrets[]` entry during a rotation. No example SHALL hold a key value.

#### Scenario: Unset

- **WHEN** `docker compose -f deploy/compose.yaml config -q` runs without `PANELOOM_SECRET_KEY_PREVIOUS`
- **THEN** it exits `0`

#### Scenario: Kubernetes optional

- **WHEN** `deploy/k8s/deployment.yaml` is read
- **THEN** `SECRET_KEY_PREVIOUS` is a `secretKeyRef` with `optional: true`, and kubeconform passes

### Requirement: README links the deploy guide

`deploy/README.md` SHALL link `docs/deploy-guide.md` near its top and SHALL keep saying that the image reference in `k8s/` and `ecs/` is a placeholder until the first release. `docs/README.md` SHALL list the guide.

#### Scenario: Links

- **WHEN** the relative links of `deploy/README.md` and `docs/README.md` are resolved
- **THEN** the guide is among them and the target exists
