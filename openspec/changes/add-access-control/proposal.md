## Why

Today one shared `AUTH_TOKEN` is the only credential: whoever holds it can connect sources, change settings, read every dashboard and the audit log, and nothing says who did what. `docs/threat-model.md` lists this under "Not covered", and `docs/spec.md` section 11 requires real authentication (OIDC or SSO and API tokens) with roles, keeping the single token as the zero-config default (resolves D3).

## What Changes

- An authentication mode, `AUTH_MODE`: `token` (default, exactly today's behaviour) or `oidc`.
- OIDC sign-in for people: the service runs the authorization code flow with PKCE itself and keeps a stateless, encrypted session cookie, so the browser never holds an identity provider token and the CSP stays as it is. Bearer JWTs from the same issuer are accepted on the API for machine clients.
- API tokens for machines: random, stored hashed, shown once, with a role and an optional expiry, managed by an admin through `/api/v1/tokens`.
- Three roles, `viewer`, `editor`, `admin`, enforced on every route; the single `AUTH_TOKEN` is `admin`.
- The audit log records who acted (`actor`); the app shows the signed-in person and hides what the role cannot do.

## Capabilities

### New Capabilities

- `auth-modes`: the two modes, what each accepts, the actor on every request.
- `oidc-login`: the code flow, session cookie, bearer JWT validation, role mapping.
- `api-tokens`: creation, storage, listing, revocation, expiry.
- `roles`: the permission table and its enforcement, the audit `actor`.

### Modified Capabilities

- `auth` (add-app-backend): the single-token behaviour is unchanged in `token` mode; the 401 body and headers stay. Additions only.
- `audit-log` (add-app-backend): entries gain `actor`.

## Impact

- `packages/backend`: `src/auth/*` (new), `src/api/index.ts` (the auth hook becomes the actor resolver), a route guard per route, migration `0003_access.sql` (`api_tokens`), config variables, OpenAPI security schemes, tests.
- `packages/frontend`: sign-in screen shows "Sign in with <provider name>" in `oidc` mode, a token screen for admins, role-aware controls. Group 5 swaps the primitives; nothing here depends on the designer.
- `docs/`: configuration, api, security, threat model, ui, release checklist.
- No new runtime dependency is planned (see `design.md`, decision 2).

## Out of scope

- Per-dashboard sharing or per-source permissions (all signed-in people see all dashboards; roles are global).
- Local username and password accounts, an admin UI for users, SAML, SCIM, multi-tenancy.
- Rate limits, budgets, metrics: `add-limits-and-metrics`.
