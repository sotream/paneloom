## Why

The security audit of 2026-11-17 found two open doors in the way a default install is reached.

**M6, DNS rebinding against the Compose quick start.** The server never checks the `Host` header. `deploy/compose.yaml` ships the token `paneloom-dev-only-token` and an all-zero `SECRET_KEY`, and `config.ts` accepts both. Measured: a request with a foreign `Host` and `Origin` plus the default token got `200` as admin. A page whose domain rebinds to `127.0.0.1` can then drive a local quick start as admin: add sources, read dashboards, change settings.

**L10, `/readyz` through the Ingress.** `/readyz` is unauthenticated and runs a store query on every call. The Kubernetes Ingress example routes the path `/` as a prefix, so `/readyz` is public. A flood fills the 5-connection pool, readiness times out, every pod is marked not ready and API requests wait for the pool.

The owner's decisions of 2026-11-17, relayed by the lead:

> M6: check the `Host` header against an allowlist derived from `PUBLIC_URL`; refuse placeholder or weak `SECRET_KEY` and `AUTH_TOKEN` at startup; make the Compose token and key required (`${VAR:?}`).
> L10: `/readyz` must not be exposed through the Ingress.

## What Changes

- **Host check.** Every request whose `Host` is not allowed is answered `421 Misdirected Request` with `{ "error": "misdirected_request" }`. Allowed: the host (and port, when `PUBLIC_URL` has one) of `PUBLIC_URL`, compared case-insensitively, and the loopback names `localhost`, `127.0.0.1` and `[::1]` on any port. `PUBLIC_URL` unset means loopback only. `/livez`, `/readyz` and `/startupz` are exempt: an orchestrator calls a pod by its IP. The separate metrics listener is unchanged.
- **`PUBLIC_URL` in `token` mode.** It is now accepted (optional) in `token` mode as an `https://` or `http://` origin without a path; it stays required in `oidc` mode with its current rules. Before, it was a configuration error in `token` mode.
- **Placeholder and weak secrets refused at startup.** `AUTH_TOKEN` is refused when it contains a documented placeholder (`dev-only`, `not-a-real`, `replace-me`, `changeme`, `change-me`, `your-token`, `your-secret`) or has fewer than 8 distinct characters. `SECRET_KEY` is refused when the 32 decoded bytes have fewer than 8 distinct values (all zeros, one repeated byte, a short pattern). The error names the variable, never the value, and says `openssl rand -hex 32`.
- **Compose.** `AUTH_TOKEN` and `SECRET_KEY` come from `PANELOOM_AUTH_TOKEN` and `PANELOOM_SECRET_KEY` with `${VAR:?message}`: no default. A `PANELOOM_PUBLIC_URL` variable (empty by default) feeds `PUBLIC_URL`. The quick start writes both values to the git-ignored `deploy/.env` once, in one line. `scripts/smoke-compose.sh` generates them for its run; the CI step `docker compose config -q` sets throwaway values for that check.
- **Kubernetes Ingress.** The example lists the paths the app serves to people (`/api`, `/auth`, `/assets` as prefixes; `/`, `/index.html`, `/favicon.svg` as exact paths) instead of `/` as a prefix, so the probes are not routed. The ConfigMap sets `PUBLIC_URL` to the Ingress host. The Secret example holds placeholders the service refuses. The ECS example sets `PUBLIC_URL`.
- Docs: `docs/security.md`, `docs/threat-model.md`, `docs/install.md`, `docs/operations.md`, `docs/configuration.md`, `deploy/README.md`, `README.md`, `CHANGELOG.md` with an upgrade note.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `auth-modes`: `PUBLIC_URL` is allowed in `token` mode; new requirement for the Host check.
- `runtime-configuration`: placeholder and weak secrets are refused.
- `health-endpoints`: the probes ignore the `Host` header.
- `deploy-examples`: Compose requires its two secrets; the Ingress does not route the probes; the ConfigMap, Secret and ECS examples follow.
- `compose-quickstart`: the smoke test runs with generated secrets and checks the Host refusal.
- `threat-model`: a row for DNS rebinding.

## Impact

- `packages/backend` (`config.ts`, `app.ts`, `lifecycle.ts` and tests), `deploy/`, `scripts/`, `.github/workflows/ci.yaml`, docs, changelog. No migration, no new dependency.
- **Existing deployments change behaviour** (see the changelog upgrade note): a deployment that uses a placeholder or weak `AUTH_TOKEN` or `SECRET_KEY` refuses to start, and a `token`-mode deployment reached under a name other than loopback must set `PUBLIC_URL`, or every non-probe request is answered `421`.

## Out of scope

- Caching the `/readyz` result in the service (the audit offers it as an alternative; the Ingress fix is the decision). Add it if a deployment cannot keep probes off its proxy.
- A strength meter for secrets. The rules catch placeholders and patterns, not weak passwords.
- Rotating a key that was already used with the all-zero default (see the upgrade note: re-enter the sources).
- Other audit findings (M1, M2 and the rest).
