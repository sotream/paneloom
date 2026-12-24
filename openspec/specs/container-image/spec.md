# container-image Specification

## Purpose
TBD - created by archiving change add-skeleton-and-container. Update Purpose after archive.

## Requirements

### Requirement: Dockerfile structure

A `Dockerfile` at the repository root SHALL build the production image with a multi-stage build of at least three stages named `deps`, `build` and `runtime`. The `runtime` stage SHALL be based on a distroless Node.js 26 image (`gcr.io/distroless/nodejs26-debian13`), `nonroot` variant. Every `FROM` line SHALL reference its base image by digest (`@sha256:` followed by 64 hex characters). Dependencies SHALL be installed with `pnpm install --frozen-lockfile`, using BuildKit cache mounts (`RUN --mount=type=cache`). The `runtime` stage SHALL contain production dependencies only. A `.dockerignore` SHALL exclude at least `.git`, `node_modules`, `.env`, `.env.*` (but not `.env.example`), `.factory`, `coverage`, `dist` and `deploy`.

#### Scenario: Stages build separately

- **WHEN** `docker build --target deps .`, `docker build --target build .` and `docker build .` are each run
- **THEN** each exits `0`

#### Scenario: Pinned bases

- **WHEN** every `FROM` line of the `Dockerfile` is read
- **THEN** each image reference matches `@sha256:[0-9a-f]{64}` (a reference to an earlier stage is exempt)

#### Scenario: Lockfile is enforced

- **GIVEN** a dependency is added to `packages/backend/package.json` without updating `pnpm-lock.yaml`
- **WHEN** `docker build .` is run
- **THEN** it exits non-zero

#### Scenario: Build context hygiene

- **GIVEN** the repository root contains a file `.env` with the text `env-canary` and a directory `.git`
- **WHEN** the image is built and its filesystem is exported (`docker create` then `docker export`)
- **THEN** the export contains no path named `.env`, no `.git` directory, and no file containing `env-canary`

### Requirement: Runtime image contents

The runtime image SHALL contain the compiled backend at `/app/dist/` with entry point `/app/dist/cli.js`, the SQL migrations at `/app/migrations/`, and production dependencies at `/app/node_modules/`. It SHALL NOT contain a shell, a package manager, `curl`, `wget`, or development dependencies. All files under `/app` SHALL be readable by every user, so the image also runs under an arbitrary non-root UID.

#### Scenario: No shell or tools

- **WHEN** the exported filesystem is searched
- **THEN** none of `/bin/sh`, `/bin/bash`, `/usr/bin/sh`, `/usr/bin/apt`, `/usr/bin/apt-get`, `/usr/bin/dpkg`, `/usr/bin/curl`, `/usr/bin/wget`, `/sbin/apk`, `/usr/local/bin/npm`, `/usr/local/bin/pnpm` exists

#### Scenario: Shell cannot be started

- **WHEN** `docker run --rm --entrypoint /bin/sh IMAGE -c true` is run
- **THEN** it exits non-zero without running a shell

#### Scenario: Production dependencies only

- **WHEN** the directories under `/app/node_modules/` are listed (including `.pnpm`)
- **THEN** none is named `typescript`, `vitest`, `eslint`, `prettier`, `vite` or `@types`

#### Scenario: Required files

- **WHEN** the exported filesystem is inspected
- **THEN** `/app/dist/cli.js` exists and `/app/migrations/0001_baseline.sql` exists

#### Scenario: Size

- **WHEN** `docker image inspect --format '{{.Size}}' IMAGE` is run for each of `linux/amd64` and `linux/arm64`
- **THEN** each value is at most `350000000`

### Requirement: Image configuration

The image SHALL declare `User` `65532:65532`, `ExposedPorts` `8080/tcp`, `StopSignal` `SIGTERM`, `WorkingDir` `/app`, `Entrypoint` `["/nodejs/bin/node", "/app/dist/cli.js"]` and `Cmd` `["serve"]`, both in exec form (no `/bin/sh -c`), and a `Healthcheck` whose `Test` is `["CMD", "/nodejs/bin/node", "/app/dist/cli.js", "healthcheck"]` (exec form, not `CMD-SHELL`). It SHALL accept the build arguments `VERSION` (default `0.0.0-dev`), `REVISION` (default `unknown`) and `CREATED` (default `1970-01-01T00:00:00Z`) and set these OCI labels: `org.opencontainers.image.title` `Paneloom`, `.description` (non-empty), `.source` `https://github.com/sotream/paneloom`, `.version` = `VERSION`, `.revision` = `REVISION`, `.created` = `CREATED`, `.licenses` `Apache-2.0`, `.base.name` (the reference of the runtime base image, name and tag; its digest is in the provenance).

#### Scenario: Inspect

- **WHEN** `docker image inspect IMAGE` is run
- **THEN** `Config.User` is `65532:65532`, `Config.ExposedPorts` is `{"8080/tcp":{}}`, `Config.StopSignal` is `SIGTERM`, `Config.Entrypoint` and `Config.Cmd` equal the arrays above, and `Config.Healthcheck.Test` begins with `CMD` (not `CMD-SHELL`)

#### Scenario: Labels from build args

- **GIVEN** the image is built with `--build-arg VERSION=1.2.3 --build-arg REVISION=abc1234 --build-arg CREATED=2026-10-27T12:00:00Z`
- **WHEN** `Config.Labels` is read
- **THEN** `org.opencontainers.image.version` is `1.2.3`, `.revision` is `abc1234`, `.created` is `2026-10-27T12:00:00Z`, and `.title`, `.description`, `.source`, `.licenses`, `.base.name` are present

#### Scenario: Default labels

- **WHEN** the image is built without build arguments
- **THEN** `org.opencontainers.image.version` is `0.0.0-dev`

### Requirement: Runs under the section 12 hardening

The image SHALL run unchanged with `--read-only --cap-drop=ALL --security-opt no-new-privileges --user 65532` with and without a writable `/tmp` (`--tmpfs /tmp`), and also under `--user 10001:10001`. It SHALL need no writable path other than `/tmp`, and in fact no path at all.

#### Scenario: Read-only, no capabilities

- **GIVEN** a PostgreSQL container and the image run with `--read-only --cap-drop=ALL --security-opt no-new-privileges --user 65532`, `AUTO_MIGRATE=true` and a valid `DATABASE_URL`
- **WHEN** `GET /readyz` is polled for up to 30 seconds
- **THEN** it returns `200`, and `GET /livez`, `GET /startupz` return `200`

#### Scenario: With tmpfs

- **WHEN** the same run adds `--tmpfs /tmp`
- **THEN** the same results hold

#### Scenario: Arbitrary UID

- **WHEN** the same run uses `--user 10001:10001`
- **THEN** the same results hold

#### Scenario: Migrate and healthcheck in the image

- **WHEN** `docker run --rm --read-only --cap-drop=ALL IMAGE migrate` is run against an empty database, and `docker exec CONTAINER /nodejs/bin/node /app/dist/cli.js healthcheck` is run in the running service container
- **THEN** both exit `0`

#### Scenario: Image healthcheck turns healthy

- **GIVEN** the running service container from the first scenario
- **WHEN** `docker inspect --format '{{.State.Health.Status}}'` is polled for up to 60 seconds
- **THEN** it becomes `healthy`

### Requirement: PID 1 and shutdown

Node SHALL be PID 1 in the container (no wrapper process) and SHALL handle `SIGTERM` as specified in `service-lifecycle`.

#### Scenario: docker stop

- **GIVEN** the service container is ready
- **WHEN** `docker stop --time 20 CONTAINER` is run
- **THEN** it returns in under 5 seconds and `docker inspect --format '{{.State.ExitCode}}'` is `0` (not `137`)

#### Scenario: With an init process

- **WHEN** the container is started with `--init` and then stopped with `docker stop --time 20`
- **THEN** the exit code is `0`

#### Scenario: PID 1

- **WHEN** `docker top CONTAINER -o pid,args` is run
- **THEN** the process with PID 1 in the container is `/nodejs/bin/node /app/dist/cli.js serve`

### Requirement: Multi-architecture build

The `Dockerfile` SHALL build for `linux/amd64` and `linux/arm64` from the same source, and SHALL NOT break `docker buildx build --sbom=true --provenance=mode=max`.

#### Scenario: Both platforms

- **WHEN** `docker buildx build --platform linux/amd64,linux/arm64 --output type=oci,dest=image.tar .` is run
- **THEN** it exits `0` and the OCI index in the archive lists exactly the platforms `linux/amd64` and `linux/arm64`

#### Scenario: Attestations

- **WHEN** the same build is run with `--sbom=true --provenance=mode=max`
- **THEN** it exits `0`

### Requirement: Lint and vulnerability gates

`hadolint` with the repository's `.hadolint.yaml` SHALL report no error or warning for the `Dockerfile`. Trivy on the built image, ignoring unfixed vulnerabilities, SHALL report no `HIGH` or `CRITICAL` finding. Any suppression SHALL live in `.hadolint.yaml` or `.trivyignore` with a comment that gives the reason.

#### Scenario: hadolint

- **WHEN** `hadolint --failure-threshold warning Dockerfile` is run
- **THEN** it exits `0`

#### Scenario: Trivy

- **WHEN** `trivy image --ignore-unfixed --severity HIGH,CRITICAL --exit-code 1 IMAGE` is run on the day of the merge
- **THEN** it exits `0`

#### Scenario: Suppressions are explained

- **WHEN** `.hadolint.yaml` and `.trivyignore` (if present) are read
- **THEN** every ignored rule or CVE id has a comment on the line above it
