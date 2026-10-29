## Context

Greenfield repository, `docs/spec.md` accepted. Group 1 is built unattended by a builder and reviewer loop and checked by a hidden acceptance suite written from the specs in this change only. So every behaviour is stated as something observable from outside: an HTTP response, a process exit code, a `docker run` flag, a file in the repository.

## Goals / Non-Goals

**Goals:** a backend that already behaves like a production service (probes, fail-fast config, graceful shutdown, JSON logs, migrations as a separate step); an image and deploy examples that run unchanged under the hardening of spec section 12; CI that enforces it.

**Non-Goals:** anything in `proposal.md` under "Out of scope".

## Decisions

1. **Toolchain.** Node 24 (`engines.node` `>=24`, `.nvmrc` `24`), the current stable pnpm major at implementation time (the owner's other repo uses pnpm 12.15.0 via Corepack with the `packageManager` hash), pinned exactly through `packageManager`; the builder pins the exact version it resolves, TypeScript strict, Vitest for tests, ESLint (flat config, typescript-eslint) plus Prettier. Every dependency version is exact (no `^`, `~`, ranges, `latest`). The builder picks the current stable exact versions.
2. **Layout.** `packages/{catalog,design-system,backend,frontend,evals}`, names `@paneloom/<dir>`, all `private`. Dependency direction: `design-system -> catalog`, `frontend -> design-system`, `evals -> catalog`; `backend` and `catalog` depend on no workspace package in this group.
3. **Backend modules** (names are guidance, the specs bind behaviour not file names, except the paths listed in the specs): `src/cli.ts` (command dispatch), `src/config.ts` (zod schema over `process.env`, `NAME_FILE` resolution), `src/app.ts` (Fastify instance, routes, error handler), `src/health.ts`, `src/store/pool.ts`, `src/store/migrate.ts`, `src/lifecycle.ts` (start-up and shutdown), `src/logger.ts`. SQL migrations in `packages/backend/migrations/`.
4. **Build output.** `tsc` compiles to JavaScript; the image runs `node /app/dist/cli.js`. No TypeScript execution at runtime, because the runtime image has no toolchain.
5. **Runtime image layout.** `/app/dist/` (compiled backend), `/app/migrations/` (SQL), `/app/node_modules/` (production dependencies only, produced with `pnpm --filter @paneloom/backend deploy --prod`), `/app/package.json`. Files are world-readable and not owned by 65532 specifically, so the image also runs under an arbitrary non-root UID (restricted platforms that assign UIDs).
6. **Entrypoint contract.** `ENTRYPOINT ["/nodejs/bin/node", "/app/dist/cli.js"]`, `CMD ["serve"]`. Arguments after the image name are therefore `paneloom` commands: `docker run IMAGE migrate`, `docker run IMAGE healthcheck`. ECS health checks and the Compose override use the explicit form `["/nodejs/bin/node", "/app/dist/cli.js", "healthcheck"]`. These two paths are part of the contract because the runtime image has no shell and no `PATH` tools.
7. **Process model.** One Node process, PID 1 in the container. It handles `SIGTERM` and `SIGINT` itself; it also works under `docker run --init` and ECS `initProcessEnabled`.
8. **Start-up sequence.** Validate configuration (fail fast, before listening) -> open the listener on `0.0.0.0:PORT` -> connect to the store with retries (at least every 5 s, never exits by itself) -> if `AUTO_MIGRATE=true` run migrations -> mark started (`/startupz` 200). Listening first is deliberate: it makes `/startupz` 503 and `/livez` 200 observable while the store is down, which is what Kubernetes startup probes need.
9. **Readiness.** One query per `/readyz` request against `schema_migrations` with a fixed 2 s timeout. It covers both "store reachable" and "no pending migration" and it is blockable from a test (a lock on `schema_migrations`), which is how the in-flight-request scenarios in `service-lifecycle` work without adding a test-only endpoint.
10. **Healthcheck.** `paneloom healthcheck` is an HTTP client (Node built-in `fetch`/`http`) against `127.0.0.1:$PORT`, 3 s timeout. Default target `/livez`: a container-level check that restarts a container must not depend on the database, otherwise a database outage restarts every replica. Orchestrators that need readiness use `/readyz` through their own probe or the `readyz` argument.
11. **Migrations.** Plain SQL files `NNNN_name.sql`, forward-only, applied in order, each in its own transaction together with its bookkeeping row. Bookkeeping table `schema_migrations(version integer primary key, name text not null, checksum text not null, applied_at timestamptz not null default now())`, `checksum` is the SHA-256 hex of the file bytes. One session-level advisory lock, key `hashtextextended('paneloom:migrate', 0)`, held for the whole run, 60 s wait limit. The baseline migration `0001_baseline.sql` creates `store_info(key text primary key, value text not null)` and inserts `('schema_family', 'paneloom')`; it exists so the runner has something real to apply and later groups add tables in `0002+`.
12. **Logging.** Fastify's pino with: `level` as a label, `time` as ISO 8601 UTC, message key `msg`, flat request fields (`reqId`, `method`, `path`, `statusCode`, `durationMs`), no headers, no bodies, no query strings.
13. **Failure output.** Invalid configuration and usage errors are written to stderr as plain text, stdout stays empty. Everything the running service logs goes to stdout as JSON.
14. **Tokens generator.** Input `packages/catalog/tokens/tokens.json` in the W3C design-tokens shape (nested groups, leaves `{ "$value", "$type" }`, aliases `{group.name}`), output `packages/catalog/dist/tokens.css`. The committed file is a placeholder with the draft layout tokens of spec section 4 (12 columns, row unit 72 px, gutter 16, widget padding 20). The designer's export replaces it later without code changes. Single mode only; light and dark come with group 5.
15. **Frontend placeholder.** Vite + React, one page that renders the word "Paneloom". No Tailwind, no fonts, no network assets. It exists so `pnpm build` and the lockfile cover the real toolchain.
16. **Manifests.** Image references in `deploy/` use the placeholder `ghcr.io/sotream/paneloom@sha256:` followed by 64 zeros; the registry name is a placeholder too (nothing is published). The builder pins real base-image digests in the `Dockerfile` and Compose Postgres image by resolving them at implementation time.
17. **Testing.** Unit tests need nothing external (`pnpm check`). Integration tests need a PostgreSQL 16+ server at `TEST_DATABASE_URL`. Image tests and the smoke test need Docker with BuildKit. The acceptance tests (in this repository since PRs #26 to #34) need both.

## Risks / Trade-offs

- Listening before the store is reachable means early requests to unknown routes get a normal 404 while the app is not started. Acceptable: only the three probes exist.
- `/readyz` costs one query per call. At probe frequency this is negligible; a cache would make the test technique in decision 9 unreliable.
- A forward-only runner means a bad migration is fixed by a new migration. Stated in the docs, not worked around.
- Exact version pins plus Dependabot is noisy but reproducible, which section 12 asks for.

## Open questions

Decisions the author had to make (D) and ambiguities (A). Each is a default that changes on the owner's word.

1. A (answered): SPA in the image (spec D8) goes to group 6. Group 1 ships an API-only image; the frontend only builds.
2. A (answered): metrics, tracing and trace-header propagation, trusted proxy, `X-Forwarded-*`, base path and CORS go to group 7.
3. A (answered): publishing (registry, cosign, SBOM and provenance attestations, release workflow, Helm chart) goes to group 7 and stays blocked until the owner opens the repository. The Dockerfile only has to build with `--sbom --provenance` available.
4. A: "`docker compose up` runs everything" (section 3) vs `deploy/compose.yaml` (section 12). Assumed only `deploy/compose.yaml`, used as `docker compose -f deploy/compose.yaml up`; no root-level file.
5. A: "ECS exec-based migration task" assumed to mean a one-off `run-task` with a command override (`["migrate"]`), not ECS Exec (which needs an agent and a shell).
6. A: Compose "optional Ollama, sample source" omitted until a group uses them.
7. A: Image `licenses` label is `NOASSERTION` until D4 (licence) is decided.
8. D: `paneloom healthcheck` defaults to `/livez` (reason in decision 10). Alternative: `/readyz`.
9. D: Environment names, units and defaults: `SHUTDOWN_TIMEOUT` in whole seconds, 1 to 600, default 30; `LOG_LEVEL` default `info`; `AUTO_MIGRATE` only `true` or `false`; an empty variable counts as unset.
10. D: Exit codes: 0 success, 1 runtime or configuration failure, 2 usage error. Invalid configuration prints plain text on stderr.
11. D: `/readyz` body shape, including an always-empty `degraded` array (kept so the "degraded but ready" rule of section 12 has a place), and "database schema newer than the app knows" counts as ready.
12. D: The process never exits on its own when the store is unreachable at start; the orchestrator's startup probe decides.
13. D: Shutdown timeout is a failure: exit 1 after destroying remaining connections. No separate pre-stop delay variable (some Kubernetes setups want one; add `SHUTDOWN_DELAY` later if needed).
14. D: In-flight shutdown scenarios rely on blocking `/readyz` with a table lock instead of a test-only endpoint. The 2 s readiness query timeout is therefore part of the contract.
15. D: Migration runner design (own runner, SQL only, forward-only, checksum, advisory lock, 60 s wait) and the content of the baseline migration (`store_info`).
16. D: Toolchain (item 1 of Decisions), package scope `@paneloom` (the npm scope is not claimed yet, spec D4 note).
17. D: `pnpm check` = lint + typecheck + unit tests, without Docker or PostgreSQL. The factory's check command must be set to `pnpm check`; integration and image tests run in CI (`pnpm test:integration`, `scripts/check-image.sh`, `scripts/smoke-image.sh`; they were also run by a separate acceptance suite until PRs #26 to #34).
18. D: Token file format (W3C design-tokens JSON, dash-joined CSS names, single mode). Independent of D5, which is about Figma naming.
19. D: Image size limit is 200,000,000 bytes (`docker image inspect` `.Size`, uncompressed, per architecture).
20. D: Kubernetes manifests validated against Kubernetes 1.33; ECS example uses Fargate `X86_64`; the migration Job has a fixed name (so re-applying on upgrade needs a delete or a hook; documented).
21. D: Compose uses a documented dev-only default database password, overridable by `PANELOOM_DB_PASSWORD`; Postgres is not published on the host. The Postgres container gets `no-new-privileges` and `cap_drop: ALL` with a minimal `cap_add`, but no read-only root (the official image needs several writable paths).
22. D: `pnpm audit` gate covers all dependencies, fails at severity high and above.
23. A: Real digests are not in this change; the builder must resolve them (needs registry access) and Dependabot keeps them current.
