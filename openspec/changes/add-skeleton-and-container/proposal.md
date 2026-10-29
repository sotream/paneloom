## Why

Task group 1 of `docs/spec.md` (section 9) is the template for every later group: it delivers the monorepo, a backend that already behaves like a production service, the hardened container image and the deploy examples (section 12), so that all later groups are built and tested inside the real image. This change specifies group 1 only, in a form that can be checked from the outside: HTTP calls, process exit codes, container run flags and files in the repository.

## What Changes

- A pnpm monorepo with five packages: `catalog`, `design-system`, `backend`, `frontend`, `evals`, plus a tokens generator in `catalog` that turns an exported token file into CSS custom properties.
- A Fastify backend (Node 24, TypeScript) with `GET /livez`, `/readyz` and `/startupz`.
- One executable, `paneloom`, with three commands: `serve` (default), `healthcheck` and `migrate`. `migrate` is a separate command and never runs implicitly, except with `AUTO_MIGRATE=true`.
- Configuration only from environment variables, validated at start, every secret also accepted as `NAME_FILE`.
- Graceful shutdown on `SIGTERM` within `SHUTDOWN_TIMEOUT`; JSON logs on stdout only.
- The internal PostgreSQL store: connection handling, a forward-only SQL migration runner and one baseline migration.
- A production `Dockerfile` as in spec section 12 (distroless, UID 65532, read-only filesystem, digest-pinned, multi-arch, OCI labels).
- `deploy/`: Compose quick start, kustomize Kubernetes manifests, ECS task definitions.
- CI: lint, typecheck, tests, audit, hadolint, image build for both architectures, Trivy, kubeconform, kube-linter, and a read-only smoke test of the image.

## Capabilities

### New Capabilities

- `monorepo-skeleton`: workspace layout, scripts, toolchain pins, tokens generator, frontend placeholder.
- `runtime-configuration`: environment variables, defaults, validation, `NAME_FILE` secrets, the configuration reference.
- `health-endpoints`: `/livez`, `/readyz`, `/startupz`, error format for unknown routes and methods.
- `cli`: the `paneloom` commands, `healthcheck`, exit codes.
- `service-lifecycle`: start-up sequence and graceful shutdown.
- `structured-logging`: JSON logs on stdout, the request log line, secret hygiene.
- `internal-store`: PostgreSQL connection, `paneloom migrate`, the migration table, `AUTO_MIGRATE`.
- `container-image`: the production image.
- `deploy-examples`: Compose, Kubernetes, ECS.
- `ci-pipeline`: the CI workflow and its gates.

### Modified Capabilities

None. This is the first change.

## Impact

- New top-level files and directories: `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `packages/*`, `Dockerfile`, `.dockerignore`, `deploy/`, `scripts/`, `.github/`, `docs/configuration.md`.
- Environment variables read by the application in this group: `DATABASE_URL` (secret), `PORT`, `SHUTDOWN_TIMEOUT`, `LOG_LEVEL`, `AUTO_MIGRATE`. Nothing else.

## Out of scope

Listed so nobody adds them silently.

- Everything from task groups 2 to 7: catalog schemas, dashboard description, validator, data-source adapters, the CSV loader, the model layer, the design-system components, any application screen, the threat model.
- Authentication and authorisation (spec section 11). The three probe endpoints are unauthenticated by definition; no other endpoint exists in this group.
- Metrics endpoint, tracing hooks and trace-header propagation, trusted-proxy and `X-Forwarded-*` handling, base path, CORS (spec section 12 "Runtime contract"). See Open questions in `design.md`.
- Serving the SPA from the backend and shipping the frontend in the image (decision D8 is not taken here).
- Publishing: pushing images, cosign signatures, SBOM and provenance attestations, a release workflow, a Helm chart. The repository is private and `CLAUDE.md` forbids publishing.
- Ollama and a sample data source in Compose.
- Real credentials of any kind. Fixtures use documented test values only.

## Honest limits

- The builder, the reviewer and the author of the hidden acceptance suite are one model family and can share a misreading of this change. A green run is evidence, not proof.
- Several checks here need Docker (image, smoke test) or a PostgreSQL server. The acceptance tests, which live in this repository since PRs #26 to #34, need both; this is stated in `design.md` under Testing.
