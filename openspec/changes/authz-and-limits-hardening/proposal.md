## Why

A security audit of the repository (2026-11) found six weaknesses in who may do what and how much. The owner decided on 2026-11-17, relayed by the lead, how each one is fixed. This change makes those fixes part of the living specifications.

Findings (audit ids) and the owner's decisions:

- **M3. Viewers can read sample values from every non-hidden column.** `GET /sources/:id/schema?samples=5` is viewer-level, ignores the "send samples" setting, and `OIDC_DEFAULT_ROLE` defaults to `viewer`, so with a broad identity provider any account that can sign in reads raw rows. Decision: `samples` above 0 needs editor or admin and honours the "send samples" setting (read as the generate route reads it; hidden columns never); `OIDC_DEFAULT_ROLE` defaults to `none`; a signed-in account with no mapped role gets no access (the session and the API answer `403` for everything; the app shows a "No access: ask an administrator" screen); documented, with an upgrade note: deployments that relied on the viewer default must set `OIDC_DEFAULT_ROLE=viewer`.
- **M4. The failed-auth rate limit locks out valid users.** The limit check runs before authentication and requests with no credential count as failures; without `TRUST_PROXY` every client behind the Ingress shares one address; IPv6 is counted per full address. Decision (as reviewed): count only requests that present a credential and fail, key IPv6 by /64, add `TRUST_PROXY` to the Kubernetes example with a note; a signed-out page load in `oidc` mode (no credential) never counts; an address over the limit is still refused before any credential is compared (a right credential waits out the window), so the throttle against guessing stays.
- **M5. The 4-runs-at-once limit exists only in the browser.** The run route has no limit and every connect builds a new pool of 4, so a viewer script can hold about 150 backend sessions per replica and exhaust the source's `max_connections`. Decision: a server-side semaphore per actor and per source (defaults 4 and 8, configurable by environment variables, `429` with `retry-after` when exceeded) and one shared, bounded pool per source reused across runs (a registry keyed by the source id, closed on delete, change, idle and shutdown, with no URL in the key), with the read-only enforcement intact.
- **L13. `DELETE /dashboards/:id` writes no audit row**, though it removes all versions and the chat. Decision: audit it as source deletion audits its dashboards (kind `delete`, "Deleted dashboard <title>"), in the same transaction.
- **L14. `requiredRole` fails open for a method not in the table.** Decision: it fails closed (a pair with no row needs admin) and a test proves that every registered route and method has an explicit row.
- **L16. JSON and error responses carry no `nosniff` or CSP; no HSTS.** Decision: `X-Content-Type-Options: nosniff` and a restrictive CSP on JSON responses, and `Strict-Transport-Security` when `PUBLIC_URL` is https; the page's own CSP stays as it is.

## What Changes

- **roles**: the permission table is per route and method and fails closed; `GET /sources/{id}/schema?samples=n` needs editor; the role `none` and the "No access" screen; the "Show sample values" switch is not shown to a viewer.
- **oidc-login**, **oidc-real-provider**: `OIDC_DEFAULT_ROLE` defaults to `none`; a person with the role `none` gets a session (and `403 no_access` everywhere) instead of a `403` page and no session. **BREAKING** for deployments that relied on the viewer default (CHANGELOG upgrade note).
- **sources-api**: the schema's samples need editor and the setting; ADDED one shared pool per source with `SOURCE_POOL_SIZE`.
- **postgres-adapter**: `connect` accepts `maxConnections` (1 to 100, default 4).
- **rate-limits**: failed authentication authenticates first, counts only failing credentials, IPv6 by /64; ADDED widget runs in flight per actor and per source (`RUN_CONCURRENCY_ACTOR`, `RUN_CONCURRENCY_SOURCE`).
- **dashboards-api**: deleting a dashboard writes an audit row.
- **api-contract**: ADDED nosniff, CSP on JSON answers, HSTS for an https `PUBLIC_URL`.
- **deploy-examples**: the Kubernetes ConfigMap sets `TRUST_PROXY`.
- **source-screens**: the samples switch, its text, and the viewer case.
- Docs: `docs/security.md`, `docs/install.md`, `docs/configuration.md`, `docs/operations.md`, `docs/api.md`, `docs/threat-model.md`; `CHANGELOG.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

`roles`, `oidc-login`, `oidc-real-provider`, `sources-api`, `postgres-adapter`, `rate-limits`, `dashboards-api`, `api-contract`, `deploy-examples`, `source-screens`.

## Impact

- Backend: `auth/roles.ts`, `auth/oidc.ts`, `auth/index.ts`, `api/index.ts`, `api/sources.ts`, `api/dashboards.ts`, `api/access.ts`, new `api/pools.ts` and `limits/runs.ts`, `limits/address.ts`, `limits/index.ts`, `config.ts`, `app.ts`, `lifecycle.ts`, `metrics.ts`. Data: `postgres/adapter.ts`, `postgres/connection.ts`. Frontend: `App.tsx`, new `screens/NoAccess.tsx`, `screens/SourceOverview.tsx`. Deploy: `deploy/k8s/configmap.yaml`.
- No migration: the audit kind `delete` already exists.
- New variables: `RUN_CONCURRENCY_ACTOR`, `RUN_CONCURRENCY_SOURCE`, `SOURCE_POOL_SIZE`; `OIDC_DEFAULT_ROLE` changes its default.
- Existing tests that encoded the old behaviour change with it: the failed-sign-in tests (a right token now passes), the OIDC tests of a person with no role (a session with `no_access`, not a refused sign-in), the frontend's sample-values text.
