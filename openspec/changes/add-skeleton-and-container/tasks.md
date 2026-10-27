## 1. Workspace

- [ ] 1.1 Root `package.json`, `pnpm-workspace.yaml`, `.nvmrc`, `.npmrc` (`engine-strict=true`, `save-exact=true`), `tsconfig.base.json`, ESLint and Prettier config, `pnpm-lock.yaml`; scripts `lint`, `typecheck`, `test`, `test:integration`, `build`, `check` (spec `monorepo-skeleton`)
- [ ] 1.2 The five packages with `package.json`, `tsconfig.json`, `src/index.ts`, and the four scripts each; workspace dependency edges as specified
- [ ] 1.3 `catalog` tokens generator, committed `tokens/tokens.json`, tests for names, aliases, determinism and the invalid cases
- [ ] 1.4 `frontend` Vite and React placeholder; test that the built output has no external references
- [ ] 1.5 Test that scans every `package.json` for exact versions and the dependency edges

## 2. Configuration and logging

- [ ] 2.1 `config.ts`: schema, defaults, `NAME_FILE` resolution, the stderr message format, per-command variable sets; unit tests for every scenario of `runtime-configuration`
- [ ] 2.2 `logger.ts` and the Fastify logger options: JSON lines, level labels, ISO time, flat request line, `X-Request-Id`, `LOG_LEVEL`; tests for every scenario of `structured-logging` (except the readiness transitions, see 3.3)
- [ ] 2.3 `docs/configuration.md` and a test that every schema variable is documented

## 3. Backend service

- [ ] 3.1 `app.ts`: Fastify instance, 404 and 405 handlers, error handler with the `{ "error": ... }` shape, malformed-URL handling
- [ ] 3.2 `health.ts`: `/livez`, `/startupz`, `/readyz` with the 2 s query limit and the exact bodies
- [ ] 3.3 Readiness transition log line
- [ ] 3.4 `lifecycle.ts`: listen first, store connection with retry, optional auto-migrate, started flag, graceful shutdown with `SHUTDOWN_TIMEOUT`, double signal, fatal error handling
- [ ] 3.5 `cli.ts`: `serve`, `healthcheck`, `migrate`, `--help`, exit codes; `bin` entry `paneloom`
- [ ] 3.6 Integration tests (real PostgreSQL, spawned process) for every scenario of `health-endpoints`, `cli`, `service-lifecycle`, including the lock-based in-flight and timeout scenarios

## 4. Internal store

- [ ] 4.1 `store/pool.ts`: pool from `DATABASE_URL`, `application_name=paneloom`, reconnect behaviour, no secret in logs or errors
- [ ] 4.2 `migrations/0001_baseline.sql` and `store/migrate.ts`: table creation, ordering, per-migration transaction, checksum, advisory lock with 60 s limit, log lines
- [ ] 4.3 Test that migration file names are valid and gap free
- [ ] 4.4 Integration tests for every scenario of `internal-store` (fresh, idempotent, atomic failure, checksum, concurrency, lock wait and timeout, `AUTO_MIGRATE`)

## 5. Image

- [ ] 5.1 `Dockerfile` (stages `deps`, `build`, `runtime`), `.dockerignore`, `.hadolint.yaml`; resolve and pin base image digests; build args and labels
- [ ] 5.2 `scripts/smoke-image.sh` as specified in `ci-pipeline`
- [ ] 5.3 Image tests (Docker required) for every scenario of `container-image`: structure, contents, config, labels, hardening flags, arbitrary UID, `docker stop`, PID 1, size, both platforms

## 6. Deploy examples

- [ ] 6.1 `deploy/compose.yaml` and its scenarios (config, quick start, hardening, ports, stop, data survives)
- [ ] 6.2 `deploy/k8s/` kustomization and manifests, `secret.example.yaml`, `.kube-linter.yaml`; render, kubeconform and kube-linter pass
- [ ] 6.3 `deploy/ecs/` three JSON files and `scripts/check-ecs.sh`
- [ ] 6.4 `deploy/README.md`
- [ ] 6.5 Tests for the static scenarios of `deploy-examples` (parse rendered output and JSON)

## 7. CI

- [ ] 7.1 `.github/workflows/ci.yaml` with the five jobs, pinned action SHAs, minimal permissions, no publishing
- [ ] 7.2 `.github/dependabot.yml`
- [ ] 7.3 Test for the static scenarios of `ci-pipeline` (triggers, pinning, no publishing, jobs present)

## 8. Close-out

- [ ] 8.1 `README.md`: replace the status line, add run instructions (`pnpm check`, `docker compose -f deploy/compose.yaml up`), keep the designer credit text unchanged
- [ ] 8.2 Run `pnpm check`, `pnpm test:integration`, the image tests and the smoke test locally; report anything not run
