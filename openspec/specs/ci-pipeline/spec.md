# ci-pipeline Specification

## Purpose
TBD - created by archiving change add-skeleton-and-container. Update Purpose after archive.

## Requirements

### Requirement: Workflow triggers and permissions

`.github/workflows/ci.yaml` SHALL run on `pull_request` and on `push` to `main`, with top-level `permissions: contents: read` and no job-level permission broader than that. It SHALL use `concurrency` to cancel superseded runs of the same ref. Every `uses:` reference of a third-party action SHALL be pinned to a full 40-character commit SHA (a version comment is allowed). The workflow SHALL NOT log in to a registry, push an image, request `id-token`, or read repository secrets.

#### Scenario: Triggers

- **WHEN** `.github/workflows/ci.yaml` is parsed
- **THEN** `on` contains `pull_request` and `push` with `branches: [main]`, and `permissions` at the top level equals `{ contents: read }`

#### Scenario: Pinned actions

- **WHEN** every `uses:` value of the workflow is read
- **THEN** each matches `@[0-9a-f]{40}` (local `./` actions are exempt)

#### Scenario: Nothing is published

- **WHEN** the workflow text is searched
- **THEN** it contains no `docker/login-action`, no `push: true`, no `--push`, no `id-token`, no `secrets.` reference other than `secrets.GITHUB_TOKEN`

### Requirement: Required jobs

The workflow SHALL contain jobs that each fail the run on failure:

- `check`: `pnpm install --frozen-lockfile`, then `pnpm check` (lint, typecheck, unit tests) and `pnpm build`;
- `integration`: PostgreSQL 16 or newer as a service container, `TEST_DATABASE_URL` set to it, `pnpm test:integration`;
- `audit`: `pnpm audit --audit-level=high`;
- `image`: `hadolint` on the `Dockerfile`; `docker buildx build` for `linux/amd64` and `linux/arm64`; Trivy on the built image (`--ignore-unfixed --severity HIGH,CRITICAL --exit-code 1`); the read-only smoke test;
- `manifests`: `docker compose -f deploy/compose.yaml config -q`; `kubectl kustomize deploy/k8s` piped to `kubeconform -strict -summary` and to `kube-linter`; the ECS JSON checks (`scripts/check-ecs.sh`).

#### Scenario: Jobs present

- **WHEN** the workflow's job names are listed
- **THEN** they include `check`, `integration`, `audit`, `image` and `manifests`

#### Scenario: Both architectures

- **WHEN** the `image` job's steps are read
- **THEN** a build step sets `platforms` (or `--platform`) to `linux/amd64,linux/arm64`

#### Scenario: Gates are not advisory

- **WHEN** the workflow is searched for `continue-on-error` and `|| true`
- **THEN** neither occurs in any step of the five jobs

### Requirement: Read-only smoke test

`scripts/smoke-image.sh` SHALL take an image reference, start a PostgreSQL container on a private Docker network, run `migrate` and `serve` from the image with `--read-only --cap-drop=ALL --security-opt no-new-privileges --user 65532`, call `/livez`, `/startupz` and `/readyz` and require `200`, run `paneloom healthcheck` inside the container, stop the container with `docker stop` and require exit code `0`, and clean up everything it created (containers and network) on success and on failure. It SHALL exit non-zero on the first failed check and print which check failed. It SHALL NOT touch volumes or containers it did not create.

#### Scenario: Passes on a good image

- **WHEN** `scripts/smoke-image.sh IMAGE` is run with the image built from `main`
- **THEN** it exits `0` and `docker ps -a` and `docker network ls` show none of its containers or networks afterwards

#### Scenario: Fails on a writable-path dependency

- **GIVEN** an image variant that writes to `/app` at start
- **WHEN** `scripts/smoke-image.sh` is run
- **THEN** it exits non-zero and its output names the failed check

#### Scenario: Cleanup on failure

- **GIVEN** the script fails at a check
- **WHEN** it exits
- **THEN** no container or network it created remains

### Requirement: Manifest checks

`scripts/check-ecs.sh` SHALL assert the properties listed in the `deploy-examples` ECS requirement with `jq` and exit non-zero on the first violation. A `kube-linter` configuration SHALL be committed (`.kube-linter.yaml`) and SHALL NOT disable `no-read-only-root-fs`, `run-as-non-root`, `unset-cpu-requirements` or `unset-memory-requirements`.

#### Scenario: ECS check passes

- **WHEN** `scripts/check-ecs.sh` is run on the committed files
- **THEN** it exits `0`

#### Scenario: ECS check catches regression

- **GIVEN** `readonlyRootFilesystem` is changed to `false` in `deploy/ecs/task-definition.json`
- **WHEN** `scripts/check-ecs.sh` is run
- **THEN** it exits non-zero

#### Scenario: Linter keeps the security checks

- **WHEN** `.kube-linter.yaml` is read
- **THEN** none of the four named checks appears under `exclude`

### Requirement: Dependabot

`.github/dependabot.yml` SHALL configure weekly updates for the ecosystems `npm` (the pnpm workspace root), `docker` (the `Dockerfile`), `docker-compose` (`deploy`) and `github-actions`, each with `cooldown.default-days` of at least 7.

#### Scenario: Ecosystems

- **WHEN** `.github/dependabot.yml` is parsed
- **THEN** `updates[].package-ecosystem` contains `npm`, `docker`, `docker-compose` and `github-actions`, each with `schedule.interval` `weekly` and `cooldown.default-days` of at least 7

### Requirement: The job token is not left in the clone

No workflow SHALL put `GITHUB_TOKEN` in a remote URL, in `.git/config` or in a git credential setting. Every `git clone` and `git fetch` of a workflow SHALL pass it as `-c "http.https://github.com/.extraheader=..."` of that command only, the value being built in the step from the token given as the step's `env`. No workflow SHALL run `git push`. A use of `actions/checkout` SHALL set `persist-credentials: false`.

#### Scenario: Every workflow

- **WHEN** each file of `.github/workflows/` is read
- **THEN** no URL contains `secrets.`, no line has `x-access-token:${{`, every git command that clones or fetches carries the scoped header, there is no `git push`, and any `actions/checkout` has `persist-credentials: false`
